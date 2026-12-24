export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const day = new Date(`${value}T12:00:00Z`)
  return Number.isFinite(day.getTime()) && day.toISOString().slice(0, 10) === value
}

export const reportDate = (value) => validDate(value?.length === 7 ? `${value}-01` : value)
export const sourceUrl = (value) => typeof value === 'string' && /^https:\/\//.test(value) && URL.canParse(value)
