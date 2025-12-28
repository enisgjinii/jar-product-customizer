"use server"

const API_KEY = "7ac9d0d8-2c2a1729-0a51382b-b85cd112"
const API_BASE = "https://api.exconvert.com/convert"
const CURRENCY_SYMBOLS: Record<string, string> = {
    EUR: "€", GBP: "£", JPY: "¥", CAD: "C$", AUD: "A$",
    CHF: "CHF", CNY: "¥", INR: "₹", SGD: "S$", KRW: "₩"
}

export async function getLiveCurrencyRate(amount: number, toCurrency: string): Promise<string | null> {
    try {
        const response = await fetch(`${API_BASE}?from=USD&to=${toCurrency}&amount=${amount}&access_key=${API_KEY}`, {
            cache: 'no-store' // Ensure fresh data
        })

        if (!response.ok) {
            console.error("Currency API Error:", response.status, response.statusText)
            return null
        }

        const data = await response.json()
        if (data && (data.success || data.result)) {
            // The API returns result like { EUR: 127.42010476, rate: 0.849524 }
            // We need to extract the value using the currency code
            const resultObj = data.result
            let val: number | undefined

            // Try to find the value by currency code
            if (typeof resultObj === 'object' && resultObj !== null) {
                val = resultObj[toCurrency]
            }

            // Fallback or direct value check
            if (val === undefined && typeof resultObj === 'number') {
                val = resultObj
            }

            if (val !== undefined) {
                const symbol = CURRENCY_SYMBOLS[toCurrency] || toCurrency
                return `${symbol}${Number(val).toFixed(2)}`
            }
        }

        console.error("Currency API Data Error:", data)
        return null
    } catch (err) {
        console.error("Failed to fetch currency rate", err)
        return null
    }
}
