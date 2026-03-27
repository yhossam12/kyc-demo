import { loadStripe } from '@stripe/stripe-js';

const stripeKey = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY;
console.log('Initializing Stripe with key:', stripeKey ? 'Key exists' : 'Key missing');
export const stripePromise = loadStripe(stripeKey);

stripePromise.then(stripe => {
  console.log('Stripe initialized:', stripe ? 'Success' : 'Failed');
}).catch(err => {
  console.error('Stripe initialization error:', err);
});