import { onMounted, onBeforeUnmount, watch } from 'vue'

const readerKey = 'aw_blog_reader'
const sessionKey = 'aw_blog_session'
const sessionWindow = 30 * 60_000
const activityWindow = 30_000
const maxDuration = 3_600_000

function identity() {
  const now = Date.now()
  let readerId = localStorage.getItem(readerKey)
  if (!readerId) {
    readerId = crypto.randomUUID()
    localStorage.setItem(readerKey, readerId)
  }
  const saved = JSON.parse(localStorage.getItem(sessionKey) || 'null')
  const sessionId = saved?.readerId === readerId && now - saved.at < sessionWindow
    ? saved.sessionId : crypto.randomUUID()
  const session = { readerId, sessionId }
  localStorage.setItem(sessionKey, JSON.stringify({ ...session, at: now }))
  return session
}

function consent() {
  try { return localStorage.getItem('cookieConsent') === 'all' }
  catch { return false }
}

// undefined means the page is still loading or failed. null is the blog index.
export function useBlogStatistics(page, content) {
  let visit, timer, lastTick, lastInput, visible, lastReport, lastSessionTouch
  const activities = ['scroll', 'wheel', 'touchstart', 'pointerdown', 'pointermove', 'keydown']

  function report() {
    if (!visit || !consent()) return
    const payload = JSON.stringify({
      ...visit, visibleMs: Math.round(visit.visibleMs), activeMs: Math.round(visit.activeMs)
    })
    if (payload === lastReport) return
    lastReport = payload
    fetch('/api/blog/visits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true
    }).then(response => {
      if (!response.ok && lastReport === payload) lastReport = undefined
    }).catch(() => {
      if (lastReport === payload) lastReport = undefined
    })
  }

  function tick() {
    if (!visit || visit.postId === null) return
    const now = performance.now()
    if (visible) {
      visit.visibleMs = Math.min(maxDuration, visit.visibleMs + now - lastTick)
      visit.activeMs = Math.min(maxDuration, visit.activeMs + Math.max(0, Math.min(now, lastInput + activityWindow) - lastTick))
    }
    lastTick = now
  }

  function measureDepth() {
    if (!visit || !visible || !content?.value || visit.depth === 100) return
    const { top, height } = content.value.getBoundingClientRect()
    if (height <= 0) return
    const read = Math.max(0, Math.floor((window.innerHeight - top + 1) / height * 4) * 25)
    visit.depth = Math.max(visit.depth, Math.min(100, read))
  }

  function start() {
    if (visit || page.value === undefined || document.hidden || !consent()) return
    try {
      visit = { ...identity(), visitId: crypto.randomUUID(), postId: page.value, visibleMs: 0, activeMs: 0, depth: 0 }
    } catch { return }
    visible = true
    lastTick = performance.now()
    lastInput = -Infinity
    lastSessionTouch = Date.now()
    measureDepth()
    report()
  }

  function touch() {
    if (!visible || !visit) return
    tick()
    lastInput = performance.now()
    const now = Date.now()
    if (now - lastSessionTouch < 60_000) return
    lastSessionTouch = now
    try {
      const session = JSON.parse(localStorage.getItem(sessionKey) || 'null')
      if (session?.sessionId === visit.sessionId && now - session.at < sessionWindow) {
        localStorage.setItem(sessionKey, JSON.stringify({ ...session, at: now }))
      }
    } catch { /* Analytics storage is optional. */ }
  }

  function flush() { tick(); measureDepth(); report() }
  function stop() { flush(); visit = undefined; lastReport = undefined }
  function visibilityChange() {
    tick()
    visible = !document.hidden
    if (visible) {
      start()
      measureDepth()
    } else {
      lastInput = -Infinity
      report()
    }
  }
  function pageHide() {
    flush()
    visible = false
    lastInput = -Infinity
  }
  function consentChange() {
    if (consent()) start()
    else {
      visit = undefined
      lastReport = undefined
      try { localStorage.removeItem(readerKey); localStorage.removeItem(sessionKey) } catch { /* Storage is optional. */ }
    }
  }

  watch(page, () => { tick(); report(); visit = undefined; lastReport = undefined; start() }, { flush: 'post' })
  onMounted(() => {
    start()
    timer = setInterval(flush, 15000)
    for (const event of activities) window.addEventListener(event, touch, { passive: true })
    window.addEventListener('scroll', measureDepth, { passive: true })
    window.addEventListener('pagehide', pageHide)
    window.addEventListener('pageshow', visibilityChange)
    window.addEventListener('aw:cookie-consent', consentChange)
    window.addEventListener('storage', consentChange)
    document.addEventListener('visibilitychange', visibilityChange)
  })
  onBeforeUnmount(() => {
    stop()
    clearInterval(timer)
    for (const event of activities) window.removeEventListener(event, touch)
    window.removeEventListener('scroll', measureDepth)
    window.removeEventListener('pagehide', pageHide)
    window.removeEventListener('pageshow', visibilityChange)
    window.removeEventListener('aw:cookie-consent', consentChange)
    window.removeEventListener('storage', consentChange)
    document.removeEventListener('visibilitychange', visibilityChange)
  })
}
