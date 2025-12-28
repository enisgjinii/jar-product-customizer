'use server'

/**
 * Detects the user's currency based on their IP address.
 * Uses a public IP geolocation service.
 * @returns The 3-letter currency code (e.g., 'USD', 'EUR', 'GBP')
 */
export async function detectUserCurrency() {
    try {
        // Using ipapi.co for simple JSON response with currency field
        // In production, you might want to use request headers (e.g. x-vercel-ip-country)
        // or a paid service for higher limits.
        const response = await fetch('https://ipapi.co/json/', {
            next: { revalidate: 3600 } // Cache for 1 hour
        })

        if (!response.ok) {
            throw new Error('Failed to fetch location data')
        }

        const data = await response.json()
        return data.currency || 'USD'
    } catch (error) {
        console.error('Currency detection failed:', error)
        return 'USD' // Fallback
    }
}
