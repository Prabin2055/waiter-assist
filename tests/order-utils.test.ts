import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addItemToOrder,
  computeTotals,
  decrementItem,
  hasDrink,
  hasFood,
  incrementItem,
  removeItem,
  suggestDesserts,
  suggestDrinks,
  toOrderItem,
} from "../src/lib/order-utils";
import type { MenuItem, OrderItem } from "../src/lib/types";

const pizza: MenuItem = {
  id: "pizza",
  name: "Pizza",
  categoryId: "mains",
  categoryName: "Main Course",
  price: 12,
  available: true,
  sortOrder: 1,
};

const cola: MenuItem = {
  id: "cola",
  name: "Cola",
  categoryId: "drinks",
  categoryName: "Drinks",
  price: 2,
  available: true,
  sortOrder: 1,
};

const lemonade: MenuItem = {
  id: "lemonade",
  name: "Sparkling Lemonade",
  categoryId: "drinks",
  categoryName: "Drinks",
  price: 3,
  available: false,
  sortOrder: 2,
};

const cheesecake: MenuItem = {
  id: "cheesecake",
  name: "Cheesecake",
  categoryId: "desserts",
  categoryName: "Desserts",
  price: 6,
  available: true,
  sortOrder: 1,
};

const brownie: MenuItem = {
  id: "brownie",
  name: "Brownie",
  categoryId: "desserts",
  categoryName: "Desserts",
  price: 5,
  available: true,
  sortOrder: 2,
};

test("unavailable items cannot be added to an order", () => {
  const items: OrderItem[] = [];
  // The UI guards this, but the utility must not add unavailable items.
  const result = addItemToOrder(items, lemonade);
  assert.equal(result.length, 0);
});

test("adding an item increments quantity when it already exists", () => {
  const items = [toOrderItem(pizza)];
  const result = addItemToOrder(items, pizza);
  assert.equal(result.length, 1);
  assert.equal(result[0].quantity, 2);
});

test("increment and decrement adjust quantities; decrement removes at zero", () => {
  let items = [toOrderItem(pizza, 2)];
  items = incrementItem(items, "pizza");
  assert.equal(items[0].quantity, 3);
  items = decrementItem(items, "pizza");
  items = decrementItem(items, "pizza");
  items = decrementItem(items, "pizza");
  assert.equal(items.length, 0);
});

test("removeItem removes the item entirely", () => {
  let items = [toOrderItem(pizza), toOrderItem(cola)];
  items = removeItem(items, "pizza");
  assert.equal(items.length, 1);
  assert.equal(items[0].itemId, "cola");
});

test("computeTotals sums price * quantity", () => {
  const items = [toOrderItem(pizza, 2), toOrderItem(cola, 3)];
  const { subtotal, total } = computeTotals(items);
  assert.equal(subtotal, 12 * 2 + 2 * 3);
  assert.equal(total, subtotal);
});

test("hasFood and hasDrink detect categories", () => {
  assert.equal(hasFood([toOrderItem(pizza)]), true);
  assert.equal(hasFood([toOrderItem(cola)]), false);
  assert.equal(hasDrink([toOrderItem(cola)]), true);
  assert.equal(hasDrink([toOrderItem(pizza)]), false);
});

test("drink suggestions appear when food exists but no drink", () => {
  const suggestions = suggestDrinks([toOrderItem(pizza)], [cola, lemonade]);
  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].id, "cola");
});

test("unavailable drinks are never suggested", () => {
  const suggestions = suggestDrinks([toOrderItem(pizza)], [lemonade]);
  assert.equal(suggestions.length, 0);
});

test("no drink suggestions when order already has a drink", () => {
  const suggestions = suggestDrinks(
    [toOrderItem(pizza), toOrderItem(cola)],
    [cola]
  );
  assert.equal(suggestions.length, 0);
});

test("no drink suggestions when order has no food", () => {
  const suggestions = suggestDrinks([toOrderItem(cola)], [cola]);
  assert.equal(suggestions.length, 0);
});

test("dessert suggestions return up to 3 available desserts", () => {
  const suggestions = suggestDesserts([toOrderItem(pizza)], [
    cheesecake,
    brownie,
  ]);
  assert.equal(suggestions.length, 2);
  assert.deepEqual(
    suggestions.map((s) => s.id),
    ["cheesecake", "brownie"]
  );
});

test("unavailable desserts are never suggested", () => {
  const unavailable: MenuItem = { ...cheesecake, available: false };
  const suggestions = suggestDesserts([toOrderItem(pizza)], [unavailable]);
  assert.equal(suggestions.length, 0);
});

test("desserts already on the order are not suggested again", () => {
  const suggestions = suggestDesserts(
    [toOrderItem(pizza), toOrderItem(cheesecake)],
    [cheesecake, brownie]
  );
  assert.equal(suggestions.length, 1);
  assert.equal(suggestions[0].id, "brownie");
});