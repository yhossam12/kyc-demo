// Currency utility functions

export type CurrencyCode = "USD" | "AED" | "SAR";

export interface CurrencyInfo {
  code: CurrencyCode;
  symbol: string;
  name: string;
  decimalPlaces: number;
}

// Exchange rates (relative to USD) - Not used anymore
// These would typically come from an API in a production app
export const currencies: Record<CurrencyCode, CurrencyInfo> = {
  USD: {
    code: "USD",
    symbol: "$",
    name: "US Dollar",
    decimalPlaces: 2,
  },
  AED: {
    code: "AED",
    symbol: "د.إ",
    name: "UAE Dirham",
    decimalPlaces: 2,
  },
  SAR: {
    code: "SAR",
    symbol: "ر.س",
    name: "Saudi Riyal",
    decimalPlaces: 2,
  },
};


/**
 * Format a price for display according to currency settings
 */
export function formatPrice(price: number, currencyCode: CurrencyCode): string {
  const currencyInfo = currencies[currencyCode];

  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: currencyCode,
    minimumFractionDigits: currencyInfo.decimalPlaces,
    maximumFractionDigits: currencyInfo.decimalPlaces,
  }).format(price);
}

/**
 * Format a price in USD and convert/format to target currency - Simplified
 */
export function formatPriceWithCurrency(
  priceInUSD: number,
  currencyCode: CurrencyCode,
): string {
  return formatPrice(priceInUSD, currencyCode);
}