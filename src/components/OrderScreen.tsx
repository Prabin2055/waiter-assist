"use client";

import { useEffect, useMemo, useState } from "react";
import type { Category, MenuItem, Order, OrderItem, Table } from "@/lib/types";
import {
  addItemToOrder,
  computeTotals,
  decrementItem,
  formatMoney,
  incrementItem,
  removeItem,
  suggestDesserts,
  suggestDrinks,
} from "@/lib/order-utils";
import {
  createOrder,
  markServed,
  payOrderCash,
  saveOrderItems,
  subscribeOrder,
} from "@/lib/firestore-service";

interface Props {
  table: Table;
  categories: Category[];
  menuItems: MenuItem[];
  onBack: () => void;
}

type View = "menu" | "checkout";

export default function OrderScreen({
  table,
  categories,
  menuItems,
  onBack,
}: Props) {
  const [order, setOrder] = useState<Order | null>(null);
  const [draftItems, setDraftItems] = useState<OrderItem[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>(
    categories[0]?.id ?? ""
  );
  const [view, setView] = useState<View>("menu");
  const [cashInput, setCashInput] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Subscribe to the table's current order. We key off the table's
  // currentOrderId, but fall back to the locally-created order's id so
  // that a freshly created order (on an available table whose prop is
  // still stale) is still observed and the UI updates in real time.
  const orderId = table.currentOrderId ?? order?.id;
  useEffect(() => {
    if (!orderId) return;
    const unsub = subscribeOrder(orderId, (o) => {
      setOrder(o);
      if (o) setDraftItems(o.items);
    });
    return unsub;
  }, [orderId]);

  // Derived state: an order only exists when the table links to one.
  const effectiveOrder = order;
  const effectiveItems = draftItems;
  const { subtotal, total } = useMemo(
    () => computeTotals(effectiveItems),
    [effectiveItems]
  );

  const isNewOrder = !effectiveOrder;
  const isPaid = effectiveOrder?.status === "paid";
  const isServed = effectiveOrder?.status === "served";
  const editable = !isPaid;

  const drinkSuggestions = useMemo(
    () => suggestDrinks(effectiveItems, menuItems),
    [effectiveItems, menuItems]
  );
  const dessertSuggestions = useMemo(
    () => suggestDesserts(effectiveItems, menuItems),
    [effectiveItems, menuItems]
  );

  const activeItems = useMemo(
    () =>
      menuItems
        .filter((m) => m.categoryId === activeCategory)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [menuItems, activeCategory]
  );

  function handleAddItem(item: MenuItem) {
    if (!item.available) return;
    setDraftItems((prev) => addItemToOrder(prev, item));
  }

  async function handleSave() {
    if (effectiveItems.length === 0) {
      setError("Add at least one item before saving.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      if (effectiveOrder) {
        await saveOrderItems(effectiveOrder, effectiveItems);
      } else {
        const created = await createOrder(table, effectiveItems);
        setOrder(created);
      }
    } catch (err) {
      setError(
        err instanceof Error && err.message === "TABLE_BUSY"
          ? "This table already has an active order."
          : "Could not save the order. Please try again."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleMarkServed() {
    if (!effectiveOrder) return;
    setError(null);
    try {
      await markServed(effectiveOrder);
    } catch {
      setError("Could not mark the order as served.");
    }
  }

  async function handleCheckout() {
    if (!effectiveOrder) return;
    const cash = Number(cashInput);
    if (Number.isNaN(cash) || cash < total) {
      setError("Cash received must be at least the order total.");
      return;
    }
    setError(null);
    setConfirming(true);
  }

  async function handleConfirmPayment() {
    if (!effectiveOrder) return;
    const cash = Number(cashInput);
    setSaving(true);
    try {
      await payOrderCash(effectiveOrder, cash);
      setConfirming(false);
      setView("menu");
      onBack();
    } catch (err) {
      setError(
        err instanceof Error && err.message === "INSUFFICIENT_CASH"
          ? "Cash received is less than the order total."
          : "Payment could not be completed."
      );
      setConfirming(false);
    } finally {
      setSaving(false);
    }
  }

  const changeDue = cashInput ? Math.max(0, Number(cashInput) - total) : 0;
  const insufficient = cashInput !== "" && Number(cashInput) < total;

  return (
    <div className="flex flex-1 flex-col">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              onClick={onBack}
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-100 text-xl hover:bg-zinc-200"
              aria-label="Back to tables"
            >
              ←
            </button>
            <div>
              <h1 className="text-lg font-bold leading-tight">{table.label}</h1>
              <p className="text-xs text-zinc-500">
                {isNewOrder
                  ? "New order"
                  : effectiveOrder?.status === "paid"
                    ? "Paid"
                    : effectiveOrder?.status === "served"
                      ? "Served"
                      : "Open"}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs text-zinc-500">Total</p>
            <p className="text-xl font-bold text-emerald-700">
              {formatMoney(total)}
            </p>
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 p-4 md:flex-row">
        {/* Menu column */}
        <div className="flex-1">
          {/* Category tabs */}
          <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`no-select shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  activeCategory === cat.id
                    ? "bg-zinc-900 text-white"
                    : "bg-white text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-100"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Menu items */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {activeItems.map((item) => (
              <button
                key={item.id}
                disabled={!item.available || !editable}
                onClick={() => handleAddItem(item)}
                className={`no-select flex items-center justify-between rounded-xl border p-3 text-left transition-colors ${
                  item.available && editable
                    ? "border-zinc-200 bg-white hover:border-emerald-300 hover:bg-emerald-50"
                    : "cursor-not-allowed border-zinc-100 bg-zinc-50 opacity-60"
                }`}
              >
                <div>
                  <p className="font-medium text-zinc-900">{item.name}</p>
                  <p className="text-sm text-zinc-500">
                    {formatMoney(item.price)}
                  </p>
                </div>
                {!item.available && (
                  <span className="rounded-full bg-zinc-200 px-2 py-0.5 text-xs font-medium text-zinc-600">
                    Unavailable
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Drink suggestions */}
          {editable && drinkSuggestions.length > 0 && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
              <p className="mb-2 text-sm font-semibold text-emerald-800">
                Add a drink? 💧
              </p>
              <div className="flex flex-wrap gap-2">
                {drinkSuggestions.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => handleAddItem(d)}
                    className="no-select rounded-full bg-white px-3 py-1.5 text-sm font-medium text-emerald-700 ring-1 ring-emerald-300 hover:bg-emerald-100"
                  >
                    + {d.name} · {formatMoney(d.price)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Dessert suggestions */}
          {isServed && editable && dessertSuggestions.length > 0 && (
            <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50 p-3">
              <p className="mb-2 text-sm font-semibold text-sky-800">
                Something sweet? 🍰
              </p>
              <div className="flex flex-wrap gap-2">
                {dessertSuggestions.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => handleAddItem(d)}
                    className="no-select rounded-full bg-white px-3 py-1.5 text-sm font-medium text-sky-700 ring-1 ring-sky-300 hover:bg-sky-100"
                  >
                    + {d.name} · {formatMoney(d.price)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Order summary column */}
        <div className="w-full md:w-80">
          <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-zinc-200">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-500">
              Current order
            </h2>

            {effectiveItems.length === 0 ? (
              <p className="py-6 text-center text-sm text-zinc-400">
                No items yet. Tap a menu item to add it.
              </p>
            ) : (
              <ul className="space-y-2">
                {effectiveItems.map((it) => (
                  <li
                    key={it.itemId}
                    className="flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-zinc-900">
                        {it.name}
                      </p>
                      <p className="text-xs text-zinc-500">
                        {formatMoney(it.price)} each
                      </p>
                    </div>
                    {editable ? (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() =>
                            setDraftItems((prev) =>
                              decrementItem(prev, it.itemId)
                            )
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 text-lg font-bold hover:bg-zinc-200"
                          aria-label={`Decrease ${it.name}`}
                        >
                          −
                        </button>
                        <span className="w-6 text-center text-sm font-semibold">
                          {it.quantity}
                        </span>
                        <button
                          onClick={() =>
                            setDraftItems((prev) =>
                              incrementItem(prev, it.itemId)
                            )
                          }
                          className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 text-lg font-bold hover:bg-zinc-200"
                          aria-label={`Increase ${it.name}`}
                        >
                          +
                        </button>
                        <button
                          onClick={() =>
                            setDraftItems((prev) =>
                              removeItem(prev, it.itemId)
                            )
                          }
                          className="ml-1 flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600"
                          aria-label={`Remove ${it.name}`}
                        >
                          ✕
                        </button>
                      </div>
                    ) : (
                      <span className="text-sm font-semibold">
                        ×{it.quantity}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-4 space-y-1 border-t border-zinc-100 pt-3 text-sm">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span>{formatMoney(subtotal)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-zinc-900">
                <span>Total</span>
                <span>{formatMoney(total)}</span>
              </div>
            </div>

            {error && (
              <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </div>
            )}

            {/* Actions */}
            <div className="mt-4 space-y-2">
              {isNewOrder && (
                <button
                  onClick={handleSave}
                  disabled={saving || effectiveItems.length === 0}
                  className="h-12 w-full rounded-xl bg-emerald-600 text-base font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {saving ? "Saving…" : "Save order"}
                </button>
              )}

              {effectiveOrder && !isPaid && effectiveOrder.status === "open" && (
                <button
                  onClick={handleSave}
                  disabled={saving || effectiveItems.length === 0}
                  className="h-12 w-full rounded-xl bg-emerald-600 text-base font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {saving ? "Saving…" : "Update order"}
                </button>
              )}

              {effectiveOrder && !isPaid && effectiveOrder.status === "open" && (
                <button
                  onClick={handleMarkServed}
                  className="h-12 w-full rounded-xl bg-sky-600 text-base font-semibold text-white hover:bg-sky-700"
                >
                  Mark as served
                </button>
              )}

              {effectiveOrder && !isPaid && (
                <button
                  onClick={() => {
                    setError(null);
                    setView("checkout");
                  }}
                  className="h-12 w-full rounded-xl bg-zinc-900 text-base font-semibold text-white hover:bg-zinc-800"
                >
                  Checkout
                </button>
              )}

              {isPaid && (
                <div className="rounded-lg bg-emerald-50 px-3 py-2 text-center text-sm font-medium text-emerald-700">
                  ✓ Paid — table released
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Checkout modal */}
      {view === "checkout" && effectiveOrder && (
        <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
            <h2 className="text-lg font-bold">Cash checkout</h2>
            <p className="text-sm text-zinc-500">{table.label}</p>

            <div className="mt-4 space-y-2 rounded-xl bg-zinc-50 p-4 text-sm">
              <div className="flex justify-between">
                <span className="text-zinc-600">Subtotal</span>
                <span>{formatMoney(subtotal)}</span>
              </div>
              <div className="flex justify-between text-base font-bold">
                <span>Total</span>
                <span>{formatMoney(total)}</span>
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="cash"
                className="mb-1 block text-sm font-medium text-zinc-700"
              >
                Cash received
              </label>
              <input
                id="cash"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={cashInput}
                onChange={(e) => setCashInput(e.target.value)}
                className="h-12 w-full rounded-xl border border-zinc-300 px-4 text-lg font-semibold outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
                placeholder="0.00"
                autoFocus
              />
              {insufficient && (
                <p className="mt-1 text-sm font-medium text-red-600">
                  Insufficient payment — cash must be at least{" "}
                  {formatMoney(total)}.
                </p>
              )}
              {!insufficient && cashInput !== "" && (
                <p className="mt-1 text-sm font-medium text-emerald-700">
                  Change due: {formatMoney(changeDue)}
                </p>
              )}
            </div>

            {confirming ? (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
                <p className="text-sm font-medium text-amber-800">
                  Confirm payment of {formatMoney(total)} in cash?
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    onClick={() => setConfirming(false)}
                    className="h-11 flex-1 rounded-xl bg-zinc-100 font-medium text-zinc-700 hover:bg-zinc-200"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleConfirmPayment}
                    disabled={saving}
                    className="h-11 flex-1 rounded-xl bg-emerald-600 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    {saving ? "Processing…" : "Confirm payment"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 flex gap-2">
                <button
                  onClick={() => {
                    setView("menu");
                    setError(null);
                  }}
                  className="h-12 flex-1 rounded-xl bg-zinc-100 font-medium text-zinc-700 hover:bg-zinc-200"
                >
                  Back
                </button>
                <button
                  onClick={handleCheckout}
                  disabled={insufficient || cashInput === ""}
                  className="h-12 flex-1 rounded-xl bg-emerald-600 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  Review payment
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}