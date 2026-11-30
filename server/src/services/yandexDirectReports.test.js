import test from 'node:test'
import assert from 'node:assert/strict'
import { buildDirectReportRequest, fetchDirectReport, parseDirectReport, reconcileCampaignTotals } from './yandexDirectReports.js'

test('Direct report requests per-ad statistics with cost in account currency', async () => {
  const request = buildDirectReportRequest('2026-11-01', '2026-11-27')
  assert.equal(request.params.ReportType, 'AD_PERFORMANCE_REPORT')
  assert.deepEqual(request.params.SelectionCriteria, { DateFrom: '2026-11-01', DateTo: '2026-11-27' })
  const report = await fetchDirectReport({
    dateFrom: '2026-11-01', dateTo: '2026-11-27', token: 'test-token',
    fetchImpl: async (_url, options) => {
      assert.equal(options.headers.returnMoneyInMicros, 'false')
      assert.deepEqual(JSON.parse(options.body), request)
      return new Response('CampaignId\tAdGroupId\tAdId\tImpressions\tClicks\tCost\n100\t200\t300\t500\t25\t1250.50\n', { status: 200 })
    }
  })
  assert.deepEqual(report.rows, [{ campaignId: '100', groupId: '200', adId: '300', impressions: 500, clicks: 25, cost: 1250.5 }])
})

test('Direct report keeps pending status and rejects malformed totals', async () => {
  const pending = await fetchDirectReport({
    dateFrom: '2026-11-01', dateTo: '2026-11-27', token: 'test-token',
    fetchImpl: async () => new Response('', { status: 202, headers: { retryIn: '30' } })
  })
  assert.deepEqual(pending, { pending: true, retryAfter: 30 })
  assert.throws(() => parseDirectReport('CampaignId\tAdGroupId\tAdId\tImpressions\tClicks\tCost\n100\t200\t300\t500\t25\tbad'), /Некорректное значение Cost/)
})

test('campaign totals preserve unassigned impressions without counting ad rows twice', () => {
  const campaign = parseDirectReport('CampaignId\tImpressions\tClicks\tCost\n100\t700\t30\t1500\n', 'CAMPAIGN_PERFORMANCE_REPORT')
  const ad = [{ campaignId: '100', groupId: '200', adId: '300', impressions: 500, clicks: 25, cost: 1250 }]
  assert.deepEqual(buildDirectReportRequest('2026-11-01', '2026-11-27', 'CAMPAIGN_PERFORMANCE_REPORT').params.FieldNames,
    ['CampaignId', 'Impressions', 'Clicks', 'Cost'])
  assert.deepEqual(reconcileCampaignTotals(ad, campaign), [
    ...ad, { campaignId: '100', groupId: '', adId: '', impressions: 200, clicks: 5, cost: 250 }
  ])
})

test('Direct rejection includes API explanation, code and request id without the token', async () => {
  await assert.rejects(fetchDirectReport({
    dateFrom: '2026-11-01', dateTo: '2026-11-27', token: 'private-test-token',
    fetchImpl: async () => new Response(JSON.stringify({ error: {
      error_code: 53, error_string: 'Ошибка авторизации',
      error_detail: 'Нет доступа: private-test-token', request_id: 'request-123'
    } }), { status: 400 })
  }), error => {
    assert.match(error.message, /HTTP 400, код 53/)
    assert.match(error.message, /Ошибка авторизации/)
    assert.match(error.message, /RequestId: request-123/)
    assert.ok(!error.message.includes('private-test-token'))
    return true
  })
})

test('non-JSON errors keep HTTP status and request id without forwarding a proxy page', async () => {
  await assert.rejects(fetchDirectReport({
    dateFrom: '2026-11-01', dateTo: '2026-11-27', token: 'test-token', reportType: 'CAMPAIGN_PERFORMANCE_REPORT',
    fetchImpl: async () => new Response('<html>proxy error</html>', { status: 502, headers: { RequestId: 'proxy-123' } })
  }), error => {
    assert.match(error.message, /отчёт кампаний, HTTP 502/)
    assert.match(error.message, /RequestId: proxy-123/)
    assert.ok(!error.message.includes('<html>'))
    return true
  })
})
