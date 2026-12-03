// Only the browser-facing JavaScript Maps key belongs in this response.
// Never fall back to the server's geocoder key or expose the environment.
export function publicMapConfig(env = process.env) {
  return {
    yandexMapsApiKey: (env.YANDEX_MAPS_API_KEY || env.VITE_YANDEX_MAPS_API_KEY || '').trim()
  }
}
