// Formatting for the "Rating on Efficiency" rows of the monitoring tools:
//   Basis -> a percentage with a % sign (rounded to at most 2 decimals: 100%, 93.33%, 87.5%)
//   SMPs  -> two decimal places (5 -> 5.00)
// The on-screen tables and the Excel exports both use these, so they always agree.

// A number from 93.3333, "93.3333", "93.3333%" or " 5 ".
// Returns null for '', '%', NaN, null, undefined and non-numeric text.
export const parseRatingNumber = (value) => {
  if (value === null || value === undefined) return null
  if (typeof value === 'number') return Number.isFinite(value) ? value : null

  const text = String(value).replace(/%/g, '').trim()
  if (text === '') return null
  const number = Number(text)
  return Number.isFinite(number) ? number : null
}

export const roundTo = (number, decimals) => {
  const factor = 10 ** decimals
  return Math.round((number + Number.EPSILON) * factor) / factor
}

// How many decimals a percentage needs once rounded to 2 places (0, 1 or 2)
export const ratingPercentDecimals = (number) => {
  const rounded = roundTo(number, 2)
  return Number.isInteger(rounded) ? 0 : (String(rounded).split('.')[1] || '').length
}

// Text typed into a cell that isn't a number is shown as it is; an empty cell or a lone % shows nothing
const nonNumericText = (value) => {
  const text = typeof value === 'string' ? value.trim() : ''
  return text.replace(/%/g, '').trim() === '' ? '' : text
}

// 93.3333 -> "93.33%", 100 -> "100%", 0 -> "0%", '' -> ''
export const formatRatingPercent = (value) => {
  const number = parseRatingNumber(value)
  return number === null ? nonNumericText(value) : `${roundTo(number, 2)}%`
}

// 5 -> "5.00", 4.5 -> "4.50", '' -> ''
export const formatRatingTwoDecimals = (value) => {
  const number = parseRatingNumber(value)
  return number === null ? nonNumericText(value) : number.toFixed(2)
}
