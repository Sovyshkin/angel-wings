// A settlement type does not distinguish namesakes; their region does.
export function cityNameKey(value) {
  return String(value || '').toLocaleLowerCase('ru').replace(/ё/g, 'е')
    .replace(/\s*\((?:рп|пгт|п|с|д|х|ст-ца)\)\s*$/iu, '')
    .replace(/^(?:р\.?\s*п\.?|пгт\.?|п\.?|пос[её]лок(?:\s+городского\s+типа)?|рабочий\s+пос[её]лок|с\.?|село|д\.?|деревня|х\.?|хутор|ст-ца|станица)\s+/iu, '')
    .replace(/[‐‑–—-]/g, ' ').replace(/\s+/g, ' ').trim()
}

export function unambiguousCity(query, candidates) {
  if (candidates.length === 1) return candidates[0]
  const exact = candidates.filter(candidate => cityNameKey(candidate.city) === cityNameKey(query))
  return exact.length === 1 ? exact[0] : null
}
