import 'dotenv/config'
import { fetchDirectReport } from '../src/services/yandexDirectReports.js'

const token = process.env.YANDEX_DIRECT_OAUTH_TOKEN?.trim()
if (!token) {
  console.error('YANDEX_DIRECT_OAUTH_TOKEN не задан в окружении текущего процесса.')
  process.exitCode = 1
} else {
  // A single completed Moscow calendar day keeps this diagnostic report small.
  const yesterday = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date(Date.now() - 86400000))
  const dateFrom = process.argv[2] || yesterday
  const dateTo = process.argv[3] || dateFrom
  for (const reportType of ['AD_PERFORMANCE_REPORT', 'CAMPAIGN_PERFORMANCE_REPORT']) {
    try {
      const result = await fetchDirectReport({ dateFrom, dateTo, token,
        clientLogin: process.env.YANDEX_DIRECT_CLIENT_LOGIN?.trim(), reportType })
      console.log(JSON.stringify({ reportType, dateFrom, dateTo,
        status: result.pending ? 'pending' : 'ready',
        ...(result.pending ? { retryAfter: result.retryAfter } : { rows: result.rows.length }) }))
    } catch (error) {
      console.error(JSON.stringify({ reportType, status: 'error', error: error.message }))
      process.exitCode = 1
    }
  }
}
