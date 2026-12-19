import api from './client';
import type { Option } from '../components/crud/CrudSheet';

/** Lists used by the Manage forms' pickers (products, accounts, suppliers, …). */

function rows(body: any): any[] {
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.data)) return body.data;
  if (Array.isArray(body?.data?.data)) return body.data.data;
  return [];
}

let businessId: number | null = null;

export async function getBusinessId(): Promise<number | null> {
  if (businessId) return businessId;
  try {
    const res = await api.get('/business/profile');
    const b = res.data?.data ?? res.data;
    businessId = b?.id ? Number(b.id) : null;
  } catch {
    businessId = null;
  }
  return businessId;
}

const money = (v: unknown) => `TZS ${Math.round(Number(v) || 0).toLocaleString('en-US')}`;

export async function productOptions(): Promise<Option[]> {
  const biz = await getBusinessId();
  if (!biz) return [];
  const res = await api.get(`/owner/businesses/${biz}/products`, { params: { per_page: 200 } });
  return rows(res.data).map((p) => ({
    value: p.id,
    label: p.name,
    hint: `${money(p.buying_price ?? p.selling_price)} · ${p.quantity ?? 0} ${p.unit ?? 'in stock'}`,
  }));
}

export async function categoryOptions(): Promise<Option[]> {
  const biz = await getBusinessId();
  if (!biz) return [];
  const res = await api.get(`/owner/businesses/${biz}/categories`);
  return rows(res.data).map((c) => ({ value: c.id, label: c.name }));
}

export async function accountOptions(): Promise<Option[]> {
  const res = await api.get('/owner/finance/accounts');
  return rows(res.data).map((a) => ({ value: a.id, label: `${a.code} · ${a.name}`, hint: a.type }));
}

export async function supplierOptions(): Promise<Option[]> {
  const res = await api.get('/owner/purchases/suppliers');
  return rows(res.data).map((s) => ({ value: s.id, label: s.name, hint: s.phone ?? s.city ?? undefined }));
}

export async function warehouseOptions(): Promise<Option[]> {
  const res = await api.get('/owner/warehouses');
  return rows(res.data).map((w) => ({ value: w.id, label: w.name, hint: w.city ?? undefined }));
}

export async function departmentOptions(): Promise<Option[]> {
  const res = await api.get('/owner/hr/departments');
  return rows(res.data).map((d) => ({ value: d.id, label: d.name }));
}

export async function leadOptions(): Promise<Option[]> {
  const res = await api.get('/owner/crm/leads');
  return rows(res.data).map((l) => ({ value: l.id, label: l.name, hint: l.company ?? undefined }));
}

export async function dealOptions(): Promise<Option[]> {
  const res = await api.get('/owner/crm/deals');
  return rows(res.data).map((d) => ({ value: d.id, label: d.title }));
}

export async function bomOptions(): Promise<Option[]> {
  const res = await api.get('/owner/manufacturing/boms');
  return rows(res.data).map((b) => ({ value: b.id, label: b.name, hint: b.product?.name }));
}

/** Loads options once per mount; failures give an empty list rather than an error. */
export async function safe(load: () => Promise<Option[]>): Promise<Option[]> {
  try {
    return await load();
  } catch {
    return [];
  }
}
