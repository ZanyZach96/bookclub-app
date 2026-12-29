# BookClub Membership Application

Application-only membership flow for BookClub by Bookend Ventures. Applicants submit their details and save a payment method with Stripe Checkout in setup mode. $0 is charged until an admin approves the application.

## Flow

1. Public application at `/`
2. Stripe Checkout `mode: setup` saves a card or bank account
3. `/success` verifies the Checkout Session and marks the application `pending_review`
4. `/admin` reviews applications, then Approve & Charge or Decline
5. `/admin/members` lists current members, email opens, and replies to `club@bookend.vc`

If `STRIPE_SECRET_KEY` is not set, the app runs in Sandbox Preview Mode so the full applicant and admin flow can be tested without Stripe.

## Environment

Copy `.env.example` and set:

- `POSTGRES_URL` or `DATABASE_URL` — hosted Postgres on Vercel
- `ADMIN_PASSWORD` — required to unlock `/admin`
- `SESSION_SECRET` — optional; signs the admin session cookie
- `NEXT_PUBLIC_APP_URL` — optional public site URL for Stripe redirects
- `STRIPE_SECRET_KEY` — optional at launch; enables real Checkout setup
- `STRIPE_PRICE_ID` — optional; defaults to `price_1Ur4BO5zk5EuzKI9FympQ3tg`
- `STRIPE_WEBHOOK_SECRET` — required to accept `/api/stripe/webhook`
- `RESEND_API_KEY` and `RESEND_FROM_EMAIL` — optional welcome email after approval
- `RESEND_WEBHOOK_SECRET` — optional; verifies `/api/resend/webhook`
- `RESEND_REPLY_TO` — optional; defaults to `club@bookend.vc` on outbound Resend mail
- `INBOUND_SYNC_TOKEN` — shared secret for `POST /api/inbound/ingest`

Webhook endpoint: `/api/stripe/webhook` for `checkout.session.completed`.
Resend webhook endpoint: `/api/resend/webhook` for delivery, open, and inbound events.
Gmail ingest endpoint: `/api/inbound/ingest` for replies synced from `club@bookend.vc`.

## Local development

```bash
npm install
npm run dev
```

Local data is stored in `.bookclub.db` when no Postgres URL is set. Vercel deployments use Postgres and run schema migrations automatically on cold start.
