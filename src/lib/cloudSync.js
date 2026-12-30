import { STORAGE_KEYS } from '@/lib/storage'

const DATA_KEYS = Object.values(STORAGE_KEYS).filter((key) => key !== STORAGE_KEYS.VERSION)
export const readLocalLedger = () => Object.fromEntries(DATA_KEYS.map((key) => [key, localStorage.getItem(key)]).filter(([, value]) => value != null))
export const hasLocalLedger = (payload = readLocalLedger()) => Object.values(payload).some((raw) => {
  try {
    const parsed = JSON.parse(raw)
    const state = parsed?.state || parsed
    return Object.values(state || {}).some((value) => Array.isArray(value) ? value.length > 0 : value && typeof value === 'object' ? Object.keys(value).length > 0 : Boolean(value))
  } catch { return false }
})
export const isSameLedger = (a, b) => {
  const left = a || {}
  const right = b || {}
  return DATA_KEYS.every((key) => (left[key] ?? null) === (right[key] ?? null))
}
export const applyLedger = (payload) => {
  DATA_KEYS.forEach((key) => {
    if (Object.prototype.hasOwnProperty.call(payload || {}, key)) localStorage.setItem(key, payload[key])
    else localStorage.removeItem(key)
  })
}
export const rehydrateStores = async (stores, payload) => {
  for (const store of stores) {
    const key = store.persist?.getOptions?.().name
    if (key && !Object.prototype.hasOwnProperty.call(payload || {}, key)) {
      if (typeof store.getInitialState === 'function') {
        store.setState(store.getInitialState(), true)
      }
      continue
    }
    if (store.persist?.rehydrate) {
      await store.persist.rehydrate()
    }
  }
}
export const replaceCloudLedger = async (supabase, householdId, userId, payload, revision) => {
  const { data, error } = await supabase.from('household_data').update({ payload, revision: revision + 1, updated_by: userId, updated_at: new Date().toISOString() }).eq('household_id', householdId).eq('revision', revision).select('revision').maybeSingle()
  if (error) throw error
  return data?.revision || null
}
