
import Stripe from 'stripe';

const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
console.log('Server Stripe initialization:', stripeSecretKey ? 'Secret key exists' : 'Secret key missing');

export const stripe = new Stripe(stripeSecretKey || '', {
  apiVersion: '2023-10-16'
});

// Verify stripe connection
stripe.customers.list({ limit: 1 })
  .then(() => console.log('✅ Stripe connection verified'))
  .catch(err => console.error('❌ Stripe connection failed:', err.message));
