
import { Elements } from '@stripe/react-stripe-js';
import React from 'react';
import { stripePromise } from '../lib/stripe';

export const StripeElementsProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  return (
    <Elements stripe={stripePromise}>
      {children}
    </Elements>
  );
};
