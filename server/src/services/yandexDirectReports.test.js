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
