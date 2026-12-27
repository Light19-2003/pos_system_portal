# Tillora POS portal

Use Node 24 and npm. Run npm ci and npm run dev. The Vite server binds to loopback and serves the UI and /portal-api together. Sign in at /admin and choose Register business.

## Credentials

For production use server process environment variables only. Never set VITE_ variables for passwords or keys.

- PORTAL_ADMIN_KEY must match the deployed POS service. Local dev and preview also look for this single value in ../pos_app/backend/.env when the process variable is unset. Restart after changing it.
- PORTAL_ACCESS_PASSWORD must be an independent, high-entropy dashboard password. Open /admin. PORTAL_ACCESS_USERNAME defaults to admin. Local dev and preview read these two settings from ~/.tillora/admin.env unless overridden by process variables. Restart after changing them. Do not enter the backend key in the browser.

Sign-in issues an eight-hour session token kept in memory. Sign out revokes it. Reloading requires signing in again. Business registration and POS owner setup require an administrator session. Production requires HTTPS. Business management still requires dashboard access. Save the company code before leaving registration. To resume onboarding, search by code in the dashboard and open the active business with zero users.

## Deployment

Run npm run build and npm start with both credentials injected by your host's secret manager. The Node server listens on 127.0.0.1 and PORT (default 4173). Use an HTTPS reverse proxy, restrict administrator access, rate-limit requests and exclude authorization headers and request bodies from logs. The built files alone cannot proxy API requests. Production never reads the neighboring backend file or generates a password. Missing credentials disable privileged requests.

## Verification

npm test checks access restrictions and request construction through the frontend services and proxy. Outbound writes stop before the network. For real country, currency, invalid registration and business read checks, set LIVE_CHECK=1 and run npm test. These checks do not create or update records.




## Vercel

Import the repository root as a Vite project. Keep the api directory and vercel.json in the repository. The function serves /portal-api and the admin page is at /admin. Public countries and currencies work without credentials.

Set PORTAL_ADMIN_KEY, PORTAL_ACCESS_USERNAME and PORTAL_ACCESS_PASSWORD as server-side environment variables in the Vercel project for Production, then redeploy. Use a separate strong dashboard password. Never commit admin.env or your backend .env file. Local files are unavailable to the hosted function.

Dashboard sessions are currently process-local. A cold start, a different instance or a redeployment may require signing in again or finishing owner setup via the dashboard. For reliable multi-instance use, move this state to a shared store with atomic redemption or run the included Node server as one persistent instance.

## Workspace routes

- / opens administrator sign-in. Register businesses and create POS owners inside the dashboard.
- /admin accepts the existing dashboard username or a platform web administrator's email. A username uses the server session and existing business management API. An email uses the deployed web authentication service. Web account administration and platform-wide order and user counts require web administrator access.
- /owner accepts a business web account. A POS owner record and a web account are separate. Use a company code to register a web account or have a web administrator create one under business details.

Web routes use the /api/web endpoints from POS_Web_Portal.postman_collection.json. The proxy forwards the web bearer token only. Owner operations rely on the business associated with that token and never accept a selected business ID from the UI. The backend enforces authorization. Web sessions stay in memory until refresh or sign-out.

The current web contract only exposes a single business access flag. Suspending access sets is_active to false. There are no separate plan, renewal or suspension fields. Business profile changes and web user administration belong to the platform administrator. Inventory changes use product updates. Removing a product archives it.

If web login returns HTTP 404, confirm that the deployed POS service has the web router mounted at /pos_system/api/web. The mobile endpoints are separate and are not used as fallbacks.
