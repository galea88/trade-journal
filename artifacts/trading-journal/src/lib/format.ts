/** "$1,234.56" for the absolute value; prefix the sign yourself where needed. */
export function formatMoney(value: number): string {
  return (
    '$' +
    Math.abs(value).toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  )
}

/** "-$1,234.56" for negatives, "$1,234.56" otherwise. */
export function formatSignedMoney(value: number, { plus = false } = {}): string {
  const sign = value < 0 ? '-' : plus && value > 0 ? '+' : ''
  return sign + formatMoney(value)
}

/** The server's `{ error }` message from a failed API call, or a fallback. */
export function apiErrorMessage(err: unknown, fallback = 'Something went wrong'): string {
  const data = (err as { data?: { error?: unknown } } | null)?.data
  if (data && typeof data.error === 'string') return data.error
  return fallback
}
