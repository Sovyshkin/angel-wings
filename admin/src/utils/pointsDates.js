export const pointsDateToInput = value => value ? new Date(Date.parse(value) + 3 * 3600000).toISOString().slice(0, 16) : ''
export const pointsDateFromInput = value => value ? new Date(`${value}+03:00`).toISOString() : ''
