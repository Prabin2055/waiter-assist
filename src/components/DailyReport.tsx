"use client";

import { useEffect, useState } from "react";
import type { DailyReport as DailyReportType } from "@/lib/types";
import { fetchDailyReport } from "@/lib/firestore-service";
import { formatMoney } from "@/lib/order-utils";

interface Props {
  onClose: () => void;
}

export default function DailyReport({ onClose }: Props) {
  const [report, setReport] = useState<DailyReportType | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchDailyReport()
      .then((r) => {
        if (!cancelled) setReport(r);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load the daily report.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-zinc-100 p-4">
          <div>
            <h2 className="text-lg font-bold">Daily report</h2>
            <p className="text-sm text-zinc-500">
              {report ? report.dateKey : "Loading…"}
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-100 text-lg hover:bg-zinc-200"
            aria-label="Close report"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {loading && (
            <p className="py-8 text-center text-sm text-zinc-400">
              Loading report…
            </p>
          )}

          {error && (
            <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}

          {report && !loading && (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl bg-emerald-50 p-3 text-center">
                  <p className="text-2xl font-bold text-emerald-700">
                    {report.paidOrderCount}
                  </p>
                  <p className="text-xs text-zinc-500">Paid orders</p>
                </div>
                <div className="rounded-xl bg-emerald-50 p-3 text-center">
                  <p className="text-2xl font-bold text-emerald-700">
                    {formatMoney(report.totalSales)}
                  </p>
                  <p className="text-xs text-zinc-500">Total sales</p>
                </div>
                <div className="rounded-xl bg-emerald-50 p-3 text-center">
                  <p className="text-2xl font-bold text-emerald-700">
                    {formatMoney(report.averageOrderValue)}
                  </p>
                  <p className="text-xs text-zinc-500">Avg order</p>
                </div>
              </div>

              <h3 className="mb-2 mt-6 text-sm font-semibold uppercase tracking-wide text-zinc-500">
                Transactions
              </h3>

              {report.transactions.length === 0 ? (
                <p className="py-6 text-center text-sm text-zinc-400">
                  No paid orders yet today.
                </p>
              ) : (
                <ul className="divide-y divide-zinc-100">
                  {report.transactions.map((t) => (
                    <li
                      key={t.orderId}
                      className="flex items-center justify-between py-3"
                    >
                      <div>
                        <p className="font-medium text-zinc-900">
                          {t.tableLabel}
                        </p>
                        <p className="text-xs text-zinc-500">
                          {new Date(t.paidAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}{" "}
                          · {t.itemCount} items
                        </p>
                      </div>
                      <p className="font-semibold text-zinc-900">
                        {formatMoney(t.total)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}