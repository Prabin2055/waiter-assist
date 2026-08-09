/** Shared domain types for the Waiter Assist application. */

export type TableStatus = "available" | "active" | "served";

export type OrderStatus = "open" | "served" | "paid";

export interface Table {
  id: string;
  label: string;
  state: TableStatus;
  currentOrderId: string | null;
  updatedAt: number; // ms epoch
}

export interface Category {
  id: string;
  name: string;
  sortOrder: number;
}

export interface MenuItem {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  price: number; // stored in whole currency units (e.g. dollars)
  available: boolean;
  sortOrder: number;
}

export interface OrderItem {
  itemId: string;
  name: string;
  categoryId: string;
  categoryName: string;
  price: number; // snapshot of unit price at time of ordering
  quantity: number;
}

export interface Order {
  id: string;
  tableId: string;
  tableLabel: string;
  status: OrderStatus;
  items: OrderItem[];
  subtotal: number;
  total: number;
  createdAt: number;
  updatedAt: number;
  servedAt: number | null;
  paidAt: number | null;
  paymentMethod: "Cash" | null;
  cashReceived: number | null;
  changeDue: number | null;
}

export interface DailyReportLine {
  orderId: string;
  tableLabel: string;
  paidAt: number;
  total: number;
  itemCount: number;
}

export interface DailyReport {
  dateKey: string; // YYYY-MM-DD
  paidOrderCount: number;
  totalSales: number;
  averageOrderValue: number;
  transactions: DailyReportLine[];
}

export interface WaiterUser {
  uid: string;
  email: string;
}