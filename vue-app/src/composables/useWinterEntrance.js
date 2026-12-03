import { onMounted, onBeforeUnmount, watch } from 'vue'
import { moleculeTransition } from './moleculeTransition'

// All mounted decorations share one read phase, then one animation-write phase.
const pending = new Set()
let batchFrame = 0
function schedule(entrance) {
  pending.add(entrance)
  if (batchFrame) return
  batchFrame = requestAnimationFrame(() => {
    batchFrame = 0
    const entrances = [...pending]
    pending.clear()
    const plans = entrances.flatMap(entrance => entrance.measure())
    plans.forEach(start => start())
  })
}

// Translate is independent of the existing idle transforms and scroll springs.
export function useWinterEntrance(root, selector) {
  const animations = new Set()
  let disposed = false
  const entrance = { measure }
  const cancel = () => {
    pending.delete(entrance)
    animations.forEach(animation => animation.cancel())
    animations.clear()
  }
  watch(() => moleculeTransition.isRunning, running => { if (running) cancel() })

  function measure() {
    if (disposed || moleculeTransition.isRunning || !root.value) return []
    return [...root.value.querySelectorAll(selector)].flatMap((element, index) => {
      const style = getComputedStyle(element)
      if (style.display === 'none') return []
      const opacity = style.opacity
      const rect = element.getBoundingClientRect()
      const left = rect.left + rect.width / 2 < window.innerWidth / 2
      let x = left ? -65 : 65
      let y = -100
      if (element.matches('.winter-scene__corner')) y = 150
      else if (element.matches('.winter-header-decor__toy')) { x = 0; y = -170 }
      else if (element.closest('.winter-ornaments')) y = 55
      else if (element.matches('.winter-platform-decor__rim, .winter-scene__particles')) x = y = 0
      return [() => {
        if (disposed) return
        const previousWillChange = element.style.willChange
        element.style.willChange = 'translate, opacity'
        const animation = element.animate([
          { translate: `${x}px ${y}px`, opacity: 0 },
          { translate: '0px 0px', opacity }
        ], {
          duration: 1100, delay: Math.min(index * 90, 450),
          easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards'
        })
        animations.add(animation)
        const finish = () => {
          animations.delete(animation)
          element.style.willChange = previousWillChange
        }
        animation.finished.then(finish, finish)
      }]
    })
  }

  onMounted(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || moleculeTransition.isRunning) return
    schedule(entrance)
  })
  onBeforeUnmount(() => { disposed = true; cancel() })
}
