const winterFiles = [
  'winter-background.webp', 'fir-top-left.webp', 'fir-top-right.webp',
  'snow-bottom-left.webp', 'snow-bottom-right.webp',
  'bauble-snow.webp', 'bauble-snowflake.webp', 'bauble-vial.webp',
  'platform-snow-rim.webp',
  ...Array.from({ length: 5 }, (_, i) => `snowflake-ice-0${i + 1}.webp`)
]
let prepared

// Decode before mounting the animated layers, retaining decoded images for reuse.
const images = []
export function prepareWinterAssets() {
  if (!prepared) {
    prepared = Promise.allSettled(winterFiles.map(file => {
      const image = new Image()
      image.decoding = 'async'
      image.fetchPriority = 'low'
      image.src = `/season/winter/${file}`
      images.push(image)
      return image.decode()
    }))
  }
  return prepared
}

export function waitForWinterAssets(maxWait = 1200) {
  return new Promise(resolve => {
    const timer = setTimeout(resolve, maxWait)
    prepareWinterAssets().then(() => { clearTimeout(timer); resolve() })
  })
}
