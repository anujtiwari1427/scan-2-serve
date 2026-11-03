# Scan2Serve 3.0 🍽️📱⚡

> **Next-Generation Contactless QR Dining & Real-Time Kitchen Display System (KDS)**

Scan2Serve is an enterprise-grade hospitality operating platform designed for fine dining establishments, casual eateries, and multi-outlet restaurant chains. It turns physical dining tables into instant, contactless ordering portals while synchronizing live tickets to an intuitive Kitchen Display System with zero app downloads or clunky hardware.

---

## 🌟 Key Subsystems & Architecture

```mermaid
flowchart LR
    A["📱 Table QR Standee<br/>(Table 1-20)"] -->|"Customer Scans"| B["🍽️ Digital QR Menu<br/>(menu.html)"]
    B -->|"Places Order"| C["⚡ Express API<br/>(/api/orders)"]
    C -->|"Live Sync"| D["👨‍🍳 Kitchen KDS Board<br/>(admin.html)"]
    C -->|"Live Poll"| E["📍 Customer Order Tracker<br/>(order-status.html)"]
    F["🏢 Restaurant Owner<br/>(owner.html)"] -->|"Customizes Menu & Branding"| C
```

### 1. 🚀 Silicon Valley SaaS Portal (`index.html`)
- **Interactive Dual-Device Mockup**: Shows real-time synchronization between the diner's phone and the kitchen pass.
- **Interactive ROI Calculator**: Real-time sliders for tables, daily covers, and average bill size to calculate monthly revenue gains.
- **Live Table QR Demo Launcher**: 1-click test of table ordering without needing a physical phone.
- **Transparent Tier Pricing**: Starter (Free), Growth Pro (₹1,499/mo), and Multi-Outlet Enterprise.

### 2. 🍽️ Digital Customer QR Menu (`menu.html`)
- **Zero App Download**: Instant progressive web menu loading in under 2 seconds.
- **Dietary Filter Engine**: Quick toggles for Veg Only 🟢, Non-Veg 🔴, Bestsellers ⭐, Chef's Picks 👑, and Spicy 🌶️.
- **Detailed Dish Modals**: Full descriptions, high-res photography, allergen warnings, and preparation times.
- **Smart Stepper Controls**: Buttons morph smoothly into `− 1 +` steppers when added to cart.
- **Table Call Service**: One-click requests for Water 💧, Napkins 🧻, Waiter 🙋, or Bill 🧾.
- **Flexible Checkout**: Cash at Counter, Instant UPI QR, or Razorpay Online Cards.

### 3. 📍 Live Order Status Tracker (`order-status.html`)
- **4-Stage Progress Timeline**:
  1. `📋 Confirmed`: Order received by kitchen line
  2. `👨‍🍳 In Kitchen`: Chefs actively cooking dishes
  3. `✨ Plated & Hot`: Ready for table delivery
  4. `🍽️ Delivered`: Served to table
- **Dynamic Estimated Time (ETA)**: Live polling from server every 3s with status updates.
- **Itemized Digital Invoice**: Complete bill breakdown with printable receipt option.

### 4. 👨‍🍳 Kitchen Display System (KDS) & POS (`admin.html`)
- **Kanban Order Board**: Columns for *Pending*, *In Kitchen*, *Ready to Serve*, and *Served*.
- **Synthesized Audio Chime**: Native Web Audio API synth sounds a dual-tone chime on new order arrival.
- **Elapsed Ticket Timers**: Visual escalation (green -> yellow -> red) for tickets exceeding target times.
- **Dish Checklist**: Cooks can tap items to strike them through as they are plated.
- **20-Table Seating Floor Plan**: Visual occupancy grid showing Available, Cooking, and Ready tables.
- **Table QR Code Studio**: Generate and print luxury table tent standees formatted with `@media print`.

### 5. 👑 Multi-Tenant Owner Console (`owner.html`)
- **Brand Customization**: Change restaurant name, description, logo, and hex theme colors with live preview.
- **Menu Catalog Manager**: Add, edit, or delete dishes and adjust live pricing.
- **Multi-Table QR Generator**: Preview and download up to 50 table QR codes.

### 6. 🍷 Michelin-Grade Restaurant Storefront (`restaurant.html`)
- Elegant showcase for "The Royal Spice" with heritage story, signature dishes preview, opening hours, and table reservation booking modal.

---

## ⚡ Quick Demo Credentials

For testing and grading all dashboards instantly:

| Portal | URL | Demo Credentials / Action |
| :--- | :--- | :--- |
| **Kitchen Staff KDS** | `/admin.html` | ID: `admin` &bull; Pass: `admin123` *(or click "⚡ 1-Click Demo Login")* |
| **Restaurant Owner** | `/owner.html` | Slug: `royalspice` &bull; Pass: `owner123` *(or click "⚡ 1-Click Demo Login")* |
| **Customer Menu** | `/menu.html?table=4` | No login needed (select any table 1–20) |
| **Order Tracker** | `/order-status.html?order=ord_1793724313457_101` | Live demo order pre-seeded |

---

## 🛠️ Tech Stack & Design System

- **Frontend**: HTML5, Vanilla JavaScript (ES6+), Tailwind CSS, Custom Design System (`css/main.css`, `css/menu.css`, `css/admin.css`)
- **Typography**: Google Fonts (`Plus Jakarta Sans`, `Inter`, `JetBrains Mono`)
- **Audio**: Web Audio API Synthesizer (Zero external audio file dependencies)
- **QR Codes**: `qrcodejs` client-side high-resolution rendering
- **Backend**: Node.js, Express 5, CORS, Dotenv, Razorpay SDK
- **Data Persistence**: JSON-based multi-tenant file storage with auto-seeding

---

## 🚀 Setup & Local Installation

### Prerequisites
- Node.js (v18 or higher)
- npm

### 1. Clone & Install
```bash
git clone https://github.com/anujtiwari1427/scan-2-serve.git
cd scan-2-serve
npm install
```

### 2. Run Server
```bash
npm start
```
The server will start at **`http://localhost:3000`**.

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).
