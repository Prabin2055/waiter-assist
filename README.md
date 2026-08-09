# Waiter Assist

A fast, touch-friendly waiter ordering application for restaurants.

Built with **Next.js**, **TypeScript**, **Firebase Authentication**, and **Cloud Firestore**, running entirely on the **Firebase Emulator Suite** — no cloud account or private credentials required.

## Features

- Email/password login (seeded demo account, no public registration)
- Table grid with live status (Available / Active / Served)
- Category-based menu browsing and order entry
- Drink suggestions when a table orders food without a drink
- Dessert suggestions after an order is marked Served
- Cash checkout with change calculation and confirmation
- Daily sales report (paid orders only)
- Firestore Security Rules protecting all restaurant data
- Seeded, repeatable demo data

## Requirements

- Node.js 20+ and npm
- Java 11+ (required by the Firebase Emulator Suite)

## Quick Start

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

Copy the example environment file (optional — the app has sensible defaults):

```bash
cp .env.example .env
```

No real Firebase credentials are needed. The app always points at the local emulators.

### 3. Start the emulators

```bash
npm run emulators
```

This starts the **Auth emulator** on port `9099` and the **Firestore emulator** on port `8080`. The Emulator UI is available at `http://127.0.0.1:4000`.

> Keep this terminal running — the app and seed script need it.

### 4. Seed the database (in a second terminal)

```bash
npm run seed
```

Running it multiple times is safe — it detects and skips existing data.

### 5. Start the app (in a third terminal)

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Seeded Login

| Email             | Password    |
| ----------------- | ----------- |
| waiter@example.com | waiter123   |

## Seeded Data

- **8 tables** (initially Available)
- **4 menu categories**: Starters, Main Course, Drinks, Desserts
- **17 menu items**, including one unavailable item (Sparkling Lemonade)

## Usage

1. Sign in with the seeded waiter credentials.
2. Tap a table to open it.
3. Browse by category, tap items to add them, adjust quantities.
4. Save the order. The table becomes **Active**.
5. When food has been delivered, tap **Mark as served** — the table shows **Served** and dessert suggestions appear.
6. Tap **Checkout**, enter cash received, review the change, and confirm.
7. The order is marked **Paid**, the table returns to **Available**, and the sale appears in the **Daily report**.

## Running Tests

Start the emulators first (see Quick Start), then run:

```bash
npm test
```

This runs both the unit tests (order/suggestion business rules) and the Firestore Security Rules tests.

## Project Structure

```
src/
  app/                 Next.js app (page + layout)
  components/          UI components
  lib/                 Types, Firebase config, data service, order logic
scripts/
  seed.ts              Seeds the emulators with demo data
tests/
  order-utils.test.ts  Business rule unit tests
  firestore-rules.test.ts  Firestore Security Rules tests
firebase.json          Emulator configuration
firestore.rules        Security rules
firestore.indexes.json Composite indexes
.env.example           Example environment file
```

## Data Model

Key Firestore collections:

- **tables** — label, state (`available`/`active`/`served`), `currentOrderId`
- **categories** — id, name, sort order
- **items** — name, category, price, availability, sort order
- **orders** — table link, status (`open`/`served`/`paid`), item snapshots, totals, timestamps, payment details

Order items store **price snapshots** so historical prices are preserved even if menu prices change. The table's `currentOrderId` enforces that a table has only one active unpaid order.

## Environment Variables

All settings have defaults pointing at the local emulators. See `.env.example` for the list and defaults.

## Security

- Firestore Security Rules prevent **unauthenticated** users from reading or writing any data.
- Menu items and categories are **read-only**.
- Tables can only be updated for state/linkage, not renamed or deleted.
- Paid orders are **immutable** — they cannot be edited.
- The app additionally guards UI actions (no editing paid orders, no adding unavailable items).