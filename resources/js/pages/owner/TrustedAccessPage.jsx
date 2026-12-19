import React, { useCallback, useEffect, useState } from 'react';
import { KeyRound, ShieldCheck, Copy, XCircle } from 'lucide-react';
import api from '../../services/api';
import { confirmDialog, alertDialog } from '../../services/dialog';

const input = 'w-full px-4 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00D4AA]/30 focus:border-[#00D4AA]';

/** Create Order §9: issue and revoke Trusted Customer Stock View codes. */
export default function TrustedAccessPage() {
    const [businesses, setBusinesses] = useState([]);
    const [businessId, setBusinessId] = useState('');
    const [rows, setRows] = useState([]);
    const [form, setForm] = useState({ customer: '', label: '', expires_in_days: '' });
    const [issued, setIssued] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        api.get('/owner/businesses').then((res) => {
            const biz = res.data?.data || res.data || [];
            setBusinesses(biz);
            if (biz.length) setBusinessId(biz[0].id);
        }).catch(() => setBusinesses([]));
    }, []);

    const load = useCallback(async () => {
        if (!businessId) return;
        const res = await api.get(`/owner/businesses/${businessId}/trusted-access`);
        setRows(res.data?.data || []);
    }, [businessId]);
    useEffect(() => { load().catch(() => setRows([])); }, [load]);

    const issue = async (e) => {
        e.preventDefault();
        setBusy(true); setError(''); setIssued(null);
        try {
            const res = await api.post(`/owner/businesses/${businessId}/trusted-access`, {
                customer: form.customer.trim(),
                label: form.label || null,
                expires_in_days: form.expires_in_days ? Number(form.expires_in_days) : null,
            });
            setIssued({ code: res.data.code, name: res.data.access?.customer?.name });
            setForm({ customer: '', label: '', expires_in_days: '' });
            load();
        } catch (err) {
            setError(err?.response?.data?.message || 'Could not create the code.');
        } finally { setBusy(false); }
    };

    const revoke = async (row) => {
        if (!(await confirmDialog(`${row.customer?.name || 'This customer'} will no longer see your stock availability.`, { title: 'Revoke access?', confirmText: 'Revoke', danger: true }))) return;
        await api.delete(`/owner/businesses/${businessId}/trusted-access/${row.id}`);
        load();
    };

    return (
        <div className="space-y-6 max-w-4xl">
            <div className="flex items-start gap-3">
                <div className="h-11 w-11 rounded-xl bg-[#00D4AA]/10 flex items-center justify-center"><KeyRound className="text-[#00A886]" size={20} /></div>
                <div>
                    <h1 className="text-xl font-bold text-gray-900">Trusted stock view</h1>
                    <p className="text-sm text-gray-500">Let a specific customer check which products are in or out of stock. They never see quantities, prices, costs or other customers, and cannot edit anything.</p>
                </div>
            </div>

            {businesses.length > 1 && (
                <select value={businessId} onChange={(e) => setBusinessId(e.target.value)} className={input}>
                    {businesses.map((b) => <option key={b.id} value={b.id}>{b.business_name}</option>)}
                </select>
            )}

            <form onSubmit={issue} className="bg-white rounded-2xl border border-gray-100 p-5 space-y-4">
                <p className="font-semibold text-gray-900">Issue a code</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <input required value={form.customer} onChange={(e) => setForm({ ...form, customer: e.target.value })} placeholder="Customer email, phone or Customer ID" className={`${input} md:col-span-2`} data-testid="trusted-customer" />
                    <select value={form.expires_in_days} onChange={(e) => setForm({ ...form, expires_in_days: e.target.value })} className={input}>
                        <option value="">No expiry</option>
                        <option value="7">7 days</option>
                        <option value="30">30 days</option>
                        <option value="90">90 days</option>
                    </select>
                </div>
                <input value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="Note (optional), e.g. Wholesale buyer" className={input} />
                {error && <p className="text-sm text-red-600">{error}</p>}
                <button disabled={busy || !businessId} className="px-5 py-2.5 rounded-lg bg-[#00A886] text-white text-sm font-semibold disabled:opacity-50">{busy ? 'Creating…' : 'Create access code'}</button>
                {issued && (
                    <div data-testid="trusted-issued" className="rounded-xl bg-[#E6FBF6] p-4 flex items-center justify-between gap-3">
                        <div>
                            <p className="text-xs text-gray-600">Give this code to {issued.name}. It is shown only once and works only on their account.</p>
                            <p className="text-2xl font-bold tracking-widest text-gray-900 mt-1">{issued.code}</p>
                        </div>
                        <button type="button" onClick={() => { navigator.clipboard?.writeText(issued.code); alertDialog('Code copied.', { tone: 'success', title: 'Copied' }); }} className="p-2 rounded-lg bg-white border border-gray-200" aria-label="Copy code"><Copy size={16} /></button>
                    </div>
                )}
            </form>

            <div className="bg-white rounded-2xl border border-gray-100 divide-y divide-gray-100">
                {rows.length === 0 && <p className="p-5 text-sm text-gray-500">No codes issued yet.</p>}
                {rows.map((r) => (
                    <div key={r.id} className="p-4 flex items-center gap-3">
                        <ShieldCheck size={18} className={r.active ? 'text-[#00A886]' : 'text-gray-300'} />
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-gray-900">{r.customer?.name || '—'} {r.customer?.user_code && <span className="text-gray-400 font-normal">· {r.customer.user_code}</span>}</p>
                            <p className="text-xs text-gray-500">
                                {r.active ? 'Active' : r.revoked_at ? 'Revoked' : 'Expired'}
                                {r.expires_at && ` · expires ${new Date(r.expires_at).toLocaleDateString()}`}
                                {r.last_used_at && ` · last used ${new Date(r.last_used_at).toLocaleString()}`}
                                {r.label && ` · ${r.label}`}
                            </p>
                        </div>
                        {r.active && <button onClick={() => revoke(r)} className="inline-flex items-center gap-1 text-sm text-red-600 font-medium"><XCircle size={15} /> Revoke</button>}
                    </div>
                ))}
            </div>
        </div>
    );
}
