/** Reads an amount typed by the user: "12500", "£12,500" or "12.5k". Null means it is not a price. */
export function parseAmount(text: string): number | null {
  const match = /^£?(\d+(?:\.\d{1,3})?)(k?)$/i.exec(text.replace(/[,\s]/g, ''))
  if (!match) return null
  const amount = Math.round(Number(match[1]) * (match[2] ? 1000 : 1))
  return amount > 0 && amount < 10_000_000 ? amount : null
}
