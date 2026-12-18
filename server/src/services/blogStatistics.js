import { createHash } from 'node:crypto'

const uuid = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i
const day = 86_400_000
const moscowOffset = 3 * 3_600_000
const maxDuration = 3_600_000

export async function recordBlogVisit(db, body, now = Date.now()) {
  const { visitId, readerId, sessionId, postId, visibleMs, activeMs, depth } = body || {}
  if (![visitId, readerId, sessionId].every(value => typeof value === 'string' && uuid.test(value)) ||
      !(postId === null || (Number.isSafeInteger(postId) && postId > 0 && postId <= 2147483647)) ||
      !Number.isInteger(visibleMs) || visibleMs < 0 || visibleMs > maxDuration ||
      !Number.isInteger(activeMs) || activeMs < 0 || activeMs > visibleMs ||
      ![0, 25, 50, 75, 100].includes(depth) ||
      (postId === null && (visibleMs || activeMs || depth))) return false

  const reader = createHash('sha256').update(readerId.toLowerCase()).digest('hex')
  // Cumulative updates may reach the server out of order. Never add them together.
  await db.$executeRaw`
    INSERT INTO blog_visits (id, reader_id, session_id, post_id, started_ms, visible_ms, active_ms, depth)
    SELECT ${visitId}, ${reader}, ${sessionId}, ${postId}, ${now},
      MIN(${visibleMs}, 15000), MIN(${activeMs}, 15000), ${depth}
    WHERE ${postId} IS NULL OR EXISTS (SELECT 1 FROM blog_posts WHERE id = ${postId} AND status = 'PUBLISHED')
    ON CONFLICT(id) DO UPDATE SET
      visible_ms = MAX(visible_ms, MIN(${visibleMs}, MAX(15000, ${now} - started_ms + 5000))),
      active_ms = MAX(active_ms, MIN(${activeMs}, MAX(15000, ${now} - started_ms + 5000))),
      depth = MAX(depth, excluded.depth)
    WHERE reader_id = excluded.reader_id AND session_id = excluded.session_id AND post_id IS excluded.post_id
  `
  return true
}

async function totals(db, start, end) {
  const rows = await db.$queryRaw`
    WITH visits AS (
      SELECT * FROM blog_visits WHERE started_ms >= ${start} AND started_ms < ${end}
    ), readers AS (
      SELECT DISTINCT reader_id FROM visits
    ), article_readers AS (
      SELECT post_id, reader_id, COUNT(*) AS views FROM visits WHERE post_id IS NOT NULL GROUP BY post_id, reader_id
    )
    SELECT
      (SELECT COUNT(*) FROM visits WHERE post_id IS NOT NULL) AS views,
      (SELECT COUNT(*) FROM readers) AS readers,
      (SELECT COUNT(*) FROM (SELECT DISTINCT reader_id, session_id FROM visits)) AS sessions,
      (SELECT COUNT(*) FROM readers r WHERE NOT EXISTS (
        SELECT 1 FROM blog_visits h WHERE h.reader_id = r.reader_id AND h.started_ms < ${start}
      )) AS newReaders,
      (SELECT COALESCE(SUM(views - 1), 0) FROM article_readers) AS repeats,
      (SELECT AVG(NULLIF(visible_ms, 0)) FROM visits WHERE post_id IS NOT NULL) AS averageMs,
      (SELECT AVG(active_ms) FROM visits WHERE post_id IS NOT NULL AND visible_ms > 0) AS averageActiveMs
  `
  const result = numeric(rows[0])
  return { ...result, returningReaders: result.readers - result.newReaders }
}

const numeric = row => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, typeof value === 'bigint' ? Number(value) : value]))
const dateLabel = epoch => new Date(epoch + moscowOffset).toISOString().slice(0, 10)

export async function blogStatistics(db, days, now = Date.now()) {
  const end = Math.floor((now + moscowOffset) / day) * day - moscowOffset + day
  const start = end - days * day
  const [current, previous, daily, articles, first] = await db.$transaction(async tx => [
    await totals(tx, start, end),
    await totals(tx, start - days * day, start),
    await tx.$queryRaw`
      WITH daily_visits AS (
        SELECT CAST((started_ms - ${start}) / ${day} AS INTEGER) AS bucket,
               post_id, reader_id, session_id, visible_ms, active_ms
        FROM blog_visits WHERE started_ms >= ${start} AND started_ms < ${end}
      ), daily_sessions AS (
        SELECT bucket, COUNT(*) AS sessions FROM (
          SELECT DISTINCT bucket, reader_id, session_id FROM daily_visits
        ) GROUP BY bucket
      )
      SELECT v.bucket, s.sessions,
             COUNT(v.post_id) AS views, COUNT(DISTINCT v.reader_id) AS readers,
             AVG(CASE WHEN v.post_id IS NOT NULL AND v.visible_ms > 0 THEN v.visible_ms END) AS averageMs,
             AVG(CASE WHEN v.post_id IS NOT NULL AND v.visible_ms > 0 THEN v.active_ms END) AS averageActiveMs
      FROM daily_visits v JOIN daily_sessions s ON s.bucket = v.bucket GROUP BY v.bucket, s.sessions
    `,
    await tx.$queryRaw`
      WITH article_views AS (
        SELECT post_id, COUNT(*) AS views, COUNT(DISTINCT reader_id) AS readers,
          AVG(NULLIF(visible_ms, 0)) AS averageMs,
          AVG(CASE WHEN visible_ms > 0 THEN active_ms END) AS averageActiveMs,
          SUM(depth >= 25) AS depth25, SUM(depth >= 50) AS depth50,
          SUM(depth >= 75) AS depth75, SUM(depth >= 100) AS depth100
        FROM blog_visits WHERE started_ms >= ${start} AND started_ms < ${end} AND post_id IS NOT NULL
        GROUP BY post_id
      )
      SELECT ids.id, p.title, p.slug, COALESCE(v.views, 0) AS views, COALESCE(v.readers, 0) AS readers,
             v.averageMs, v.averageActiveMs, COALESCE(v.depth25, 0) AS depth25,
             COALESCE(v.depth50, 0) AS depth50, COALESCE(v.depth75, 0) AS depth75,
             COALESCE(v.depth100, 0) AS depth100
      FROM (SELECT id FROM blog_posts WHERE status = 'PUBLISHED' UNION SELECT post_id FROM article_views) ids
      LEFT JOIN blog_posts p ON p.id = ids.id LEFT JOIN article_views v ON v.post_id = ids.id
      ORDER BY views DESC, p.title, ids.id
    `,
    await tx.$queryRaw`SELECT MIN(started_ms) AS first FROM blog_visits`
  ])
  const posts = await db.blogPost.findMany({
    select: { id: true, category: true, categoryLinks: { include: { category: true } } }
  })
  const postCategories = new Map(posts.map(post => [post.id, post.categoryLinks.length
    ? post.categoryLinks.map(link => link.category)
    : post.category ? [post.category] : []]))
  const categories = new Map()
  const rows = articles.map(numeric).map(article => {
    const assigned = postCategories.get(article.id) || []
    for (const { id, name } of assigned) {
      if (article.views > 0) categories.set(id, { id, name, views: (categories.get(id)?.views || 0) + article.views })
    }
    return { ...article, repeats: article.views - article.readers, categories: assigned.map(category => category.name) }
  })
  const counts = new Map(daily.map(numeric).map(row => [row.bucket, row]))
  return {
    current, previous, articles: rows,
    categories: [...categories.values()].sort((a, b) => b.views - a.views || a.name.localeCompare(b.name, 'ru')),
    depth: [25, 50, 75, 100].map(level => rows.reduce((sum, row) => sum + row['depth' + level], 0)),
    recordedSince: first[0].first == null ? null : dateLabel(Number(first[0].first)),
    period: { start: dateLabel(start), end: dateLabel(end - day), previousStart: dateLabel(start - days * day), previousEnd: dateLabel(start - day) },
    daily: Array.from({ length: days }, (_, index) => ({
      date: dateLabel(start + index * day),
      views: counts.get(index)?.views ?? 0,
      readers: counts.get(index)?.readers ?? 0,
      sessions: counts.get(index)?.sessions ?? 0,
      averageMs: counts.get(index)?.averageMs ?? null,
      averageActiveMs: counts.get(index)?.averageActiveMs ?? null
    }))
  }
}
