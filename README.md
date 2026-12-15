# Daraz Ledger

A mobile-friendly ledger and profit dashboard for Daraz Pakistan sellers: orders, vendors and their price lists, Daraz settlements, vendor, rider and ad payments, a monthly profit & loss statement, and an FBM vs FBD profit calculator using category commissions. It supports several stores and multiple users with roles.

- **Front end:** plain HTML, CSS and JavaScript (no build step). It can be installed on a phone as an app.
- **Back end:** Supabase (Postgres, auth and one edge function), on the free plan.
- **Hosting:** any static host. GitHub Pages is free.

## Screens
| Screen | What it does |
|---|---|
| Dashboard | Net cash profit, money received from Daraz, vendor / ad / rider spend, delivered vs returned vs re-dispatched counts, money owed to vendors, monthly cash-flow chart, top products, and a list of things that need attention |
| Orders | Every purchase line with its status (Ordered, Shipped, Delivered, Returned, Damaged, Cancelled), a re-dispatched flag and vendor-paid status. Includes search and filters, bulk status changes and CSV export. A new order fills in the cost from the vendor's current price |
| Products | Category, commission, vendor cost, sale price, profit per unit for FBM and for FBD, units delivered and returned, estimated profit |
| Vendors | Totals per vendor, unpaid lines, price list with history, "mark all paid" |
| Finance | Daraz settlements, vendor payments, rider payments and ad spend, each with add, edit and export |
| Profit & Loss | Monthly cash ledger and profit by product |
| Calculator | FBM and FBD side by side: commission, payment fee, tax on fees, withholding tax, shipping or pick & pack, packaging, rider and ads, plus the break-even price and the price needed for a 20% margin |
| Settings | Store details and fees, category commissions, users and access (admin), stores (admin) |

## Roles
The database enforces these roles through row-level security, not only the app.

| Role | Can do |
|---|---|
| admin | Everything in every store. Manages users and stores |
| manager | Full access to the stores they are assigned, including finance and deleting |
| staff | Add and edit orders, products, vendors and prices in their stores. Cannot delete. Sees finance only if the admin ticks "finance" |
| viewer | Read only. Sees finance only if ticked |

The admin creates logins under **Settings → Users → Add user** (email and password, no email confirmation needed). People who sign up on the login screen stay pending until the admin activates them.

## Files
- `index.html`, `style.css`, `app.js` (data, formulas, layout), `views.js` (screens), `config.js` (Supabase URL and publishable key)
- `vendor/`: bundled supabase-js 2.120.1 and Chart.js 4.6.3
- `sw.js`, `manifest.webmanifest`, `icon*`: lets the app be installed on a phone
- `supabase/functions/admin-users`: admin-only user creation, password reset and deletion

## Fee assumptions
Commission rates and Daraz fees are starting estimates taken from public 2026 sources: a 2.25% payment fee, 15% sales tax on fees (Sindh), 2% / 1% income tax withheld (COD / online), Rs 60 FBD pick & pack, and an estimated Rs 130 FBM shipping fee. Check them against your Seller Center and edit them under **Settings**. Every calculation updates immediately.
