/**
 * Seeds the Firebase emulators with repeatable demo data.
 * Safe to run multiple times - uses deterministic IDs and merge writes.
 *
 * Requires the emulators to be running:
 *   npm run emulators
 *
 * Then run:
 *   npm run seed
 */
import { initializeApp, applicationDefault } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { SEED_CATEGORIES, SEED_MENU_ITEMS, SEED_TABLES, SEED_WAITER } from "../src/lib/seed-data";

const EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
const AUTH_EMULATOR_HOST = process.env.FIREBASE_AUTH_EMULATOR_HOST || "127.0.0.1:9099";
const PROJECT_ID = process.env.GCLOUD_PROJECT || "waiter-assist-demo";

// Point the Admin SDK at the local emulators. We intentionally do NOT use
// production credentials - this only runs against the emulator suite.
process.env.FIRESTORE_EMULATOR_HOST = EMULATOR_HOST;
process.env.FIREBASE_AUTH_EMULATOR_HOST = AUTH_EMULATOR_HOST;

async function main() {
  console.log(`Seeding project "${PROJECT_ID}" using emulators at ${EMULATOR_HOST}...`);

  const app = initializeApp(
    {
      projectId: PROJECT_ID,
      // Allow running without a service account - the emulator accepts this.
      credential: applicationDefault(),
    },
    "seed-app"
  );
  const db = getFirestore(app);
  const auth = getAuth(app);

  // --- Categories (read-only for clients) -------------------------------
  for (const cat of SEED_CATEGORIES) {
    await db.collection("categories").doc(cat.id).set(cat, { merge: true });
  }
  console.log(`Seeded ${SEED_CATEGORIES.length} categories.`);

  // --- Menu items (read-only for clients) -------------------------------
  for (const item of SEED_MENU_ITEMS) {
    await db.collection("items").doc(item.id).set(item, { merge: true });
  }
  console.log(`Seeded ${SEED_MENU_ITEMS.length} menu items.`);

  // --- Tables ------------------------------------------------------------
  for (const table of SEED_TABLES) {
    const doc = db.collection("tables").doc(table.id);
    const existing = await doc.get();
    // Do not overwrite a table that currently has an active order.
    if (existing.exists && existing.data()?.currentOrderId) {
      console.log(`Table ${table.id} has an active order - skipping reset.`);
      continue;
    }
    await doc.set(
      {
        label: table.label,
        state: "available",
        currentOrderId: null,
        updatedAt: Date.now(),
      },
      { merge: true }
    );
  }
  console.log(`Seeded ${SEED_TABLES.length} tables.`);

  // --- Waiter auth account ------------------------------------------------
  try {
    await auth.createUser({
      email: SEED_WAITER.email,
      password: SEED_WAITER.password,
      displayName: SEED_WAITER.displayName,
    });
    console.log(`Created waiter account ${SEED_WAITER.email}.`);
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === "auth/email-already-exists") {
      console.log(`Waiter account ${SEED_WAITER.email} already exists - skipping.`);
    } else {
      throw err;
    }
  }

  console.log("✅ Seed complete.");
  process.exit(0);
}

main().catch((err) => {
  console.error("❌ Seed failed:", err);
  process.exit(1);
});
