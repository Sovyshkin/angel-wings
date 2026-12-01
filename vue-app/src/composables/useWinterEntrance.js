import { onMounted, onBeforeUnmount, watch } from 'vue'
import { moleculeTransition } from './moleculeTransition'

// Translate is independent of the existing idle transforms and scroll springs.
export function useWinterEntrance(root, selector) {
  const animations = new Set()
  let frame = 0
  let disposed = false
  const cancel = () => {
    animations.forEach(animation => animation.cancel())
    animations.clear()
  }
  watch(() => moleculeTransition.isRunning, running => { if (running) cancel() })

  onMounted(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || moleculeTransition.isRunning) return
    frame = requestAnimationFrame(() => {
      if (disposed || moleculeTransition.isRunning) return
      root.value?.querySelectorAll(selector).forEach((element, index) => {
        if (getComputedStyle(element).display === 'none') return
        const rect = element.getBoundingClientRect()
        const left = rect.left + rect.width / 2 < window.innerWidth / 2
        let x = left ? -65 : 65
        let y = -100
        if (element.matches('.winter-scene__corner')) y = 150
        else if (element.matches('.winter-header-decor__toy')) { x = 0; y = -170 }
        else if (element.closest('.winter-ornaments')) y = 55
        else if (element.matches('.winter-platform-decor__rim, .winter-scene__particles')) x = y = 0
        const animation = element.animate([
          { translate: `${x}px ${y}px`, opacity: 0 },
          { translate: '0px 0px', opacity: getComputedStyle(element).opacity }
        ], {
          duration: 1100, delay: Math.min(index * 90, 450),
          easing: 'cubic-bezier(.16, 1, .3, 1)', fill: 'backwards'
        })
        animations.add(animation)
        animation.finished.then(() => animations.delete(animation), () => animations.delete(animation))
      })
    })
  })
  onBeforeUnmount(() => { disposed = true; cancelAnimationFrame(frame); cancel() })
}
