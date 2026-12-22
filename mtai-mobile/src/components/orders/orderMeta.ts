import { COLORS } from '../../constants/theme';
import type { Delivery } from '../../api/types';

export interface SheetOrderItem {
  id: number;
  name: string;
  quantity: number;
  price: number;
  total: number;
  availability_status?: string;
  confirmed_quantity?: number | null;
  product?: { id: number; name?: string; image?: string | null; image_url?: string | null; images?: any[] | null } | null;
}

export interface SheetOrder {
  id: number;
  order_number: string;
  status: string;
  stock_status?: string;
  created_at: string;
  items: SheetOrderItem[];
  items_count: number;
  subtotal: number;
  discount: number;
  tax: number;
  delivery_fee: number;
  total: number;
  payment_label?: string;
  payment_status?: string;
  delivery_address?: string;
  notes?: string;
  business?: { id?: number; name?: string; business_name?: string; logo_url?: string | null } | null;
  customer?: Record<string, any> | null;
  delivery?: Delivery;
  raw: Record<string, any>;
}

const num = (v: unknown, fallback = 0): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : fallback;
};

const PAYMENT_LABELS: Record<string, string> = {
  cash: 'Cash',
  mobile_money: 'Mobile money',
  card: 'Card',
  bank_transfer: 'Bank transfer',
  credit: 'On credit',
};

/** The API sends decimals as strings, unit_price/total_price and transaction_code. */
export function normalizeOrder(raw: Record<string, any>): SheetOrder {
  const items: SheetOrderItem[] = (Array.isArray(raw.items) ? raw.items : []).map((i: Record<string, any>) => {
    const price = num(i.unit_price ?? i.price);
    const quantity = num(i.quantity, 1);
    return {
      id: i.id,
      name: i.product?.name || i.product_name || i.name || `Item #${i.product_id ?? i.id}`,
      quantity,
      price,
      total: num(i.total_price ?? i.total, price * quantity),
      availability_status: i.availability_status,
      confirmed_quantity: i.confirmed_quantity == null ? null : num(i.confirmed_quantity),
      product: i.product ?? null,
    };
  });
  const method = raw.payment_method || (Array.isArray(raw.payments) ? raw.payments[0]?.method : undefined);
  return {
    id: raw.id,
    order_number: raw.transaction_code || raw.order_number || `#${raw.id}`,
    status: raw.status || 'pending',
    stock_status: raw.stock_status,
    created_at: raw.created_at,
    items,
    items_count: num(raw.items_count, items.length),
    subtotal: num(raw.subtotal, items.reduce((s, i) => s + i.total, 0)),
    discount: num(raw.discount),
    tax: num(raw.tax ?? raw.tax_amount),
    delivery_fee: num(raw.delivery_fee),
    total: num(raw.total),
    payment_label: method ? PAYMENT_LABELS[method] ?? String(method).replace(/_/g, ' ') : undefined,
    payment_status: raw.payment_status,
    delivery_address: raw.delivery_address,
    notes: raw.notes,
    business: raw.business ?? null,
    customer: raw.customer ?? null,
    delivery: raw.delivery,
    raw,
  };
}

export const STEPS = [
  { key: 'pending', short: 'Placed' },
  { key: 'confirmed', short: 'Confirmed' },
  { key: 'processing', short: 'Preparing' },
  { key: 'out_for_delivery', short: 'On the way' },
  { key: 'delivered', short: 'Done' },
];

const STEP_ALIASES: Record<string, string> = {
  pending: 'pending', awaiting_confirmation: 'pending', waiting: 'pending', new: 'pending', placed: 'pending',
  confirmed: 'confirmed', accepted: 'confirmed', approved: 'confirmed',
  processing: 'processing', preparing: 'processing', packing: 'processing', packed: 'processing', ready: 'processing',
  shipped: 'out_for_delivery', out_for_delivery: 'out_for_delivery', en_route: 'out_for_delivery',
  on_the_way: 'out_for_delivery', delivering: 'out_for_delivery', assigned: 'out_for_delivery',
  delivered: 'delivered', completed: 'delivered', received: 'delivered',
};

export const CANCELLED_STATUSES = ['cancelled', 'canceled', 'rejected', 'failed', 'refunded'];

export function stepIndex(status?: string): number {
  const key = STEP_ALIASES[(status || '').toLowerCase()] ?? 'pending';
  return STEPS.findIndex((s) => s.key === key);
}

const STATUS_COLORS: Record<string, string> = {
  pending: COLORS.warning,
  confirmed: '#3B82F6',
  accepted: '#3B82F6',
  processing: '#3B82F6',
  preparing: '#3B82F6',
  packed: '#3B82F6',
  ready: '#3B82F6',
  shipped: '#8B5CF6',
  out_for_delivery: '#8B5CF6',
  en_route: '#8B5CF6',
  delivering: '#8B5CF6',
  delivered: COLORS.success,
  completed: COLORS.success,
  received: COLORS.success,
  cancelled: COLORS.error,
  canceled: COLORS.error,
  rejected: COLORS.error,
  failed: COLORS.error,
  refunded: COLORS.gray[500],
};

export function orderStatusMeta(status?: string): { label: string; color: string } {
  const key = (status || '').toLowerCase();
  const label = key
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
  return { label: label || 'Pending', color: STATUS_COLORS[key] ?? COLORS.gray[500] };
}

const STOCK: Record<string, { label: string; color: string }> = {
  pending: { label: 'Awaiting confirmation', color: COLORS.warning },
  available: { label: 'Available', color: COLORS.success },
  partially_available: { label: 'Partially available', color: '#8B5CF6' },
  out_of_stock: { label: 'Out of stock', color: COLORS.error },
};

export function stockMeta(status?: string): { label: string; color: string } {
  return STOCK[status || 'pending'] ?? STOCK.pending;
}

export function formatTZS(amount: number): string {
  return `TZS ${Math.round(amount || 0).toLocaleString('en-US')}`;
}

export function formatOrderDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const month = d.toLocaleString('en-US', { month: 'short' });
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${month} ${d.getDate()}, ${d.getFullYear()} · ${h}:${m} ${ampm}`;
}
