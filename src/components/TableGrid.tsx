"use client";

import type { Table } from "@/lib/types";

interface Props {
  tables: Table[];
  onSelect: (table: Table) => void;
}

const STATE_STYLES: Record<Table["state"], string> = {
  available: "border-emerald-300 bg-emerald-50 hover:bg-emerald-100",
  active: "border-amber-300 bg-amber-50 hover:bg-amber-100",
  served: "border-sky-300 bg-sky-50 hover:bg-sky-100",
};

const STATE_LABEL: Record<Table["state"], string> = {
  available: "Available",
  active: "Active",
  served: "Served",
};

export default function TableGrid({ tables, onSelect }: Props) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
      {tables.map((table) => (
        <button
          key={table.id}
          onClick={() => onSelect(table)}
          className={`no-select flex min-h-28 flex-col items-center justify-center rounded-2xl border-2 p-4 transition-colors ${STATE_STYLES[table.state]}`}
        >
          <span className="text-lg font-bold text-zinc-900">{table.label}</span>
          <span
            className={`mt-1 rounded-full px-2 py-0.5 text-xs font-medium ${
              table.state === "available"
                ? "bg-emerald-200 text-emerald-800"
                : table.state === "active"
                  ? "bg-amber-200 text-amber-800"
                  : "bg-sky-200 text-sky-800"
            }`}
          >
            {STATE_LABEL[table.state]}
          </span>
        </button>
      ))}
    </div>
  );
}