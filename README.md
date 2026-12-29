# Scan2Serve

QR menus, kitchen tickets, table service and optional Razorpay Checkout.

## Restaurant setup

1. [Create a restaurant](https://scan-2-serve.vercel.app/owner.html?action=register). The owner uses a restaurant ID and password. Replace the starter menu and check pricing, GST, photos and dietary information before service.
2. Open **Staff & payments**. Give each kitchen worker an individual staff ID and password. Share the restaurant ID and [kitchen login](https://scan-2-serve.vercel.app/admin.html). Staff can update stock, service calls and order stages. Owners can reset credentials or revoke access. Both actions expire that user’s kitchen sessions. Owner and kitchen sessions use separate cookies.
3. Open **Table codes** on the production domain and print the QR codes. A code links to a restaurant and table. It does not prove physical presence.
4. Orders placed for counter payment appear immediately. Guests should keep receipt links private. Server-sent events update the kitchen and receipts, with periodic revalidation across instances and polling if the connection drops.

Public samples royalspice and loiseaunoir use shared demo access. They cannot connect merchant accounts or add staff. Never enter private data in the demo.

## Razorpay

Use a separate account for each restaurant. Set automatic payment capture in Razorpay. In the owner console, open **Staff & payments → Connect or update Razorpay**. Copy the webhook URL into the corresponding Razorpay dashboard mode and enable payment.captured and order.paid. Set a long random webhook secret. Enter the same secret, key ID and key secret in the owner form. Keys are checked against the Orders API. The webhook must be configured separately.

Use test credentials first and verify a full order and webhook delivery. Test tickets are marked as test payments. For real payments, enable an activated live account and live webhook, disable test checkout and connect the live keys. Avoid changing credentials with payments outstanding. The server creates INR orders in paise and checks callback signatures and captured payment details or signed webhook events. Unconfirmed payments never appear as kitchen tickets. Reconcile any provider disputes, refunds or missing callbacks in Razorpay. The app assumes 5% GST and adds no service fee. Confirm local tax settings before use.

## Run and test

Use Node 24, npm ci, npm test and npm start. Open http://localhost:3000. Tests use temporary SQLite files and mock provider responses. Local databases in data/ are unencrypted. Use test credentials locally. On first access the local adapter imports prior hashed restaurant records, orders and calls from the old JSON files. Back up your files first. Temporary records from older Vercel instances cannot be recovered automatically.

## Hosting

Vercel requires a private Blob store connected via BLOB_READ_WRITE_TOKEN and a sensitive SCAN_DATABASE_KEY containing 32 random bytes encoded as 64 hex characters. Use different keys for preview and production. Keep a secure recovery copy when provisioning keys. Never replace an active key without first migrating the encrypted snapshots. Without the key, existing data cannot be decrypted.

Each restaurant has a SQLite database. Serverless workers open an isolated temporary copy and commit compressed, authenticated encrypted snapshots to private storage before acknowledging a write. Reads bypass CDN caching. Conditional writes check the previous ETag and retry a conflicting transaction. Sessions are stored as token hashes and expire after 12 hours. No shared-storage fallback to temporary files is enabled.

This design is for small deployments. Each commit replaces a restaurant snapshot. Monitor storage operations, transfer, snapshot size and contention. Set up independent backups and migrate to a managed transactional database before heavy traffic. Restrict public access to trusted table locations, add rate limits and review account recovery, retention and operational monitoring before broader rollout.

## Google sign-in

Create a Google Identity Services web client for Scan2Serve in [Google Auth Platform](https://console.cloud.google.com/auth/clients). Authorize the JavaScript origin `https://scan-2-serve.vercel.app` and each additional host where sign-in should work. For local testing use `http://localhost:3000`. Configure the OAuth audience and test users as appropriate. Set the public web client ID in `GOOGLE_CLIENT_ID` and redeploy. No Google client secret is required. The Google button stays hidden until the client ID is configured.

Enter the restaurant ID before selecting Continue with Google on either staff screen. Existing users confirm their current password once to connect their Google identity. Kitchen workers also provide their staff ID when linking. Staff revocation and password resets disconnect that identity. New owners may register using Google and leave the password blank for Google-only sign-in. Demo credentials cannot be linked. Guest ordering remains account-free.
