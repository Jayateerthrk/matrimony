This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Admin dashboard setup

1. Run `supabase/migrations/20261227000000_admin_profile_management.sql` and `supabase/migrations/20261227000001_profile_reactivation_requests.sql` in the Supabase SQL Editor.
2. Add the admin account email to the server-only `ADMIN_EMAILS` setting in `.env.local`. Multiple emails can be comma-separated.
3. Restart the development server and open `/admin` while signed in with that account.

Admin access is checked by the server. Keep `SUPABASE_SERVICE_ROLE_KEY` server-only. Deactivated profiles are hidden from match results and contact unlocks. Members can request reactivation from their Profile or Match Workbench; requests appear in the Activation Requests section for admin review. Payment records are read-only in this dashboard; payment status continues to come from Razorpay verification.

## Membership plan

Edit the amount and duration in `src/lib/membership/plan.ts`. Duration is configured in months. For example, change `durationMonths` from `12` to `6` to make future purchases six-month memberships. Apply `supabase/migrations/20261228000000_membership_duration_and_renewal.sql` before deploying expiry and renewal support. Existing paid memberships are backfilled as 12-month terms.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
