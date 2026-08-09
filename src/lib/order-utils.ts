import type { MenuItem, OrderItem, OrderStatus } from "./types";

/** Compute subtotal/total from order items (prices are snapshots). */
export function computeTotals(items: OrderItem[]): {
  subtotal: number;
  total: number;
} {
  const subtotal = items.reduce((sum, it) => sum + it.price * it.quantity, 0);
  return { subtotal, total: subtotal };
}

/** True if the order contains at least one food item (non-drink, non-dessert). */
export function hasFood(items: OrderItem[]): boolean {
  return items.some(
    (it) => it.categoryId !== "drinks" && it.categoryId !== "desserts"
  );
}

/** True if the order contains at least one drink item. */
export function hasDrink(items: OrderItem[]): boolean {
  return items.some((it) => it.categoryId === "drinks");
}

/** True if the order contains at least one dessert item. */
export function hasDessert(items: OrderItem[]): boolean {
  return items.some((it) => it.categoryId === "desserts");
}

/**
 * Drink suggestions: shown when the order has food but no drink.
 * Returns up to 3 available drinks not already on the order.
 */
export function suggestDrinks(
  items: OrderItem[],
  menu: MenuItem[]
): MenuItem[] {
  if (!hasFood(items) || hasDrink(items)) {
    return [];
  }
  const onOrder = new Set(items.map((it) => it.itemId));
  return menu
    .filter((m) => m.categoryId === "drinks" && m.available && !onOrder.has(m.id))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .slice(0, 3);
}

/**
 * Dessert suggestions: shown after the order is served.
 * Returns up to 3 available desserts not already on the order.
 */
export function suggestDesserts(
  items: OrderItem[],
  menu: MenuItem[]
): MenuItem[] {
  const onOrder = new Set(items.map((it) => it.itemId));
  return menu
    .filter(
      (m) => m.categoryId === "desserts" && m.available && !onOrder.has(m.id)
    )
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .slice(0, 3);
}

/** Build a new order item snapshot from a menu item. */
export function toOrderItem(item: MenuItem, quantity = 1): OrderItem {
  return {
    itemId: item.id,
    name: item.name,
    categoryId: item.categoryId,
    categoryName: item.categoryName,
    price: item.price,
    quantity,
  };
}

/** Add or increment an item in an order's item list. */
export function addItemToOrder(
  items: OrderItem[],
  item: MenuItem,
  quantity = 1
): OrderItem[] {
  // Unavailable items must never be added to an order.
  if (!item.available) {
    return items;
  }
  const existing = items.find((it) => it.itemId === item.id);
  if (existing) {
    return items.map((it) =>
      it.itemId === item.id ? { ...it, quantity: it.quantity + quantity } : it
    );
  }
  return [...items, toOrderItem(item, quantity)];
}

/** Increase quantity of an existing item. */
export function incrementItem(items: OrderItem[], itemId: string): OrderItem[] {
  return items.map((it) =>
    it.itemId === itemId ? { ...it, quantity: it.quantity + 1 } : it
  );
}

/** Decrease quantity; removes the item when it reaches zero. */
export function decrementItem(items: OrderItem[], itemId: string): OrderItem[] {
  return items
    .map((it) =>
      it.itemId === itemId ? { ...it, quantity: it.quantity - 1 } : it
    )
    .filter((it) => it.quantity > 0);
}

/** Remove an item entirely. */
export function removeItem(items: OrderItem[], itemId: string): OrderItem[] {
  return items.filter((it) => it.itemId !== itemId);
}

/** Format a number as a currency string (no decimals needed for whole units). */
export function formatMoney(value: number): string {
  return `$${value.toFixed(2)}`;
}

/** Local date key in YYYY-MM-DD format. */
export function dateKey(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** True if the order is editable (open or served). */
export function isEditable(status: OrderStatus): boolean {
  return status === "open" || status === "served";
}