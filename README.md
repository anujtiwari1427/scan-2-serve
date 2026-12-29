# Scan2Serve

Scan2Serve connects a table QR menu to an Express kitchen board. Guests can order without accounts, request service, and follow a ticket from receipt through service.

## Run locally

Use Node.js 22 or newer. Run `npm ci`, then `npm start`. Open [the home page](http://localhost:3000/). Run `npm test` for API tests using a temporary directory.

- [Restaurant setup](http://localhost:3000/owner.html?action=register) creates a restaurant ID and password. Use these credentials for both the owner console and kitchen. Creating a restaurant starts it with the sample catalog. Review dishes, dietary labels, prices, allergens and photos before use.
- [Owner console](http://localhost:3000/owner.html) manages branding, contact details, the menu and printable QR codes for tables 1–50. Open it on the address guests will use before printing. A localhost QR code only works on the host device.
- [Sample guest menu](http://localhost:3000/menu.html?restaurant=royalspice&table=4) opens table 4. [Kitchen](http://localhost:3000/admin.html?restaurant=royalspice) offers a demo login. The built-in restaurant IDs royalspice and loiseaunoir have public demo access. Never use them for private orders.
- The kitchen polls every 3.5 seconds. The guest receipt polls every 4 seconds until served. Keep the receipt link private. Anyone with the full link can view that order.

## Operating limits

Use a single Node process with a persistent, writable volume. The default data directory is `data/`. Set `SCAN_DATA_DIR` to override it. Back up existing data before upgrading. On startup, existing restaurant passwords are migrated to salted hashes. Sessions expire after 12 hours or on process restart. Old predictable receipt links are no longer supported.

The Vercel configuration uses temporary storage. Separate instances do not share orders or sessions. Use a shared database and session store before operating across instances. For public use, add staff roles, rate limits, table authorization, HTTPS, backups and retention controls. The demo accounts and public order endpoints are intended for evaluation.

Checkout uses pay at counter. The displayed 5% GST is an application default. Verify tax settings before accepting real orders. There is no automatic service charge, payment collection, subscription billing, reservation database or SMS confirmation. A restaurant can publish a telephone number for reservations. Plan prices and the sales calculator are illustrative.

## Frontend

The public pages use local CSS and JavaScript. Dish photos can use external URLs and have a text fallback. QRCode.js is bundled under its MIT license in `frontend/js/qr.js`. Staff utility styles are compiled from Tailwind CSS 3. Additional kitchen styles are in `frontend/css/admin.css`.
