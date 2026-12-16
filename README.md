# Frontline Hardware

Frontline Hardware is a responsive hardware and construction-supply storefront for Nairobi, Kenya, with a Supabase-backed staff dashboard for products, offers, enquiries, and storefront settings.

## Project Structure

- `frontline-hardware-integrated/` - integrated storefront, admin dashboard, assets, and review-only SQL
- `index_24/` and `admin2/` - previous source retained for reference
- `netlify.toml` and `vercel.json` - deployment output and security headers
- `SECURITY_HARDENING_SUMMARY.md` - deployment and database security notes
- `SUPABASE_RLS_HARDENING_CHECKLIST.md` - Supabase setup and verification checklist

## Run Locally

This is a static site. Serve the repository root over HTTP so local assets, JSON configuration, and browser requests work correctly.

```powershell
npx serve .
```

Then open:

- Storefront: `http://localhost:3000/`
- Admin dashboard: `http://localhost:3000/admin/`

The project also includes a `package.json` with the frontend dependency manifest and an `npm run audit` security audit command.

## Deployment

The deployment configuration builds the integrated package into `netlify-output`, serving the storefront at `/` and the staff dashboard at `/admin/`. SQL migrations, deployment notes, and the package's Netlify ignore file are not published.

```text
Build command: node scripts/build-netlify.js
Publish directory: netlify-output
```

Netlify reads these settings from `netlify.toml`; Vercel reads them from `vercel.json`. To deploy on Vercel, import the GitHub repository with the project root as the root directory. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, or `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, in Vercel for Production, Preview, and Development; do not set conflicting values for both names. The build writes them to the public runtime config files. Use only a publishable key, never a service-role key. Admin routes receive no-index and no-cache headers. Admin data access remains protected by Supabase authentication and row-level security.

Vercel builds inject Web Analytics and Speed Insights into storefront HTML pages using `@vercel/analytics` and `@vercel/speed-insights`; staff admin pages are excluded, and Netlify builds do not load Vercel tracking. Enable these features in the Vercel project dashboard to collect data.

## Supabase Setup

Runtime configuration is stored in:

- `frontline-hardware-integrated/site-config.json`
- `frontline-hardware-integrated/admin/admin-config.json`

Before using the admin dashboard in a new environment:

1. Configure the Supabase URL and publishable/anon key.
2. Review SQL migrations in `frontline-hardware-integrated/` and apply only those confirmed necessary.
3. Apply and verify the RLS policies using `SUPABASE_RLS_HARDENING_CHECKLIST.md`.
4. Create a user with the required staff, manager, or admin role.

Never place a Supabase service-role key or other private secret in browser-facing files.

## Main Features

- Responsive storefront for phones, tablets, and desktop monitors
- Product catalogue and category pages
- Offers and deals
- Quote list and WhatsApp enquiry flows
- Delivery request form
- Product search and filtering
- Dark mode
- Staff product, offer, enquiry, and storefront settings management
- Security headers and Supabase row-level security support
