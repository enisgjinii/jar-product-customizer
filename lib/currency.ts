export const getCurrencyData = (locale: string = "en-US") => {
  const currencies: Record<string, { code: string; symbol: string; rate: number }> = {
    "en-US": { code: "USD", symbol: "$", rate: 1 },
    "en-GB": { code: "GBP", symbol: "£", rate: 0.79 },
    "de-DE": { code: "EUR", symbol: "€", rate: 0.95 },
    "fr-FR": { code: "EUR", symbol: "€", rate: 0.95 },
    "ja-JP": { code: "JPY", symbol: "¥", rate: 150 },
    "sq-AL": { code: "ALL", symbol: "L", rate: 90 },
  }

  return currencies[locale] || currencies["en-US"]
}

export const formatPrice = (price: number, locale: string = "en-US") => {
  const data = getCurrencyData(locale)
  const convertedPrice = price * data.rate
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: data.code,
  }).format(convertedPrice)
}
