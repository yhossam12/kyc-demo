
import React from 'react';
import { useCurrency } from '@/hooks/useCurrency';

interface PriceDisplayProps {
  priceInCents: number;
  priceAED?: number;
  priceSAR?: number;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  period?: 'month' | 'once';
  currency?: 'USD' | 'AED' | 'SAR';
}

const PriceDisplay = ({
  priceInCents,
  priceAED,
  priceSAR,
  size = 'md',
  className = '',
  period,
  currency: currencyProp
}: PriceDisplayProps) => {
  const { currency: contextCurrency } = useCurrency();
  const currency = currencyProp || contextCurrency;

  // Get price based on currency
  const getPrice = () => {
    switch (currency) {
      case 'AED':
        return priceAED !== undefined ? priceAED : priceInCents;
      case 'SAR':
        return priceSAR !== undefined ? priceSAR : priceInCents;
      default:
        return priceInCents;
    }
  };

  // Format based on size
  const textSize = size === 'sm' 
    ? 'text-sm' 
    : size === 'lg'
      ? 'text-lg'
      : '';

  // const formattedPrice = new Intl.NumberFormat('en-US', {
  //   style: 'currency',
  //   currency: currency,
  //   minimumFractionDigits: 2,
  //   maximumFractionDigits: 2,
  // }).format(getPrice());
  const price = getPrice();
  const hasDecimals = price % 1 !== 0;

  const formattedPrice = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency,
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(price);

  return (
    <span className={`${textSize} ${className}`}>
      {formattedPrice}
      {period && <span className="text-sm text-black-500 ml-1">/{period}</span>}
    </span>
  );
};

export default PriceDisplay;
