import React, { useCallback, useEffect, useState } from 'react';
import { Laptop, Smartphone, LogOut } from 'lucide-react';
import api from '../services/api';
import { confirmDialog, alertDialog } from '../services/dialog';

/** Req §4: where am I signed in? Sign out a lost or shared device remotely. */
export default function DevicesCard() {
    const [rows, setRows] = useState([]);
    const [busy, setBusy] = useState(false);

    const load = useCallback(() => {
        api.get('/sessions').then((r) => setRows(r.data?.data ?? [])).catch(() => setRows([]));
    }, []);
    useEffect(load, [load]);

    const revoke = async (s) => {
        if (!(await confirmDialog(`${s.device} will need to sign in again.`, { title: 'Sign out this device?', confirmText: 'Sign out', danger: true }))) return;
        try {
            await api.delete(`/sessions/${s.id}`);
            load();
        } catch (e) {
            alertDialog(e?.response?.data?.message || 'Could not sign out the device.', { tone: 'error' });
        }
    };

    const revokeOthers = async () => {
        if (!(await confirmDialog('Only this device stays signed in.', { title: 'Sign out all other devices?', confirmText: 'Sign out others', danger: true }))) return;
        setBusy(true);
        try {
            const r = await api.delete('/sessions/others');
            alertDialog(r.data?.message, { title: 'Done', tone: 'success' });
            load();
        } finally {
            setBusy(false);
        }
    };

    const others = rows.filter((r) => !r.current).length;

    return (
        <div className="card mt-4" data-testid="devices-card">
            <div className="flex items-center justify-between mb-4">
                <div>
                    <h3 className="text-lg font-bold text-gray-700">Devices</h3>
                    <p className="text-sm text-gray-500">Where your account is signed in</p>
                </div>
                {others > 0 && (
                    <button onClick={revokeOthers} disabled={busy} className="text-sm font-semibold text-red-600 hover:text-red-700 disabled:opacity-50">
                        Sign out all other devices
                    </button>
                )}
            </div>
            <ul className="divide-y divide-gray-100">
                {rows.map((s) => {
                    const Icon = /web|browser/i.test(s.device) ? Laptop : Smartphone;
                    const when = s.last_used_at || s.created_at;
                    return (
                        <li key={s.id} className="flex items-center gap-3 py-3">
                            <span className="w-10 h-10 rounded-full bg-teal-50 flex items-center justify-center">
                                <Icon className="w-5 h-5 text-[#00A886]" />
                            </span>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-semibold text-gray-700 truncate">{s.device}</p>
                                <p className="text-xs text-gray-500">
                                    {s.current ? 'This device · ' : ''}
                                    {s.guest_device ? 'Guest device · ' : ''}
                                    {when ? `Active ${new Date(when).toLocaleString()}` : ''}
                                </p>
                            </div>
                            {!s.current && (
                                <button onClick={() => revoke(s)} className="flex items-center gap-1 text-sm font-semibold text-red-600 hover:text-red-700">
                                    <LogOut className="w-4 h-4" /> Sign out
                                </button>
                            )}
                        </li>
                    );
                })}
                {rows.length === 0 && <li className="py-3 text-sm text-gray-400">No devices found.</li>}
            </ul>
        </div>
    );
}
