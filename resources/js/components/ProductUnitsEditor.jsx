import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Layers } from 'lucide-react';
import api from '../services/api';
import { alertDialog } from '../services/dialog';

const cell = 'w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#00D4AA]/30 focus:border-[#00D4AA]';

/**
 * Create Order §2: units this product is sold in, each with its own price.
 * M-TAI never invents units or multiplies prices; "contains" is optional and
 * only used for stock accounting (e.g. Carton = 24 pieces).
 */
export default function ProductUnitsEditor({ productId }) {
    const [units, setUnits] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        api.get(`/owner/products/${productId}/units`)
            .then((res) => setUnits((res.data?.data || []).map((u) => ({ unit_label: u.unit_label, price: String(Number(u.price)), pack_size: u.pack_size ? String(u.pack_size) : '', is_default: !!u.is_default }))))
            .catch(() => setUnits([]))
            .finally(() => setLoading(false));
    }, [productId]);

    const update = (i, patch) => setUnits((prev) => prev.map((u, idx) => (idx === i ? { ...u, ...patch } : patch.is_default ? { ...u, is_default: false } : u)));
    const add = () => setUnits((prev) => [...prev, { unit_label: '', price: '', pack_size: '', is_default: prev.length === 0 }]);
    const remove = (i) => setUnits((prev) => prev.filter((_, idx) => idx !== i));

    const save = async () => {
        setSaving(true); setError('');
        try {
            await api.put(`/owner/products/${productId}/units`, {
                units: units.map((u) => ({ unit_label: u.unit_label.trim(), price: Number(u.price || 0), pack_size: u.pack_size ? Number(u.pack_size) : null, is_default: u.is_default })),
            });
            alertDialog('Customers will see these units in Create Order.', { title: 'Selling units saved', tone: 'success' });
        } catch (e) {
            const errs = e?.response?.data?.errors;
            setError(errs ? Object.values(errs).flat()[0] : (e?.response?.data?.message || 'Could not save units.'));
        } finally { setSaving(false); }
    };

    return (
        <div className="bg-white rounded-xl border border-gray-200 p-5" data-testid="units-editor">
            <div className="flex items-start gap-3 mb-4">
                <Layers size={18} className="text-[#00A886] mt-0.5" />
                <div className="flex-1">
                    <p className="font-semibold text-gray-900">Selling units</p>
                    <p className="text-xs text-gray-500">Add each unit you sell this product in, with its own price (e.g. Piece TZS 500, Carton TZS 10,000). Leave empty to sell only in the product's unit and price.</p>
                </div>
            </div>
            {loading ? <p className="text-sm text-gray-400">Loading…</p> : (
                <div className="space-y-2">
                    {units.length > 0 && (
                        <div className="grid grid-cols-12 gap-2 text-[11px] font-semibold text-gray-400 uppercase">
                            <div className="col-span-4">Unit</div><div className="col-span-3">Price (TZS)</div><div className="col-span-3">Contains (pieces)</div><div className="col-span-2 text-center">Default</div>
                        </div>
                    )}
                    {units.map((u, i) => (
                        <div key={i} className="grid grid-cols-12 gap-2 items-center">
                            <input className={`${cell} col-span-4`} value={u.unit_label} onChange={(e) => update(i, { unit_label: e.target.value })} placeholder="Piece, Carton, Dozen…" />
                            <input className={`${cell} col-span-3`} type="number" min="0" value={u.price} onChange={(e) => update(i, { price: e.target.value })} placeholder="0" />
                            <input className={`${cell} col-span-3`} type="number" min="1" value={u.pack_size} onChange={(e) => update(i, { pack_size: e.target.value })} placeholder="optional" />
                            <div className="col-span-2 flex items-center justify-center gap-2">
                                <input type="radio" name="default-unit" checked={u.is_default} onChange={() => update(i, { is_default: true })} />
                                <button type="button" onClick={() => remove(i)} className="p-1.5 text-gray-400 hover:text-red-500" aria-label="Remove unit"><Trash2 size={14} /></button>
                            </div>
                        </div>
                    ))}
                    {error && <p className="text-sm text-red-600">{error}</p>}
                    <div className="flex items-center justify-between pt-2">
                        <button type="button" onClick={add} className="inline-flex items-center gap-1 text-xs font-semibold text-[#00A886]"><Plus size={14} /> Add unit</button>
                        <button type="button" onClick={save} disabled={saving || units.some((u) => !u.unit_label.trim() || u.price === '')} className="px-4 py-2 rounded-lg bg-[#00A886] text-white text-xs font-bold disabled:opacity-50">{saving ? 'Saving…' : 'Save units'}</button>
                    </div>
                </div>
            )}
        </div>
    );
}
