
// Geolocation utility for automatic currency detection

export interface CountryCurrencyMapping {
  [countryCode: string]: string;
}

// Map country codes to currency codes
export const countryCurrencyMap: CountryCurrencyMapping = {
  // Middle East - AED
  'AE': 'AED', // UAE
  
  // Middle East - SAR
  'SA': 'SAR', // Saudi Arabia
  
  // USD regions
  'US': 'USD', // United States
  'CA': 'USD', // Canada
  'GB': 'USD', // United Kingdom
  'AU': 'USD', // Australia
  'NZ': 'USD', // New Zealand
  'SG': 'USD', // Singapore
  'HK': 'USD', // Hong Kong
  'JP': 'USD', // Japan
  'KR': 'USD', // South Korea
  'IN': 'USD', // India
  'PH': 'USD', // Philippines
  'MY': 'USD', // Malaysia
  'TH': 'USD', // Thailand
  'VN': 'USD', // Vietnam
  'ID': 'USD', // Indonesia
  'BD': 'USD', // Bangladesh
  'PK': 'USD', // Pakistan
  'LK': 'USD', // Sri Lanka
  'NP': 'USD', // Nepal
  'MM': 'USD', // Myanmar
  'KH': 'USD', // Cambodia
  'LA': 'USD', // Laos
  'BN': 'USD', // Brunei
  'MV': 'USD', // Maldives
  'BT': 'USD', // Bhutan
  'AF': 'USD', // Afghanistan
  'MN': 'USD', // Mongolia
  'KZ': 'USD', // Kazakhstan
  'UZ': 'USD', // Uzbekistan
  'KG': 'USD', // Kyrgyzstan
  'TJ': 'USD', // Tajikistan
  'TM': 'USD', // Turkmenistan
  
  // European countries
  'DE': 'USD', // Germany
  'FR': 'USD', // France
  'IT': 'USD', // Italy
  'ES': 'USD', // Spain
  'NL': 'USD', // Netherlands
  'BE': 'USD', // Belgium
  'AT': 'USD', // Austria
  'CH': 'USD', // Switzerland
  'SE': 'USD', // Sweden
  'NO': 'USD', // Norway
  'DK': 'USD', // Denmark
  'FI': 'USD', // Finland
  'IE': 'USD', // Ireland
  'PT': 'USD', // Portugal
  'GR': 'USD', // Greece
  'PL': 'USD', // Poland
  'CZ': 'USD', // Czech Republic
  'HU': 'USD', // Hungary
  'SK': 'USD', // Slovakia
  'SI': 'USD', // Slovenia
  'HR': 'USD', // Croatia
  'RO': 'USD', // Romania
  'BG': 'USD', // Bulgaria
  'EE': 'USD', // Estonia
  'LV': 'USD', // Latvia
  'LT': 'USD', // Lithuania
  
  // Other regions that might prefer USD for business
  'BR': 'USD', // Brazil
  'MX': 'USD', // Mexico
  'AR': 'USD', // Argentina
  'CL': 'USD', // Chile
  'CO': 'USD', // Colombia
  'PE': 'USD', // Peru
  'ZA': 'USD', // South Africa
  'NG': 'USD', // Nigeria
  'KE': 'USD', // Kenya
  'EG': 'USD', // Egypt
  'MA': 'USD', // Morocco
  'TN': 'USD', // Tunisia
  'DZ': 'USD', // Algeria
  'LY': 'USD', // Libya
  'SD': 'USD', // Sudan
  'ET': 'USD', // Ethiopia
  'UG': 'USD', // Uganda
  'TZ': 'USD', // Tanzania
  'RW': 'USD', // Rwanda
  'GH': 'USD', // Ghana
  'CI': 'USD', // Ivory Coast
  'SN': 'USD', // Senegal
  'CM': 'USD', // Cameroon
  'AO': 'USD', // Angola
  'ZM': 'USD', // Zambia
  'ZW': 'USD', // Zimbabwe
  'BW': 'USD', // Botswana
  'NA': 'USD', // Namibia
  'MW': 'USD', // Malawi
  'MZ': 'USD', // Mozambique
  'MG': 'USD', // Madagascar
  'MU': 'USD', // Mauritius
  'SC': 'USD', // Seychelles
  
  // Gulf countries that might use AED
  'BH': 'AED', // Bahrain
  'QA': 'AED', // Qatar
  'KW': 'AED', // Kuwait
  'OM': 'AED', // Oman
  
  // Countries that might prefer SAR
  'YE': 'SAR', // Yemen
  'JO': 'SAR', // Jordan
  
  // Add more mappings as needed
};

export async function getUserCountry(): Promise<string | null> {
  const apis = [
    { url: 'https://ipinfo.io/json', extract: (data: any) => data.country },
    { url: 'https://api.country.is/', extract: (data: any) => data.country },
    { url: 'https://ipapi.co/json/', extract: (data: any) => data.country_code },
    { url: 'https://ip-api.com/json/', extract: (data: any) => data.countryCode },
  ];

  const timeout = 2500;

  const racePromises = apis.map(async (api) => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(api.url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (data.status === 'fail' || data.error) throw new Error('API error');
      const code = api.extract(data);
      if (code && code !== 'undefined' && code !== '') return code.toUpperCase();
      throw new Error('No country code');
    } catch {
      clearTimeout(timeoutId);
      throw new Error('failed');
    }
  });

  try {
    return await Promise.any(racePromises);
  } catch {
    console.warn('All geolocation APIs failed');
    return null;
  }
}

// Get currency based on country
export function getCurrencyForCountry(countryCode: string): string {
  return countryCurrencyMap[countryCode] || 'USD';
}

const GEO_CACHE_KEY = 'detected_currency';
const GEO_CACHE_EXPIRY_KEY = 'detected_currency_expiry';
const GEO_CACHE_DURATION = 24 * 60 * 60 * 1000;

export async function detectUserCurrency(): Promise<string> {
  try {
    const cached = localStorage.getItem(GEO_CACHE_KEY);
    const expiry = localStorage.getItem(GEO_CACHE_EXPIRY_KEY);
    if (cached && expiry && Date.now() < parseInt(expiry, 10)) {
      return cached;
    }
  } catch {}

  try {
    const countryCode = await getUserCountry();
    if (countryCode) {
      const currency = getCurrencyForCountry(countryCode);
      try {
        localStorage.setItem(GEO_CACHE_KEY, currency);
        localStorage.setItem(GEO_CACHE_EXPIRY_KEY, String(Date.now() + GEO_CACHE_DURATION));
      } catch {}
      return currency;
    }
  } catch (error) {
    console.warn('Currency detection failed:', error);
  }

  return 'USD';
}
