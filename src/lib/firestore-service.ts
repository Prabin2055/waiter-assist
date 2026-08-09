import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  orderBy,
  runTransaction,
  updateDoc,
  type Unsubscribe,
} from "firebase/firestore";
import { db } from "./firebase";
import type {
  Category,
  DailyReport,
  DailyReportLine,
  MenuItem,
  Order,
  OrderItem,
  Table,
} from "./types";
import { computeTotals, dateKey } from "./order-utils";

/* ------------------------------------------------------------------ */
/* Reads                                                               */
/* ------------------------------------------------------------------ */

export function subscribeTables(cb: (tables: Table[]) => void): Unsubscribe {
  return onSnapshot(
    query(collection(db, "tables"), orderBy("label")),
    (snap) => {
      const tables = snap.docs.map((d) => {
        const data = d.data();
        return { ...data, id: d.id } as Table;
      });
      cb(tables);
    }
  );
}

export function subscribeCategories(
  cb: (categories: Category[]) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, "categories"), orderBy("sortOrder")),
    (snap) => {
      const categories = snap.docs.map((d) => d.data() as Category);
      cb(categories);
    }
  );
}

export function subscribeMenuItems(
  cb: (items: MenuItem[]) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, "items"), orderBy("sortOrder")),
    (snap) => {
      const items = snap.docs.map((d) => d.data() as MenuItem);
      cb(items);
    }
  );
}

export function subscribeOrder(
  orderId: string,
  cb: (order: Order | null) => void
): Unsubscribe {
  return onSnapshot(doc(db, "orders", orderId), (snap) => {
    if (!snap.exists()) {
      cb(null);
      return;
    }
    const data = snap.data();
    cb({ ...data, id: snap.id } as Order);
  });
}

export async function getOrder(orderId: string): Promise<Order | null> {
  const snap = await getDoc(doc(db, "orders", orderId));
  if (!snap.exists()) return null;
  const data = snap.data();
  return { ...data, id: snap.id } as Order;
}

/* ------------------------------------------------------------------ */
/* Writes                                                              */
/* ------------------------------------------------------------------ */

/**
 * Create a new order for a table. Uses a transaction to guarantee the
 * table has no active order, and links the table to the new order.
 */
export async function createOrder(
  table: Table,
  items: OrderItem[]
): Promise<Order> {
  const now = Date.now();
  const { subtotal, total } = computeTotals(items);
  const orderId = `order-${now}-${Math.random().toString(36).slice(2, 8)}`;

  const order: Order = {
    id: orderId,
    tableId: table.id,
    tableLabel: table.label,
    status: "open",
    items,
    subtotal,
    total,
    createdAt: now,
    updatedAt: now,
    servedAt: null,
    paidAt: null,
    paymentMethod: null,
    cashReceived: null,
    changeDue: null,
  };

  await runTransaction(db, async (tx) => {
    const tableRef = doc(db, "tables", table.id);
    const tableSnap = await tx.get(tableRef);
    const current = tableSnap.data() as Table | undefined;

    if (current?.currentOrderId) {
      throw new Error("TABLE_BUSY");
    }

    tx.set(doc(db, "orders", orderId), order);
    tx.update(tableRef, {
      state: "active",
      currentOrderId: orderId,
      updatedAt: now,
    });
  });

  return order;
}

/** Save (update) an existing open/served order's items. */
export async function saveOrderItems(
  order: Order,
  items: OrderItem[]
): Promise<void> {
  if (order.status === "paid") {
    throw new Error("ORDER_PAID");
  }
  const { subtotal, total } = computeTotals(items);
  await updateDoc(doc(db, "orders", order.id), {
    items,
    subtotal,
    total,
    updatedAt: Date.now(),
  });
}

/** Mark an order as served and update the table state. */
export async function markServed(order: Order): Promise<void> {
  if (order.status === "paid") {
    throw new Error("ORDER_PAID");
  }
  const now = Date.now();
  await runTransaction(db, async (tx) => {
    // Firestore requires documents be read before written in a transaction.
    await tx.get(doc(db, "orders", order.id));
    await tx.get(doc(db, "tables", order.tableId));

    tx.update(doc(db, "orders", order.id), {
      status: "served",
      servedAt: now,
      updatedAt: now,
    });
    tx.update(doc(db, "tables", order.tableId), {
      state: "served",
      updatedAt: now,
    });
  });
}

/**
 * Complete a cash payment. Validates the cash amount, marks the order
 * paid, and releases the table. Uses a transaction for consistency.
 */
export async function payOrderCash(
  order: Order,
  cashReceived: number
): Promise<void> {
  if (order.status === "paid") {
    throw new Error("ORDER_PAID");
  }
  if (cashReceived < order.total) {
    throw new Error("INSUFFICIENT_CASH");
  }
  const now = Date.now();
  const changeDue = cashReceived - order.total;

  await runTransaction(db, async (tx) => {
    // Firestore requires documents be read before written in a transaction.
    await tx.get(doc(db, "orders", order.id));
    await tx.get(doc(db, "tables", order.tableId));

    tx.update(doc(db, "orders", order.id), {
      status: "paid",
      paidAt: now,
      paymentMethod: "Cash",
      cashReceived,
      changeDue,
      updatedAt: now,
    });
    tx.update(doc(db, "tables", order.tableId), {
      state: "available",
      currentOrderId: null,
      updatedAt: now,
    });
  });
}

/* ------------------------------------------------------------------ */
/* Daily report                                                        */
/* ------------------------------------------------------------------ */

/** Fetch today's paid orders and build the daily report. */
export async function fetchDailyReport(): Promise<DailyReport> {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);

  const q = query(
    collection(db, "orders"),
    where("status", "==", "paid"),
    where("paidAt", ">=", todayStart.getTime()),
    where("paidAt", "<=", todayEnd.getTime()),
    orderBy("paidAt", "desc")
  );

  const snap = await getDocs(q);
  const orders = snap.docs.map((d) => {
    const data = d.data();
    return { ...data, id: d.id } as Order;
  });

  const transactions: DailyReportLine[] = orders.map((o) => ({
    orderId: o.id,
    tableLabel: o.tableLabel,
    paidAt: o.paidAt ?? 0,
    total: o.total,
    itemCount: o.items.reduce((sum, it) => sum + it.quantity, 0),
  }));

  const totalSales = transactions.reduce((sum, t) => sum + t.total, 0);
  const paidOrderCount = transactions.length;
  const averageOrderValue =
    paidOrderCount > 0 ? totalSales / paidOrderCount : 0;

  return {
    dateKey: dateKey(Date.now()),
    paidOrderCount,
    totalSales,
    averageOrderValue,
    transactions,
  };
}