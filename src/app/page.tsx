"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { auth } from "@/lib/firebase";
import type { Category, MenuItem, Table } from "@/lib/types";
import {
  subscribeCategories,
  subscribeMenuItems,
  subscribeTables,
} from "@/lib/firestore-service";
import LoginScreen from "@/components/LoginScreen";
import TableGrid from "@/components/TableGrid";
import OrderScreen from "@/components/OrderScreen";
import DailyReport from "@/components/DailyReport";

type View = "tables" | "order";

export default function Home() {
  const [user, setUser] = useState<{ uid: string; email: string } | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [tables, setTables] = useState<Table[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [view, setView] = useState<View>("tables");
  const [selectedTable, setSelectedTable] = useState<Table | null>(null);
  const [showReport, setShowReport] = useState(false);
  const [dataLoading, setDataLoading] = useState(true);

  // Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u ? { uid: u.uid, email: u.email ?? "" } : null);
      setAuthLoading(false);
    });
    return unsub;
  }, []);

  // Data subscriptions (only when authenticated)
  useEffect(() => {
    if (!user) return;
    const unsubs = [
      subscribeTables(setTables),
      subscribeCategories(setCategories),
      subscribeMenuItems(setMenuItems),
    ];
    setDataLoading(false);
    return () => unsubs.forEach((u) => u());
  }, [user]);

  async function handleLogout() {
    await signOut(auth);
    setView("tables");
    setSelectedTable(null);
  }

  function handleSelectTable(table: Table) {
    setSelectedTable(table);
    setView("order");
  }

  if (authLoading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-zinc-400">Loading…</p>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  return (
    <div className="flex flex-1 flex-col">
      {/* Top bar */}
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="text-xl">🍽️</span>
            <h1 className="text-lg font-bold">Waiter Assist</h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowReport(true)}
              className="h-10 rounded-xl bg-zinc-100 px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-200"
            >
              📊 Daily report
            </button>
            <button
              onClick={handleLogout}
              className="h-10 rounded-xl bg-zinc-100 px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-200"
            >
              Log out
            </button>
          </div>
        </div>
      </header>

      {view === "tables" ? (
        <main className="mx-auto w-full max-w-5xl flex-1 p-4">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-500">
            Select a table
          </h2>
          {dataLoading ? (
            <p className="py-10 text-center text-sm text-zinc-400">
              Loading tables…
            </p>
          ) : (
            <TableGrid tables={tables} onSelect={handleSelectTable} />
          )}
        </main>
      ) : (
        selectedTable && (
          <OrderScreen
            table={selectedTable}
            categories={categories}
            menuItems={menuItems}
            onBack={() => {
              setView("tables");
              setSelectedTable(null);
            }}
          />
        )
      )}

      {showReport && <DailyReport onClose={() => setShowReport(false)} />}
    </div>
  );
}