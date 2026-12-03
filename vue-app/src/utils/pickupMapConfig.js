export async function resolvePickupMapKey(buildKey, request = fetch) {
  const key = buildKey?.trim()
  if (key) return key
  // Runtime configuration lets an API restart enable maps without rebuilding Vite.
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)
  try {
    const response = await request('/api/delivery/map-config', { signal: controller.signal, cache: 'no-store' })
    if (!response.ok) throw new Error('Map configuration is unavailable')
    const config = await response.json()
    return typeof config.yandexMapsApiKey === 'string' ? config.yandexMapsApiKey.trim() : ''
  } finally {
    clearTimeout(timeout)
  }
}
