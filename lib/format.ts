export function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount)
}

export function formatInrCompact(amount: number): string {
  if (Math.abs(amount) < 100_000) return formatInr(amount)
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(amount)
}

export function formatUsd(amount: number): string {
  const digits = amount !== 0 && Math.abs(amount) < 0.001 ? 6 : 4
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount)
}

export function pluralSuffix(count: number): string {
  return count === 1 ? "" : "s"
}

export function shortModel(name: string): string {
  return name.replace(/^accounts\/fireworks\/(models|routers)\//, "")
}
