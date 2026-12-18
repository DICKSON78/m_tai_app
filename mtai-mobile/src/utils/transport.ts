import { COLORS } from '../constants/theme';
import type { Delivery } from '../api/types';

/** Shared transport labels/formatters for the customer and transporter apps. */

export const DELIVERY_STATUS_META: Record<string, { label: string; color: string }> = {
  pending: { label: 'Awaiting transporter', color: COLORS.warning },
  accepted: { label: 'Accepted', color: COLORS.info },
  in_transit: { label: 'In transit', color: COLORS.primaryDark },
  delivered: { label: 'Delivered', color: COLORS.success },
  cancelled: { label: 'Cancelled', color: COLORS.red[500] },
  transferred: { label: 'Transferred', color: COLORS.gray[500] },
};

export function deliveryStatusMeta(status?: string | null): { label: string; color: string } {
  if (!status) return { label: '—', color: COLORS.gray[400] };
  return DELIVERY_STATUS_META[status] ?? { label: humanize(status), color: COLORS.gray[400] };
}

export const INCIDENT_TYPES = [
  { key: 'accident', label: 'Accident', icon: 'car-crash' },
  { key: 'breakdown', label: 'Breakdown', icon: 'build' },
  { key: 'theft', label: 'Theft', icon: 'report' },
  { key: 'other', label: 'Other', icon: 'help-outline' },
] as const;

export const CARGO_STATUSES = [
  { key: 'safe', label: 'Safe' },
  { key: 'damaged', label: 'Damaged' },
  { key: 'missing', label: 'Missing / stolen' },
  { key: 'unknown', label: 'Not yet known' },
] as const;

/** Values as reported; their meaning is pending owner confirmation (Transport spec §12). */
export const VEHICLE_CONDITIONS = [25, 50, 75, 100] as const;
export const CARGO_DAMAGE = [0, 25, 50, 75, 100] as const;

export const INCIDENT_STATUS_META: Record<string, { label: string; color: string }> = {
  submitted: { label: 'Submitted', color: COLORS.info },
  under_review: { label: 'Under review', color: COLORS.warning },
  more_info_required: { label: 'More info required', color: COLORS.red[500] },
  approved_for_shifting: { label: 'Shifting approved', color: COLORS.primaryDark },
  not_approved: { label: 'Not approved', color: COLORS.gray[500] },
  in_progress: { label: 'In progress', color: COLORS.primaryDark },
  resolved: { label: 'Resolved', color: COLORS.success },
  disputed: { label: 'Disputed', color: COLORS.red[700] },
};

export function incidentStatusMeta(status?: string | null): { label: string; color: string } {
  if (!status) return { label: '—', color: COLORS.gray[400] };
  return INCIDENT_STATUS_META[status] ?? { label: humanize(status), color: COLORS.gray[400] };
}

export function humanize(value: string): string {
  const text = value.replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatMoney(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  return `TZS ${Math.round(Number.isFinite(n) ? n : 0).toLocaleString('en-TZ')}`;
}

export function formatDateTime(iso?: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const day = date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const time = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  return `${day}, ${time}`;
}

export function extractErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object') {
    const data = (error as { response?: { data?: unknown } }).response?.data;
    if (typeof data === 'string' && data.length > 0 && data.length < 300) return data;
    const body = data as { message?: string; errors?: Record<string, string[]> } | undefined;
    const firstError = body?.errors ? Object.values(body.errors)[0]?.[0] : undefined;
    if (firstError) return firstError;
    if (body?.message) return body.message;
  }
  return fallback;
}

export function pickupOf(d: Delivery): string {
  return d.pickup_location ?? d.pickup_address ?? 'Pickup point';
}

export function destinationOf(d: Delivery): string {
  return d.destination ?? d.delivery_address ?? 'Destination';
}

export function deliveryLabel(d: Delivery): string {
  const n = d.order?.order_number ?? (d.order as { transaction_code?: string } | undefined)?.transaction_code;
  const base = n ? (n.startsWith('#') ? n : `#${n}`) : `#${d.id}`;
  return (d.leg_number ?? 1) > 1 ? `${base} · Leg ${d.leg_number}` : base;
}

export function normalizeList<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  const data = (payload as { data?: unknown })?.data;
  if (Array.isArray(data)) return data as T[];
  const nested = (data as { data?: unknown })?.data;
  if (Array.isArray(nested)) return nested as T[];
  return [];
}
