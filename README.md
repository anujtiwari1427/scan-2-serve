# Scan2Serve

QR menus, pickup numbers, live kitchen tickets and table service for canteens, cafés and restaurants.

[College canteen demo](https://scan-2-serve.vercel.app/menu.html?restaurant=campusbites) · [Café demo](https://scan-2-serve.vercel.app/menu.html?restaurant=coffeebreak) · [Restaurant demo](https://scan-2-serve.vercel.app/menu.html?restaurant=royalspice&table=4)

## Open your first pickup shift

1. [Create a venue](https://scan-2-serve.vercel.app/owner.html?action=register&venue=canteen) and choose College canteen or Café. Keep the venue ID for login. Use a private account for real orders. The public menus are for testing only.
2. In **Menu catalog**, edit the starter items, prices and descriptions. Remove items you do not sell. Check dietary details with the kitchen. Canteen and café menus use listed prices by default. Confirm the tax treatment in **Venue profile** before launch.
3. In **Staff & payments**, add staff accounts. In the profile, optionally set a public WhatsApp number including the country code. Otherwise guests can choose a recipient. The guest previews their receipt and opens WhatsApp to send it themselves. Messages do not create orders or confirm payment.
4. Choose **Pickup counter** on mobile or **Order codes** on desktop. Select **Open counter**, then **Display QR**. Keep this screen on a supervised device. The QR includes a shared service code and expires after three hours or ten incorrect attempts. Anyone with a copy can order during that window. Replace it if shared outside the venue. Opening a new session invalidates the previous QR.
5. Staff sign in at [Kitchen](https://scan-2-serve.vercel.app/admin.html), prepare tickets and call the pickup number. Confirm payment before handoff. Record cash under **Sales** and select **Mark collected** in the kitchen. Close the counter after service. Existing tickets remain available.

Switching service modes keeps the menu, pricing and order history, and closes existing service codes.

## Restaurant setup

1. [Create a restaurant](https://scan-2-serve.vercel.app/owner.html?action=register&venue=restaurant). The owner uses a restaurant ID and password. Replace the starter menu and check pricing, GST, photos and dietary information before service.
2. Open **Staff & payments**. Give each kitchen worker an individual staff ID and password. Share the restaurant ID and [kitchen login](https://scan-2-serve.vercel.app/admin.html). Staff can update stock, service calls and order stages. Owners can reset credentials or revoke access. Both actions expire that user’s kitchen sessions. Owner and kitchen sessions use separate cookies.
3. Open **Table codes** on the production domain and print the QR codes. A code links to a restaurant and table. It does not prove physical presence.
4. Orders placed for counter payment appear immediately. Guests should keep receipt links private. Server-sent events update the kitchen and receipts, with periodic revalidation across instances and polling if the connection drops.

Public samples royalspice and loiseaunoir use shared demo access. They cannot connect merchant accounts or add staff. Never enter private data in the demo.

## Razorpay

Use a separate account for each restaurant. Set automatic payment capture in Razorpay. In the owner console, open **Staff & payments → Connect or update Razorpay**. Copy the webhook URL into the corresponding Razorpay dashboard mode and enable payment.captured and order.paid. Set a long random webhook secret. Enter the same secret, key ID and key secret in the owner form. Keys are checked against the Orders API. The webhook must be configured separately.

Use test credentials first and verify a full order and webhook delivery. Test tickets are marked as test payments. For real payments, enable an activated live account and live webhook, disable test checkout and connect the live keys. Avoid changing credentials with payments outstanding. The server creates INR orders in paise and checks callback signatures and captured payment details or signed webhook events. Unconfirmed payments never appear as kitchen tickets. Reconcile any provider disputes, refunds or missing callbacks in Razorpay. Restaurant profiles default to 5% GST. Verify the venue setting. There is no service fee. Confirm local tax settings before use.

## Run and test

Use Node 24, npm ci, npm test and npm start. Open http://localhost:3000. Tests use temporary SQLite files and mock provider responses. Local databases in data/ are unencrypted. Use test credentials locally. On first access the local adapter imports prior hashed restaurant records, orders and calls from the old JSON files. Back up your files first. Temporary records from older Vercel instances cannot be recovered automatically.

## Hosting

Vercel requires a private Blob store connected via BLOB_READ_WRITE_TOKEN and a sensitive SCAN_DATABASE_KEY containing 32 random bytes encoded as 64 hex characters. Use different keys for preview and production. Keep a secure recovery copy when provisioning keys. Never replace an active key without first migrating the encrypted snapshots. Without the key, existing data cannot be decrypted.

Without DATABASE_URL, each restaurant has a SQLite database. Serverless workers open an isolated temporary copy and commit compressed, authenticated encrypted snapshots to private storage before acknowledging a write. Reads bypass CDN caching. Conditional writes check the previous ETag and retry a conflicting transaction. Sessions are stored as token hashes and expire after 12 hours. No shared-storage fallback to temporary files is enabled.

## Operating a shift

- In **Table codes** or the kitchen floor plan, select the table and issue a code. Give the eight digits only to seated diners. Printed QR codes stay the same. Issue a fresh code for every party and close it when they leave. A code expires after three hours or ten failed attempts. This is a shared bearer code, so a guest can still share it remotely. Existing tickets and payment links survive closure.
- In **Sales**, set the date range and refresh. Record cash only after collection. Print the numbered invoice or save as PDF in the browser. The CSV uses order dates in India. Totals include captured online payments and confirmed cash, exclude test transactions and deduct processed refunds against the original order. They are operational reports, not settlement statements. Check the selected tax rate and invoice format with each merchant before going live.
- Cancellation removes an active ticket from the kitchen. A separate owner confirmation issues a full online refund or records returned cash for cancelled or served orders. Enable refund.created, refund.processed and refund.failed in the restaurant webhook. The app records a request before contacting the provider. After a timeout or failed refund, reconcile the payment in Razorpay before taking further action. Partial and external adjustments need manual reconciliation.
- In **Staff & payments**, generate a one-use recovery code and store it offline. On the sign-in page, use **Recover owner account**. Reset signs everyone out and unlinks the owner's Google identity. Without a saved code use a previously linked Google account. Owners can reset staff credentials.

## Platform subscriptions

The Starter plan covers tables 1–5. Professional costs ₹999/month for tables 1–30 and Premium costs ₹1,999/month for 1–50. Without platform keys, billing is disabled and the preview permits 50 tables. Notify existing operators before enabling limits.

Set SCAN_RAZORPAY_KEY_ID, SCAN_RAZORPAY_KEY_SECRET and SCAN_RAZORPAY_WEBHOOK_SECRET (at least 16 random characters) in the target environment. Use a dedicated platform account with Subscriptions enabled. Configure https://scan-2-serve.vercel.app/api/webhook/platform/billing for subscription.charged, subscription.cancelled, subscription.expired and subscription.completed. Use separate preview test credentials, data and webhook destination. A signed captured charge for the stored plan, currency and amount activates the period. Hosted checkout expires after one day. Refresh Plans after authorizing. Cancel before renewal to end at the paid period boundary. Wait for cancellation and paid access to expire before switching plans.

## Managed PostgreSQL and recovery

1. Provision a managed PostgreSQL database with provider backups and independently verify point-in-time recovery. Use a separate database for preview. Ensure the application role can create the three scan tables. Keep the existing Blob token and encryption key. Freeze writes during cutover, drain the old deployment and set the pooled TLS connection string as DATABASE_URL in Vercel. Redeploy and check each restaurant, menu, staff and order totals before reopening.
2. On first successful access PostgreSQL imports the encrypted Blob snapshot under a restaurant lock. PostgreSQL stores encrypted rows and transaction versions. The application reconstructs one tenant's working set in memory, so monitor growth and latency. Once migrated, avoid switching back to the old snapshot as it will be stale. PostgreSQL errors fail closed.
3. The first write each UTC day saves an encrypted recovery copy. PostgreSQL snapshots are in scan_backups, pruned on active days after 30 days. On Blob the backups are private, write-once by application convention and require an operator retention policy. Monitor backup errors in logs. Neither copy replaces an independent provider backup.
4. For a drill, on a trusted host with the matching environment variables, run `node restore.js RESTAURANT YYYY-MM-DD unused.sqlite`. The output is sensitive plaintext with sessions, table access and recovery codes removed. Verify contents offline, protect and securely retire it. For production disaster recovery restore the provider backup into an isolated database, reconcile payments and orders since the backup, invalidate sessions and old codes, then switch connections under a write freeze.
5. Run `npm test` and `npm run test:load`. Use only a fresh disposable local database for the PostgreSQL tests, with SCAN_TEST_PG=1, DATABASE_URL pointing at 127.0.0.1 and a disposable SCAN_DATABASE_KEY. Tests use mocked provider responses and Blob transport. The load test exercises 20 concurrent local clients and checks order and invoice uniqueness.

Before commercial rollout, complete provider sandbox and supervised live merchant checks, Google sign-in with real accounts, a representative peak shift and a recovery drill. Review operator contact details, data retention, tax, privacy and terms for your business. Configure edge rate limits and monitoring. The built-in authentication throttle is local to each process.


## Google sign-in

Create a Google Identity Services web client for Scan2Serve in [Google Auth Platform](https://console.cloud.google.com/auth/clients). Authorize the JavaScript origin `https://scan-2-serve.vercel.app` and each additional host where sign-in should work. For local testing use `http://localhost:3000`. Configure the OAuth audience and test users as appropriate. Set the public web client ID in `GOOGLE_CLIENT_ID` and redeploy. No Google client secret is required. The Google button stays hidden until the client ID is configured.

Enter the restaurant ID before selecting Continue with Google on either staff screen. Existing users confirm their current password once to connect their Google identity. Kitchen workers also provide their staff ID when linking. Staff revocation and password resets disconnect that identity. New owners may register using Google and leave the password blank for Google-only sign-in. Demo credentials cannot be linked. Guest ordering remains account-free.
