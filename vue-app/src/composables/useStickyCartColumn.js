import { onMounted, onBeforeUnmount, watch } from 'vue'

// Native sticky does the positioning. A small, bounded drift gives scrolling
// weight without intercepting the wheel or creating another scroll container.
export function useStickyCartColumn(columnRef) {
  let dispose = () => {}
  onMounted(() => {
    const desktop = matchMedia('(min-width: 1024px)')
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
    const header = document.querySelector('.header')
    let column = null
    let frame = 0
    let dirty = true
    let stickyTop = 0
    let drift = 0
    let scrollDelta = 0
    let previousY = window.scrollY
    let previousTime = 0

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update)
    }
    function measure() { dirty = true; schedule() }
    function onScroll() {
      const nextY = window.scrollY
      scrollDelta += nextY - previousY
      previousY = nextY
      if (desktop.matches && !reducedMotion.matches) schedule()
    }
    function clearMotion() {
      drift = 0
      scrollDelta = 0
      column?.style.removeProperty('--checkout-cart-drift')
      column?.style.removeProperty('will-change')
    }
    function update(time) {
      frame = 0
      if (!column || !desktop.matches || !column.offsetHeight) {
        clearMotion()
        return
      }
      if (dirty) {
        const headerBottom = header ? header.offsetHeight + (parseFloat(getComputedStyle(header).top) || 0) : 72
        // Tall baskets scroll naturally until their last row is visible, then pin.
        stickyTop = Math.min(headerBottom + 24, window.innerHeight - column.offsetHeight - 24)
        column.style.setProperty('--checkout-cart-sticky-top', `${stickyTop}px`)
        dirty = false
      }
      if (reducedMotion.matches) { clearMotion(); return }
      const elapsed = Math.min(64, Math.max(1, time - (previousTime || time - 16)))
      previousTime = time
      const naturalTop = column.getBoundingClientRect().top - drift
      const pinned = Math.abs(naturalTop - stickyTop) < 2
      drift = pinned ? Math.min(7, drift + Math.abs(scrollDelta) * .035) * Math.exp(-elapsed / 95) : 0
      scrollDelta = 0
      if (drift > .05) {
        column.style.setProperty('--checkout-cart-drift', `${drift.toFixed(3)}px`)
        column.style.willChange = 'translate'
        schedule()
      } else clearMotion()
    }

    const observer = new ResizeObserver(measure)
    if (header) observer.observe(header)
    const stop = watch(columnRef, (next, previous) => {
      if (previous) observer.unobserve(previous)
      column = next
      if (column) observer.observe(column)
      measure()
    }, { immediate: true })
    const appearance = new MutationObserver(measure)
    appearance.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-season'] })
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', measure, { passive: true })
    desktop.addEventListener('change', measure)
    reducedMotion.addEventListener('change', measure)
    dispose = () => {
      stop()
      observer.disconnect()
      appearance.disconnect()
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', measure)
      desktop.removeEventListener('change', measure)
      reducedMotion.removeEventListener('change', measure)
      clearMotion()
      column?.style.removeProperty('--checkout-cart-sticky-top')
    }
  })
  onBeforeUnmount(() => dispose())
}
