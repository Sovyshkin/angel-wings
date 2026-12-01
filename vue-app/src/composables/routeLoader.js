// A delayed overlay must belong to one navigation, including its error path.
export function createRouteLoader(router, setVisible, { delay = 150, maxWait = 10000 } = {}) {
  let pending = null
  let showTimer = null
  let deadlineTimer = null

  function clearTimers() {
    clearTimeout(showTimer)
    clearTimeout(deadlineTimer)
    showTimer = deadlineTimer = null
  }

  function finish(to) {
    if (to && pending !== to) return
    clearTimers()
    pending = null
    setVisible(false)
  }

  const removeBefore = router.beforeEach(to => {
    clearTimers()
    pending = to
    showTimer = setTimeout(() => {
      if (pending === to) setVisible(true)
    }, delay)
    // Lazy chunks and network guards can stall; keep the existing page usable.
    deadlineTimer = setTimeout(() => finish(to), maxWait)
  })
  const removeAfter = router.afterEach(to => finish(to))
  const removeError = router.onError((_error, to) => finish(to))

  return {
    reset: () => finish(),
    dispose() {
      removeBefore()
      removeAfter()
      removeError()
      finish()
    }
  }
}
