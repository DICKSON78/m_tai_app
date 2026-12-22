import React, { useEffect, useState } from 'react';
import api from '../../services/api';
import { VehicleIcon, tzs } from './VehicleQuoteList';

/** Admin: delivery fares per vehicle (base fare + price per km). Changes apply to new quotes. */
export default function DeliveryRatesPanel() {
    const [rows, setRows] = useState([]);
    const [saving, setSaving] = useState(null);
    const [msg, setMsg] = useState('');

    useEffect(() => {
        api.get('/admin/delivery-rates').then((r) => setRows(r.data?.data || [])).catch(() => setRows([]));
    }, []);

    const set = (id, k, v) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, [k]: v } : r)));

    const save = async (r) => {
        setSaving(r.id); setMsg('');
        try {
            await api.put(`/admin/delivery-rates/${r.id}`, { base_fare: Number(r.base_fare), per_km: Number(r.per_km), is_active: !!r.is_active });
            setMsg(`${r.label} saved.`);
        } catch (e) { setMsg(e?.response?.data?.message || 'Could not save.'); }
        finally { setSaving(null); }
    };

    if (!rows.length) return null;

    return (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5" data-testid="delivery-rates">
            <div className="flex items-center justify-between mb-1">
                <h3 className="text-sm font-semibold text-gray-900">Delivery fares</h3>
                {msg && <span className="text-xs text-[#00A886]">{msg}</span>}
            </div>
            <p className="text-xs text-gray-500 mb-4">Fare = base fare + price per km (road distance), rounded up to 100 TZS. Example for 5 km shown on the right.</p>
            <div className="space-y-2">
                {rows.map((r) => (
                    <div key={r.id} className="grid grid-cols-12 gap-2 items-center">
                        <div className="col-span-12 sm:col-span-3 flex items-center gap-2">
                            <span className="w-8 h-8 rounded-lg bg-[#00D4AA]/10 text-[#00A886] flex items-center justify-center"><VehicleIcon type={r.vehicle_type} className="w-4 h-4" /></span>
                            <span className="text-sm font-semibold text-gray-700">{r.label}</span>
                        </div>
                        <label className="col-span-4 sm:col-span-2 text-xs text-gray-500">Base
                            <input type="number" min="0" value={r.base_fare} onChange={(e) => set(r.id, 'base_fare', e.target.value)} className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm text-gray-800" />
                        </label>
                        <label className="col-span-4 sm:col-span-2 text-xs text-gray-500">Per km
                            <input type="number" min="0" value={r.per_km} onChange={(e) => set(r.id, 'per_km', e.target.value)} className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm text-gray-800" />
                        </label>
                        <label className="col-span-4 sm:col-span-2 flex items-center gap-2 text-xs text-gray-500 mt-4">
                            <input type="checkbox" checked={!!r.is_active} onChange={(e) => set(r.id, 'is_active', e.target.checked)} /> Active
                        </label>
                        <span className="col-span-6 sm:col-span-2 text-xs text-gray-500 mt-4">5 km ≈ {tzs(Math.ceil((Number(r.base_fare) + Number(r.per_km) * 5) / 100) * 100)}</span>
                        <button onClick={() => save(r)} disabled={saving === r.id} className="col-span-6 sm:col-span-1 mt-4 py-1.5 rounded-lg bg-[#00D4AA] text-[#0A140C] text-xs font-bold disabled:opacity-50">{saving === r.id ? '…' : 'Save'}</button>
                    </div>
                ))}
            </div>
        </div>
    );
}
