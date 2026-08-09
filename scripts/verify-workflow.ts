/**
 * End-to-end verification of the core workflow against the running emulators.
 * Uses the REAL app service layer (src/lib/firestore-service.ts):
 * createOrder -> saveOrderItems -> markServed -> payOrderCash -> fetchDailyReport
 *
 * Usage (emulators + seed must be running): npx tsx scripts/verify-workflow.ts
 */
import { auth, db } from "../src/lib/firebase";
import { signInWithEmailAndPassword } from "firebase/auth";
import { collection, getDocs, query, where, doc, getDoc } from "firebase/firestore";
import { SEED_WAITER, SEED_MENU_ITEMS } from "../src/lib/seed-data";
import {
  createOrder,
  saveOrderItems,
  markServed,
  payOrderCash,
  fetchDailyReport,
} from "../src/lib/firestore-service";
import { addItemToOrder, computeTotals } from "../src/lib/order-utils";
import type { Table } from "../src/lib/types";

async function main() {
  console.log("1. Signing in as", SEED_WAITER.email);
  await signInWithEmailAndPassword(auth, SEED_WAITER.email, SEED_WAITER.password);
  console.log("   OK");

  const tablesSnap = await getDocs(query(collection(db, "tables"), where("currentOrderId", "==", null)));
  const tables = tablesSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Table));
  console.log(`2. Found ${tables.length} available tables`);
  const table = tables[0];
  if (!table) throw new Error("No available table");
  console.log(`   Using ${table.label} id=${table.id}`);

  const pizza = SEED_MENU_ITEMS.find((i) => i.id === "item-pizza-margherita")!;
  const burger = SEED_MENU_ITEMS.find((i) => i.id === "item-burger")!;
  let items = addItemToOrder([], pizza);
  items = addItemToOrder(items, burger, 2);

  console.log("3. createOrder()");
  const order = await createOrder(table, items);
  console.log(`   Created id=${order.id} total=${order.total}`);
  if (!order.id) throw new Error("Order id missing!");

  const tableRef = doc(db, "tables", table.id);
  const afterCreate = (await getDoc(tableRef)).data();
  if (afterCreate?.currentOrderId !== order.id) throw new Error("Table not linked!");

  console.log("4. saveOrderItems() - add drink");
  const cola = SEED_MENU_ITEMS.find((i) => i.id === "item-cola")!;
  items = addItemToOrder(items, cola);
  await saveOrderItems(order, items);
  console.log("   OK");

  console.log("5. markServed()");
  await markServed(order);
  console.log("   OK");

  console.log("6. payOrderCash()");
  const { total } = computeTotals(items);
  await payOrderCash(order, total + 5);
  console.log("   OK");

  const afterPay = (await getDoc(tableRef)).data();
  if (afterPay?.state !== "available" || afterPay?.currentOrderId !== null) {
    throw new Error("Table not released!");
  }
  console.log("   Table released");

  console.log("7. fetchDailyReport()");
  const report = await fetchDailyReport();
  const found = report.transactions.find((t) => t.orderId === order.id);
  if (!found) throw new Error("Paid order missing from report!");
  console.log(`   ${report.paidOrderCount} paid orders, total ${report.totalSales}`);

  console.log("E2E workflow verified against emulator.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});