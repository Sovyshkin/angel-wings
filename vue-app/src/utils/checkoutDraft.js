// Short-lived navigation state only: personal fields never enter browser storage.
// A different account, completed checkout or empty basket invalidates the draft.
export function createCheckoutDraftCache() {
  let entry = null
  const clone = value => JSON.parse(JSON.stringify(value))
  return {
    save(owner, value) { entry = { owner, value: clone(value) } },
    read(owner) {
      if (!entry || entry.owner !== owner) { entry = null; return null }
      return clone(entry.value)
    },
    clear() { entry = null }
  }
}
export const checkoutDraftCache = createCheckoutDraftCache()
export const previewCheckoutDraftCache = createCheckoutDraftCache()
