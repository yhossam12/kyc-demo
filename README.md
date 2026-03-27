# Revent Business — Onboarding Module (Reference)

This repo contains **only the onboarding flow** of the Revent Business platform, extracted for the KYC automation project.

## What's Here

This is the complete user journey from discovery to order placement:

### 1. Discovery
User lands on business.revent.store, browses available devices.
- `client/src/pages/Home.tsx` — Landing page
- `client/src/pages/Products.tsx` — Product catalog
- `client/src/pages/ProductDetails.tsx` — Single product view
- `client/src/pages/Bundles.tsx`, `BundleCategories.tsx`, `BundleDetails.tsx` — Bundle packages
- `client/src/pages/OrderBook.tsx` — Pricing reference

### 2. Product Request / Quote
User submits a device rental request, admin responds with a quotation.
- `client/src/pages/RequestProductNew.tsx` — 5-step request wizard
- `client/src/pages/TrackRequest.tsx` — Track request status
- `client/src/pages/QuotationView.tsx` — View admin's quote
- `server/productRequestRoutes.ts` — API endpoints

### 3. Business Registration (3-Step KYC)
User registers their business and uploads identity documents.
- `client/src/pages/registration/RegistrationFlow.tsx` — Orchestrator
- `client/src/pages/registration/Step1BasicInfo.tsx` — Name, email, company, phone
- `client/src/pages/registration/Step2Identity.tsx` — ID card upload (front + back)
- `client/src/pages/registration/Step3BusinessDocs.tsx` — Trade license, bank statement, VAT cert
- `client/src/pages/registration/RegistrationSuccess.tsx` — Completion confirmation
- `server/registration.ts` — Registration API (step1, step2, step3)
- `server/objectStorage.ts` — Document file storage

### 4. KYC Document Management
Post-registration document re-upload and status tracking.
- `client/src/pages/DocumentUpload.tsx` — Document management UI
- KYC gate in `server/orders.ts` — blocks checkout until `id_card_front`, `id_card_back`, `trade_license` all approved

### 5. Checkout
User places an order with Stripe, COD, or Direct Debit.
- `client/src/pages/Cart.tsx` — Shopping cart
- `client/src/pages/Checkout.tsx` — Payment selection and order placement
- `client/src/pages/OrderConfirmation.tsx` — Confirmation page
- `server/orders.ts` — Order creation, payment processing
- `server/stripe.ts` — Stripe integration

## Key Database Tables (in `shared/schema.ts`)

| Table | Role in Onboarding |
|-------|-------------------|
| `users` | User accounts, auth |
| `documentUploads` | KYC documents (type, status, file URL) |
| `products`, `productVariants` | Device catalog |
| `productRequests`, `productRequestItems` | Device rental requests |
| `quotations` | Admin-generated quotes |
| `orders` | Placed orders |
| `companyInformation` | Business details from registration |
| `billingAddresses` | Billing info from checkout |

## KYC Automation Integration Point

The KYC automation module should hook into:

1. **Trigger:** After registration Step 2 & Step 3 complete (documents uploaded)
2. **Input:** Document URLs from `documentUploads` table + user info from `users` table
3. **Output:** Risk score (0-100) + per-document verification status
4. **Routing:**
   - Score >= 90 → auto-approve all documents
   - Score 70-89 → flag for manual review
   - Score < 70 → auto-decline, notify user

See `kyc-automation-dev-guide.pdf` (shared separately) for full specification.

## What's NOT Here

This repo does NOT contain: admin dashboard, billing pipeline, invoice generation, subscription management, employee portal, support tickets, partnerships, or any post-checkout operations.

## Tech Stack

- **Frontend:** React + TypeScript, Wouter (routing), TanStack Query, Tailwind CSS
- **Backend:** Express.js + TypeScript
- **Database:** PostgreSQL (Neon serverless), Drizzle ORM
- **Payments:** Stripe
- **Auth:** JWT (HS256)
