import React, { createContext, useState, useContext, ReactNode, useEffect } from 'react';
import { CurrencyCode, currencies, formatPriceWithCurrency } from '@/lib/currency';
import { detectUserCurrency } from '@/lib/geolocation';

interface CurrencyContextType {
  currency: CurrencyCode;
  setCurrency: (currency: CurrencyCode) => void;
  formatPrice: (priceInUSD: number) => string;
  availableCurrencies: CurrencyCode[];
}

const CurrencyContext = createContext<CurrencyContextType | undefined>(undefined);

interface CurrencyProviderProps {
  children: ReactNode;
  defaultCurrency?: CurrencyCode;
}

export const CurrencyProvider = ({ 
  children, 
  defaultCurrency = 'USD' 
}: CurrencyProviderProps) => {
  const [currency, setCurrency] = useState<CurrencyCode>(() => {
    // Try to get stored currency preference from localStorage
    const storedCurrency = localStorage.getItem('currencyPreference') as CurrencyCode | null;
    return storedCurrency && currencies[storedCurrency] ? storedCurrency : defaultCurrency;
  });

  const [isAutoDetected, setIsAutoDetected] = useState(false);

  // Auto-detect currency on first load if no preference is stored
  useEffect(() => {
    const autoDetectCurrency = async () => {
      const storedCurrency = localStorage.getItem('currencyPreference');
      
      // Only auto-detect if no preference is stored and we haven't auto-detected yet
      if (!storedCurrency && !isAutoDetected) {
        try {
          const detectedCurrency = await detectUserCurrency();
          if (detectedCurrency && currencies[detectedCurrency as CurrencyCode]) {
            setCurrency(detectedCurrency as CurrencyCode);
            // Don't store auto-detected currency to localStorage yet
            // Only store when user manually changes it
            setIsAutoDetected(true);
          }
        } catch (error) {
          console.warn('Failed to auto-detect currency:', error);
        }
      }
    };

    autoDetectCurrency();
  }, [isAutoDetected]);

  const handleSetCurrency = (newCurrency: CurrencyCode) => {
    setCurrency(newCurrency);
    localStorage.setItem('currencyPreference', newCurrency);
    setIsAutoDetected(true); // Mark as manually set
  };

  const formatPrice = (priceInUSD: number) => {
    return formatPriceWithCurrency(priceInUSD, currency);
  };

  const availableCurrencies = Object.keys(currencies) as CurrencyCode[];

  const contextValue: CurrencyContextType = {
    currency,
    setCurrency: handleSetCurrency,
    formatPrice,
    availableCurrencies,
  };

  return (
    <CurrencyContext.Provider value={contextValue}>
      {children}
    </CurrencyContext.Provider>
  );
};

export const useCurrency = () => {
  const context = useContext(CurrencyContext);
  if (context === undefined) {
    throw new Error('useCurrency must be used within a CurrencyProvider');
  }
  return context;
};