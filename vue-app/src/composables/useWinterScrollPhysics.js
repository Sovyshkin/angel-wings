import { onMounted, onBeforeUnmount } from 'vue'

const clamp = (value, max) => Math.max(-max, Math.min(max, value))
const presets = {
  atmosphere: { mass: 3, stiffness: 45, damping: 18, depth: .2, scrollInfluence: .4, maxRotation: 0, maxTranslateX: 2, maxTranslateY: 10 },
  pendulum: { mass: 1.5, stiffness: 50, damping: 8, depth: .7, scrollInfluence: .65, maxRotation: 12, maxTranslateX: 0, maxTranslateY: 0 },
  sphere: { mass: 2, stiffness: 70, damping: 15, depth: .8, scrollInfluence: 1, maxRotation: 4, maxTranslateX: 9, maxTranslateY: 28 },
  snowflake: { mass: .8, stiffness: 47, damping: 6, depth: 1, scrollInfluence: 1.15, maxRotation: 15, maxTranslateX: 16, maxTranslateY: 40 },
  molecule: { mass: 1.35, stiffness: 64, damping: 11, depth: .65, scrollInfluence: .9, maxRotation: 3, maxTranslateX: 8, maxTranslateY: 22 }
}

// Semi-implicit integration with bounded substeps is stable across 60/120Hz.
export function stepWinterSpring(axis, target, config, dt, limit) {
  const steps = Math.max(1, Math.ceil(dt / (1 / 120)))
  const h = dt / steps
  for (let i = 0; i < steps; i++) {
    axis.v += (config.stiffness * (target - axis.x) - config.damping * axis.v) / config.mass * h
    axis.x += axis.v * h
    if (Math.abs(axis.x) > limit) { axis.x = clamp(axis.x, limit); axis.v *= .25 }
  }
}

export function useWinterScrollPhysics(enabled) {
  let dispose = () => {}
  onMounted(() => {
    if (!enabled) return
    const nodes = new Map()
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    const mobile = window.matchMedia('(max-width: 767px)')
    let frame = 0, previousTime = 0, previousY = window.scrollY, velocity = 0, previousRaw = 0
    let queued = false, disposed = false
    const active = () => !document.hidden && !reduced.matches && document.documentElement.dataset.season === 'winter'
    function reset(state) {
      for (const axis of state.axes) { axis.x = 0; axis.v = 0 }
      state.body.style.removeProperty('transform')
    }
    function wake() {
      if (!frame && active() && [...nodes.values()].some(s => s.visible)) {
        previousTime = performance.now()
        frame = requestAnimationFrame(tick)
      }
    }
    const intersection = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const state = nodes.get(entry.target)
        if (!state) continue
        state.visible = entry.isIntersecting
        if (!state.visible) reset(state)
      }
      wake()
    })
    function register() {
      queued = false
      if (disposed) return
      for (const [el, state] of nodes) {
        if (!el.isConnected) { intersection.unobserve(el); reset(state); nodes.delete(el) }
      }
      document.querySelectorAll('[data-winter-physics]').forEach(el => {
        if (nodes.has(el)) return
        const type = el.dataset.winterPhysics
        if (!presets[type]) return
        const index = [...document.querySelectorAll(`[data-winter-physics="${type}"]`)].indexOf(el)
        const variation = 1 + (index % 4) * .13
        const config = { ...presets[type], type, mass: presets[type].mass * variation, stiffness: presets[type].stiffness / variation, depth: presets[type].depth * (1 - (index % 3) * .1), direction: index % 2 ? -1 : 1 }
        if (type === 'sphere') {
          config.mass = el.classList.contains('winter-ornaments__sphere--left') ? 1 : el.classList.contains('winter-ornaments__sphere--low') ? 2.4 : el.closest('.hero-neon__assembly--sphere-small') ? 1.1 : 1.8 * variation
        }
        // The composition wrapper owns position + idle motion. Only its child
        // receives scroll transforms; original hero assembly intros stay intact.
        const body = el.querySelector('.winter-physics__body') || el
        const state = { body, config, visible: false, axes: Array.from({ length: 3 }, () => ({ x: 0, v: 0 })) }
        nodes.set(el, state)
        intersection.observe(el)
      })
      if (!active()) { for (const state of nodes.values()) reset(state) }
      else wake()
    }
    function tick(now) {
      frame = 0
      if (!active()) return
      const dt = Math.min(.033, Math.max(.001, (now - previousTime) / 1000))
      previousTime = now
      const y = window.scrollY
      const delta = y - previousY
      const raw = clamp(delta / dt, 2600)
      previousY = y
      const acceleration = clamp((raw - previousRaw) / dt, 18000)
      previousRaw = raw
      velocity += (raw - velocity) * (1 - Math.exp(-dt / .075))
      const drive = clamp(velocity / 2400 + acceleration / 140000, 1)
      const impulse = clamp(delta / 180, 1) * (.35 + .65 * Math.min(1, Math.abs(raw) / 1800))
      let moving = Math.abs(velocity) > 1
      for (const state of nodes.values()) {
        if (!state.visible) continue
        const c = state.config
        const factor = c.depth * c.scrollInfluence * (mobile.matches ? .45 : 1)
        const limits = [c.maxTranslateX, c.maxTranslateY, c.maxRotation]
        const targets = [drive * limits[0] * factor * c.direction * .65, -drive * limits[1] * factor, drive * limits[2] * factor * c.direction]
        const impulseDirections = [c.direction * .65, -1, c.direction]
        for (let i = 0; i < 3; i++) {
          // Transfer a bounded kick to velocity, then let the spring carry the
          // object after the input ends. Slow trackpad deltas remain delicate.
          state.axes[i].v = clamp(state.axes[i].v + impulse * limits[i] * 5 * factor / Math.sqrt(c.mass) * impulseDirections[i], limits[i] * 5)
          stepWinterSpring(state.axes[i], targets[i], c, dt, limits[i])
          if (Math.abs(state.axes[i].x) > .015 || Math.abs(state.axes[i].v) > .06) moving = true
        }
        const [x, yy, angle] = state.axes.map(a => a.x)
        state.body.style.transform = `translate3d(${x.toFixed(3)}px,${yy.toFixed(3)}px,0) rotate(${angle.toFixed(3)}deg)`
      }
      if (moving) frame = requestAnimationFrame(tick)
      else { for (const state of nodes.values()) reset(state); velocity = 0; previousRaw = 0 }
    }
    function scroll() { wake() }
    function visibility() {
      cancelAnimationFrame(frame); frame = 0
      previousY = window.scrollY; velocity = 0; previousRaw = 0
      if (reduced.matches || document.documentElement.dataset.season !== 'winter') { for (const state of nodes.values()) reset(state) }
      wake()
    }
    const mutations = new MutationObserver(() => {
      if (!queued) { queued = true; queueMicrotask(register) }
    })
    mutations.observe(document.querySelector('.app'), { childList: true, subtree: true })
    const season = new MutationObserver(visibility)
    season.observe(document.documentElement, { attributes: true, attributeFilter: ['data-season'] })
    window.addEventListener('scroll', scroll, { passive: true })
    document.addEventListener('visibilitychange', visibility)
    reduced.addEventListener('change', visibility)
    register()
    dispose = () => {
      disposed = true; cancelAnimationFrame(frame)
      mutations.disconnect(); season.disconnect(); intersection.disconnect()
      window.removeEventListener('scroll', scroll)
      document.removeEventListener('visibilitychange', visibility)
      reduced.removeEventListener('change', visibility)
      for (const state of nodes.values()) reset(state)
      nodes.clear()
    }
  })
  onBeforeUnmount(() => dispose())
}
