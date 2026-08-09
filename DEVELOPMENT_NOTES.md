## Assessment started

## Tools Used

- **Claude (Cline)** — primary coding agent; wrote most of the application code, tests, and documentation
- **Visual Studio Code** — editor
- **Git/GitHub CLI** — version control and branch management
- **Firebase CLI (firebase-tools)** — emulator orchestration, security rules testing
- **Node.js/npm** — dependency management, running scripts
- **tsx** — running TypeScript seed script and tests
- **c8** — test coverage reporting
- **curl** — verifying emulator health

## What Each Tool Was Primarily Used For

- **Cline/Claude** — generating the entire application: Next.js components, TypeScript types, Firestore data service, seed data, security rules, tests, and README
- **Firebase CLI** — starting the Auth + Firestore emulators, loading security rules
- **Node test runner + tsx** — running the unit and rules test suites
- **c8** — measuring coverage on the test runs
- **Git** — commits throughout development

## Important Assumptions

- **Starter repository unavailable**: The URL `https://github.com/sudip-r/waiter-assist` returned 404 when fetched. The working directory already contained the exact create-next-app starter template described in the task, so I used that as the base and documented this.
- **Emulator-only, no cloud**: The app must run purely on the Firebase Emulator Suite, so no real Firebase project config or credentials are included.
- **Whole-dollar pricing**: Menu items use whole-dollar prices. The display uses `toFixed(2)` for consistent currency formatting. Cash input accepts decimals though.
- **Single waiter role**: No role-based access control is implemented (out of scope per the requirements).
- **Table selection stores a snapshot**: When an order is created, the table label is copied onto the order so the daily report identifies the table even if later management changes.
- **Prices are snapshots**: Order items store a price snapshot at order time, preserving historical prices.

## Requirements I Did Not Complete

- **Production deployment**: Explicitly out of scope (the app is local-emulator only).
- **Additional categories/menu**: The seed data includes exactly the required categories and ~17 items; no management screens.
- **Cancelled order support**: Marked as optional and not implemented.
- **Card/other payment methods**: Only Cash is implemented (as required).

## Known Issues

- **Emulator `get()` consistency in rules tests**: The Firestore emulator uses eventual consistency for cross-document `get()` calls inside security rules during rapid sequential writes. The "table cannot have multiple active orders" rule is enforced correctly in the app via a transaction (which provides read-your-writes guarantees), and the test verifies this path rather than relying on the emulator's rule `get()`.
- **The starter repo was not accessible**: I could not clone from the documented GitHub URL (404). The working directory already had the starter content, so I used that.
- **No image uploads / kitchen display**: Out of scope per requirements.

## Approximate Time Spent

Approximately **2.5–3 hours** (installation, configuration, implementation, testing, documentation).

## Main UI and Interaction Decisions

- **Touch-first table grid**: Large tap targets (min-height 28) with clear color coding (green=available, amber=active, blue=served) for fast scanning.
- **Single-page ordering flow**: Selecting a table opens the order screen directly; no multi-step wizards. Category tabs are horizontal-scrollable for narrow phones.
- **Live order summary**: The right column always shows the current order with quantity steppers (+/−) and remove controls, so the waiter never loses sight of the running total.
- **Inline suggestions**: Drink suggestions appear in a contextual banner only when there's food but no drink; dessert suggestions appear only after the order is Served. Both use tasteful accent colors (emerald for drinks, sky for desserts).
- **Bottom-sheet checkout on mobile**: The checkout modal slides up from the bottom on phones (centered on desktop) for a natural thumb-reach interaction.
- **Confirmation before payment**: Users must review the cash amount and confirm before the order is finalized.
- **Empty and loading states**: Clear placeholders for no items, loading data, and no transactions in the daily report.

## Main Firestore Data-Model Decisions

- **One order per table enforced via `currentOrderId`**: The `tables` document holds `currentOrderId` to enforce that a table has only one active order. This makes table-state checks cheap (a single field read) and provides an obvious UI flag.
- **Order item snapshots**: Order items store `name`, `categoryId`, `categoryName`, and `price` at order time. This preserves historical prices and item names even if the menu changes later, and means the daily report never needs to join back to the menu.
- **Timestamps**: `createdAt`, `updatedAt`, `servedAt`, and `paidAt` are all stored as millisecond epochs. This supports "today's paid orders" query with simple range filters.
- **Paid orders immutable**: Security Rules forbid updating any order with `status == "paid"`, and the app also refuses edits. Payment details (`paymentMethod`, `cashReceived`, `changeDue`) are written once at payment time.
- **Composite indexes**: Defined in `firestore.indexes.json` for the daily-report query (status + paidAt) and the active-order lookup (tableId + status).
- **Security Rules layered on top of app logic**: Rules prevent unauthenticated reads/writes, make items/categories read-only, restrict table updates to state fields, and forbid paid-order edits. The one-active-order invariant is enforced transactionally in the app (rules can't reliably evaluate cross-document state without eventual-consistency issues in the emulator).

## What I Would Implement Next

1. **Cancelled orders**: Add a `cancel` status with a reason, so waiters can void mistaken orders cleanly.
2. **Live order editing from the report**: Let a waiter jump from the daily report into a completed order's detail view (read-only).
3. **Loading skeletons / optimistic UI**: Add subtle skeleton loaders and optimistic updates for the ordering flow to feel faster on real hardware.
4. **Persistence of the emulator data**: Add `emulators:export` and a restore step so evaluation environments can pick up where a previous run left off.
5. **Role-based access control**: If a future manager view is added, a `roles` map on the user profile would let rules gate admin screens.

## One AI-Generated Approach I Rejected or Significantly Changed

**Rejected: A pure client-side route guard for authentication.**

The first AI suggestion was to write a React wrapper that redirects unauthenticated users away from an "app" route. I significantly changed this because the requirement explicitly states the app "must not rely only on hiding or redirecting the user interface." Instead:
- The root page checks `onAuthStateChanged` and only renders the app when a user is signed in.
- Firestore Security Rules independently block **all** reads/writes for unauthenticated users and limit what authenticated users can modify.
- Business rules (one active order per table, unavailable items, paid-order immutability) are enforced in the data-service layer via transactions and in the rule tests.

This layered approach means even if someone bypassed the UI, the backend (rules + transactions) would still protect the data.

## Improvement Recommendations

### 1. Add optimistic UI with skeletons
- **Problem**: The current flow waits for Firestore round-trips before reflecting changes (save button shows "Saving…").
- **Proposed improvement**: Use optimistic local state for item add/remove/quantity steps, syncing to Firestore in the background where safe.
- **Why it matters**: On real hardware with slower networks, this makes the app feel dramatically faster — the core waiter need.
- **Priority**: High
- **When**: Now — it directly serves the primary "speed" goal.

### 2. Persist emulator data between sessions
- **Problem**: Restarting the emulators wipes all data, so the waiter must re-run the seed and lose any demo orders.
- **Proposed improvement**: Use `firebase emulators:export` after a session and `emulators:import` on startup, or provide a convenience npm script.
- **Why it matters**: Keeps the demo realistic across restarts and lets evaluators see the daily report with example data.
- **Priority**: Medium-high
- **When**: Now or very soon.

### 3. Add a confirmation modal for "Cancel order" / void
- **Problem**: There is no way to void an order once created (only pay it).
- **Proposed improvement**: Implement an optional `cancelled` status with a confirmation dialog.
- **Why it matters**: Waiters make mistakes; being forced to pay an incorrect order blocks the table.
- **Priority**: Medium
- **When**: Later (after core flow is solid).

### 4. Improve the daily report with refresh-on-demand
- **Problem**: The report is fetched once when opened; if a payment happens in another tab, the report is stale.
- **Proposed improvement**: Add a manual "Refresh" button (or a Firestore `onSnapshot` subscription).
- **Why it matters**: Keeps sales totals trustworthy in a real service environment.
- **Priority**: Low-medium
- **When**: Later.

### 5. Add a basic kitchen-display view (read-only floor)
- **Problem**: The app stops at the waiter; the kitchen has no view of what's been ordered.
- **Proposed improvement**: A simple read-only screen listing orders in `open` status with item counts, filtered by table.
- **Why it matters**: Completes the service loop and would be a natural extension.
- **Priority**: Low
- **When**: Later — beyond the current scope.

## Assessment completed