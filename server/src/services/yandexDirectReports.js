const REPORT_URL = 'https://api.direct.yandex.com/json/v501/reports'
const AD_FIELDS = ['CampaignId', 'AdGroupId', 'AdId', 'Impressions', 'Clicks', 'Cost']
const CAMPAIGN_FIELDS = ['CampaignId', 'Impressions', 'Clicks', 'Cost']
const CACHE_MS = 30 * 60 * 1000
const cache = new Map()

function parseNonnegativeNumber(value, field) {
  const number = Number(String(value || '0').replace(',', '.'))
  if (!Number.isFinite(number) || number < 0) throw new Error(`Некорректное значение ${field} в отчёте Директа`)
  return number
}

export function parseDirectReport(tsv, reportType = 'AD_PERFORMANCE_REPORT') {
  const lines = String(tsv || '').trim().split(/\r?\n/).filter(Boolean)
  if (!lines.length) return []
  const columns = lines[0].split('\t')
  const fields = reportType === 'CAMPAIGN_PERFORMANCE_REPORT' ? CAMPAIGN_FIELDS : AD_FIELDS
  if (!fields.every(field => columns.includes(field))) throw new Error('Отчёт Директа вернул неожиданные столбцы')
  return lines.slice(1).map(line => {
    const values = line.split('\t')
    const get = field => columns.includes(field) ? (values[columns.indexOf(field)] || '') : ''
    return {
      campaignId: get('CampaignId'),
      groupId: get('AdGroupId'),
      adId: get('AdId'),
      impressions: parseNonnegativeNumber(get('Impressions'), 'Impressions'),
      clicks: parseNonnegativeNumber(get('Clicks'), 'Clicks'),
      cost: parseNonnegativeNumber(get('Cost'), 'Cost')
    }
  })
}

export function buildDirectReportRequest(dateFrom, dateTo, reportType = 'AD_PERFORMANCE_REPORT') {
  return { params: {
    SelectionCriteria: { DateFrom: dateFrom, DateTo: dateTo },
    FieldNames: reportType === 'CAMPAIGN_PERFORMANCE_REPORT' ? CAMPAIGN_FIELDS : AD_FIELDS,
    ReportName: `AngelWings_${reportType === 'CAMPAIGN_PERFORMANCE_REPORT' ? 'Campaigns' : 'Ads'}_${dateFrom}_${dateTo}`,
    ReportType: reportType,
    DateRangeType: 'CUSTOM_DATE',
    Format: 'TSV',
    IncludeVAT: 'NO',
    IncludeDiscount: 'NO'
  } }
}

export async function fetchDirectReport({ dateFrom, dateTo, token, clientLogin, reportType = 'AD_PERFORMANCE_REPORT', fetchImpl = fetch }) {
  const headers = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json; charset=utf-8',
    'Accept-Language': 'ru',
    processingMode: 'auto',
    returnMoneyInMicros: 'false',
    skipReportHeader: 'true',
    skipReportSummary: 'true'
  }
  if (clientLogin) headers['Client-Login'] = clientLogin
  const body = JSON.stringify(buildDirectReportRequest(dateFrom, dateTo, reportType))
  const response = await fetchImpl(REPORT_URL, { method: 'POST', headers, body, signal: AbortSignal.timeout(20000) })
  if (response.status === 201 || response.status === 202) {
    return { pending: true, retryAfter: Number(response.headers.get('retryIn')) || 60 }
  }
  if (!response.ok) {
    // Reports uses HTTP 400 for several distinct API errors. Preserve the
    // documented error fields, never the request headers or an HTML proxy page.
    let apiError
    try { apiError = JSON.parse(await response.text())?.error } catch {}
    const clean = value => {
      if (typeof value !== 'string' && typeof value !== 'number') return ''
      const text = String(value).replaceAll(token, '[скрыто]')
      return text.replace(/\s+/g, ' ').trim().slice(0, 1200)
    }
    const code = clean(apiError?.error_code)
    const description = [clean(apiError?.error_string), clean(apiError?.error_detail)].filter(Boolean).join(': ')
    const requestId = clean(apiError?.request_id || response.headers.get('RequestId'))
    const type = reportType === 'CAMPAIGN_PERFORMANCE_REPORT' ? 'кампаний' : 'объявлений'
    throw new Error(`Директ: отчёт ${type}, HTTP ${response.status}${code ? `, код ${code}` : ''}${description ? `. ${description}` : ''}${requestId ? ` (RequestId: ${requestId})` : ''}`)
  }
  return { rows: parseDirectReport(await response.text(), reportType) }
}

export function reconcileCampaignTotals(adRows, campaignRows) {
  const totals = new Map()
  for (const row of adRows) {
    const key = row.campaignId
    if (!totals.has(key)) totals.set(key, { impressions: 0, clicks: 0, cost: 0 })
    for (const metric of ['impressions', 'clicks', 'cost']) totals.get(key)[metric] += row[metric]
  }
  const remainder = []
  for (const campaign of campaignRows) {
    const ads = totals.get(campaign.campaignId) || { impressions: 0, clicks: 0, cost: 0 }
    const missing = {
      campaignId: campaign.campaignId, groupId: '', adId: '',
      impressions: Math.max(0, campaign.impressions - ads.impressions),
      clicks: Math.max(0, campaign.clicks - ads.clicks),
      cost: Math.max(0, Math.round((campaign.cost - ads.cost) * 100) / 100)
    }
    if (missing.impressions || missing.clicks || missing.cost) remainder.push(missing)
  }
  return [...adRows, ...remainder]
}

export async function getDirectReport({ dateFrom, dateTo, refresh = false }) {
  const token = process.env.YANDEX_DIRECT_OAUTH_TOKEN
  if (!token) return { status: 'not_configured', rows: [], syncedAt: null }
  const key = `${dateFrom}:${dateTo}:${process.env.YANDEX_DIRECT_CLIENT_LOGIN || ''}`
  const cached = cache.get(key)
  if (!refresh && cached && Date.now() - cached.syncedAt < CACHE_MS) {
    return { status: 'ready', rows: cached.rows, syncedAt: new Date(cached.syncedAt).toISOString() }
  }
  try {
    const options = { dateFrom, dateTo, token, clientLogin: process.env.YANDEX_DIRECT_CLIENT_LOGIN }
    const [ads, campaigns] = await Promise.all([
      fetchDirectReport(options),
      fetchDirectReport({ ...options, reportType: 'CAMPAIGN_PERFORMANCE_REPORT' })
    ])
    if (ads.pending || campaigns.pending) {
      return { status: cached ? 'stale' : 'pending', rows: cached?.rows || [],
        syncedAt: cached ? new Date(cached.syncedAt).toISOString() : null,
        retryAfter: Math.max(ads.retryAfter || 0, campaigns.retryAfter || 0) }
    }
    const rows = reconcileCampaignTotals(ads.rows, campaigns.rows)
    cache.set(key, { rows, syncedAt: Date.now() })
    return { status: 'ready', rows, syncedAt: new Date(cache.get(key).syncedAt).toISOString() }
  } catch (error) {
    return { status: cached ? 'stale' : 'error', rows: cached?.rows || [],
      syncedAt: cached ? new Date(cached.syncedAt).toISOString() : null,
      error: error.message }
  }
}
