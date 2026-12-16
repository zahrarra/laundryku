export type OrderStatus = "diterima" | "proses" | "selesai" | "diambil";
export type PaymentStatus = "belum_lunas" | "lunas";

export type ServiceCategory =
  | "cuci_komplit"
  | "cuci_lipat"
  | "cuci_setrika"
  | "sepatu"
  | "karpet"
  | "tas"
  | "bed_cover"
  | "boneka"
  | "lainnya";

export type ServiceUnit = "kg" | "pcs" | "pasang" | "m2" | "set" | string;

export interface Laundry {
  id: string;
  name: string;
  code?: string;
  tagline?: string;
  logo_url?: string;
  phone: string;
  address: string;
  contact_info?: string;
}

export interface Profile {
  id: string;
  laundry_id: string;
  name: string;
  role: string;
}

export interface Service {
  id: string;
  laundry_id: string;
  name: string;
  category?: ServiceCategory;
  duration_label?: string;
  duration_days?: number;
  min_qty?: number;
  unit: ServiceUnit;
  price: number;
  is_active: boolean;
  sort_order: number;
}

export interface Customer {
  id: string;
  laundry_id: string;
  name: string;
  phone: string;
}

export interface OrderItem {
  id?: string;
  service_id: string | null;
  service_name: string;
  unit: string;
  qty: number;
  price: number;
  subtotal: number;
}

export interface Order {
  id: string;
  laundry_id: string;
  customer_id: string;
  order_number: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  total: number;
  paid_amount?: number;
  estimated_done: string | null;
  notes: string;
  public_token: string;
  created_at: string;
  customers?: { name: string; phone: string } | null;
  order_items?: OrderItem[];
}

export interface PublicNota {
  laundry_name: string;
  laundry_code?: string;
  laundry_tagline?: string;
  laundry_logo?: string;
  laundry_phone: string;
  laundry_address: string;
  laundry_contact?: string;
  customer_name: string;
  customer_phone?: string;
  order_number: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  total: number;
  paid_amount?: number;
  cashier_name?: string;
  estimated_done: string | null;
  notes: string;
  created_at: string;
  items: OrderItem[];
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  diterima: "Diterima",
  proses: "Diproses",
  selesai: "Selesai",
  diambil: "Sudah Diambil",
};

export const STATUS_ORDER: OrderStatus[] = [
  "diterima",
  "proses",
  "selesai",
  "diambil",
];
