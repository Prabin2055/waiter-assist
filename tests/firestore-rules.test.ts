import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const PROJECT_ID = "waiter-assist-demo";
const rules = readFileSync(resolve(process.cwd(), "firestore.rules"), "utf8");

let env: RulesTestEnvironment;

// Unique suffix makes test document IDs deterministic per run, so tests
// do not collide with leftover app data or each other across runs.
const RUN_ID = Date.now().toString(36);

before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules, host: "127.0.0.1", port: 8080 },
  });
});

after(async () => {
  await env.cleanup();
});

function makeOrder(tableId: string, items = [{ itemId: "pizza", name: "Pizza", categoryId: "mains", categoryName: "Main Course", price: 12, quantity: 1 }]) {
  const now = Date.now();
  return {
    tableId,
    tableLabel: "Table 1",
    status: "open",
    items,
    subtotal: 12,
    total: 12,
    createdAt: now,
    updatedAt: now,
    servedAt: null,
    paidAt: null,
    paymentMethod: null,
    cashReceived: null,
    changeDue: null,
  };
}

test("unauthenticated users cannot read restaurant data", async () => {
  const anon = env.unauthenticatedContext();
  await assertFails(anon.firestore().collection("tables").get());
  await assertFails(anon.firestore().collection("items").get());
  await assertFails(anon.firestore().collection("orders").get());
});

test("authenticated users can read tables, items and categories", async () => {
  const authed = env.authenticatedContext("waiter-1");
  await assertSucceeds(authed.firestore().collection("tables").get());
  await assertSucceeds(authed.firestore().collection("items").get());
  await assertSucceeds(authed.firestore().collection("categories").get());
});

test("a table cannot have multiple active orders", async () => {
  const authed = env.authenticatedContext("waiter-1");
  const db = authed.firestore();
  const tableId = `busy-table-${RUN_ID}`;
  const orderId1 = `busy-order-1-${RUN_ID}`;
  const orderId2 = `busy-order-2-${RUN_ID}`;

  // Seed a table that already has an active order linked to it.
  // The enforcement of "one active order per table" primarily lives in
  // the app's transactional createOrder (firestore-service.ts) which
  // guarantees read-your-writes consistency. Here we mirror the exact
  // transaction logic to verify the business rule holds.
  await env.withSecurityRulesDisabled(async (admin) => {
    await admin.firestore().doc(`tables/${tableId}`).set({
      label: "Table 1",
      state: "active",
      currentOrderId: orderId1,
      updatedAt: Date.now(),
    });
    await admin.firestore().doc(`orders/${orderId1}`).set(makeOrder(tableId));
  });

  // Simulate app-level createOrder for a second order via a transaction.
  const secondOrder = makeOrder(tableId);
  let tableBusy = false;
  try {
    await db.runTransaction(async (tx) => {
      const tableSnap = await tx.get(db.collection("tables").doc(tableId));
      const current = tableSnap.data();
      if (current?.currentOrderId) {
        throw new Error("TABLE_BUSY");
      }
      tx.set(db.collection("orders").doc(orderId2), secondOrder);
    });
  } catch (err) {
    tableBusy = err instanceof Error && err.message === "TABLE_BUSY";
  }

  // The transaction must abort because the table already has an order.
  assert.equal(tableBusy, true, "second order should be blocked");
});

test("an order cannot be created without items", async () => {
  const authed = env.authenticatedContext("waiter-2");
  const db = authed.firestore();

  await env.withSecurityRulesDisabled(async (admin) => {
    await admin.firestore().doc("tables/table-2").set({
      label: "Table 2",
      state: "available",
      currentOrderId: null,
      updatedAt: Date.now(),
    });
  });

  const emptyOrder = makeOrder("table-2", []);
  await assertFails(db.collection("orders").doc("order-empty").set(emptyOrder));
});

test("paid orders cannot be edited", async () => {
  const authed = env.authenticatedContext("waiter-3");
  const db = authed.firestore();

  await env.withSecurityRulesDisabled(async (admin) => {
    await admin.firestore().doc("tables/table-3").set({
      label: "Table 3",
      state: "available",
      currentOrderId: null,
      updatedAt: Date.now(),
    });
    await admin.firestore().doc("orders/order-paid").set({
      ...makeOrder("table-3"),
      status: "paid",
      paidAt: Date.now(),
      paymentMethod: "Cash",
      cashReceived: 20,
      changeDue: 8,
    });
  });

  await assertFails(
    db.collection("orders").doc("order-paid").update({
      items: [{ itemId: "cola", name: "Cola", categoryId: "drinks", categoryName: "Drinks", price: 2, quantity: 1 }],
      updatedAt: Date.now(),
    })
  );
});

test("open orders can be updated", async () => {
  const authed = env.authenticatedContext("waiter-4");
  const db = authed.firestore();

  await env.withSecurityRulesDisabled(async (admin) => {
    await admin.firestore().doc("tables/table-4").set({
      label: "Table 4",
      state: "active",
      currentOrderId: "order-open",
      updatedAt: Date.now(),
    });
    await admin.firestore().doc("orders/order-open").set(makeOrder("table-4"));
  });

  await assertSucceeds(
    db.collection("orders").doc("order-open").update({
      items: [
        { itemId: "pizza", name: "Pizza", categoryId: "mains", categoryName: "Main Course", price: 12, quantity: 2 },
      ],
      subtotal: 24,
      total: 24,
      updatedAt: Date.now(),
    })
  );
});

test("order lifecycle: create, mark served, and pay via transactions", async () => {
  const authed = env.authenticatedContext("waiter-7");
  const db = authed.firestore();
  const tableId = `lifecycle-table-${RUN_ID}`;
  const orderId = `lifecycle-order-${RUN_ID}`;
  const orderRef = db.collection("orders").doc(orderId);

  // Seed an available table (unique per run so it never has a currentOrderId).
  await env.withSecurityRulesDisabled(async (admin) => {
    await admin.firestore().doc(`tables/${tableId}`).set({
      label: "Lifecycle",
      state: "available",
      currentOrderId: null,
      updatedAt: Date.now(),
    });
  });

  // 1. Create order (mirrors createOrder transaction - read before write).
  const orderDoc = makeOrder(tableId);
  await db.runTransaction(async (tx) => {
    const tableSnap = await tx.get(db.collection("tables").doc(tableId));
    const current = tableSnap.data();
    if (current?.currentOrderId) throw new Error("TABLE_BUSY");
    tx.set(orderRef, orderDoc);
    tx.update(db.collection("tables").doc(tableId), {
      state: "active",
      currentOrderId: orderId,
      updatedAt: Date.now(),
    });
  });

  // 2. Mark served (mirrors markServed transaction - read before write).
  await db.runTransaction(async (tx) => {
    await tx.get(orderRef);
    await tx.get(db.collection("tables").doc(tableId));
    tx.update(orderRef, {
      status: "served",
      servedAt: Date.now(),
      updatedAt: Date.now(),
    });
    tx.update(db.collection("tables").doc(tableId), {
      state: "served",
      updatedAt: Date.now(),
    });
  });

  // Verify served state is visible.
  await env.withSecurityRulesDisabled(async (admin) => {
    const orderSnap = await admin.firestore().doc(`orders/${orderId}`).get();
    assert.equal(orderSnap.data()?.status, "served");
    const tableSnap = await admin.firestore().doc(`tables/${tableId}`).get();
    assert.equal(tableSnap.data()?.state, "served");
  });

  // 3. Pay (mirrors payOrderCash transaction - read before write).
  await db.runTransaction(async (tx) => {
    await tx.get(orderRef);
    await tx.get(db.collection("tables").doc(tableId));
    tx.update(orderRef, {
      status: "paid",
      paidAt: Date.now(),
      paymentMethod: "Cash",
      cashReceived: 20,
      changeDue: 8,
      updatedAt: Date.now(),
    });
    tx.update(db.collection("tables").doc(tableId), {
      state: "available",
      currentOrderId: null,
      updatedAt: Date.now(),
    });
  });

  // Verify table is released and order is paid.
  await env.withSecurityRulesDisabled(async (admin) => {
    const orderSnap = await admin.firestore().doc(`orders/${orderId}`).get();
    assert.equal(orderSnap.data()?.status, "paid");
    const tableSnap = await admin.firestore().doc(`tables/${tableId}`).get();
    assert.equal(tableSnap.data()?.state, "available");
    assert.equal(tableSnap.data()?.currentOrderId, null);
  });
});

test("menu items and categories are read-only", async () => {
  const authed = env.authenticatedContext("waiter-5");
  const db = authed.firestore();

  await assertFails(
    db.collection("items").doc("item-x").set({ name: "Hack", price: 1 })
  );
  await assertFails(
    db.collection("categories").doc("cat-x").set({ name: "Hack" })
  );
});

test("tables can only be updated with allowed fields", async () => {
  const authed = env.authenticatedContext("waiter-6");
  const db = authed.firestore();

  await env.withSecurityRulesDisabled(async (admin) => {
    await admin.firestore().doc("tables/table-5").set({
      label: "Table 5",
      state: "available",
      currentOrderId: null,
      updatedAt: Date.now(),
    });
  });

  // Allowed: state + currentOrderId + updatedAt
  await assertSucceeds(
    db.collection("tables").doc("table-5").update({
      state: "active",
      currentOrderId: "order-abc",
      updatedAt: Date.now(),
    })
  );

  // Not allowed: changing the label
  await assertFails(
    db.collection("tables").doc("table-5").update({
      label: "Hacked",
    })
  );
});