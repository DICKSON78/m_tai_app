import React, { useCallback, useEffect, useState } from 'react';
import { Store, Headset } from 'lucide-react';
import api from '../services/api';
import { confirmDialog, alertDialog } from '../services/dialog';

/** Du4Me — account-holder side: approve a shop's request, then confirm or send back the order. */

const money = (n) => `TZS ${Math.round(Number(n || 0)).toLocaleString()}`;
const PAYMENT = { cash: 'Cash', mobile_money: 'Mobile money', bank_transfer: 'Bank transfer', card: 'Card', other: 'Other' };
const CLOSED = {
    order_confirmed: 'Order placed', customer_declined: 'Declined', assistant_cancelled: 'Cancelled by the shop',
    expired: 'Expired', replaced: 'Replaced by a newer request', too_many_attempts: 'Locked after wrong codes',
};
const OPEN = ['REQUESTED', 'AUTHORIZED', 'ORDER_DRAFT', 'SUBMITTED', 'CONFIRMING'];
const btnPrimary = 'flex-1 px-5 py-2.5 rounded-xl bg-[#00D4AA] hover:bg-[#00B894] text-[#0A140C] text-sm font-bold';
const btnGhost = 'flex-1 px-5 py-2.5 rounded-xl border border-gray-200 text-gray-600 text-sm font-semibold hover:bg-gray-50';

export default function AssistRequestsPage() {
    const [rows, setRows] = useState([]);
    const [notes, setNotes] = useState({});

    const load = useCallback(() => api.get('/assisted-sessions/incoming').then((r) => setRows(r.data?.data || [])).catch(() => setRows([])), []);
    useEffect(() => {
        load();
        const t = setInterval(load, 10000);
        return () => clearInterval(t);
    }, [load]);

    const post = async (id, action, body, title) => {
        try {
            const r = await api.post(`/assisted-sessions/${id}/${action}`, body);
            if (title) alertDialog(r.data?.message, { title, tone: 'success' });
        } catch (e) {
            alertDialog(e?.response?.data?.message || 'Please try again.', { title: 'Something went wrong', tone: 'error' });
        }
        load();
    };

    const open = rows.filter((r) => OPEN.includes(r.status));
    const past = rows.filter((r) => !OPEN.includes(r.status));

    return (
        <div className="max-w-3xl mx-auto space-y-4">
            <div>
                <h1 className="text-2xl font-black text-gray-700">Du4Me requests</h1>
                <p className="text-sm text-gray-500">Shops that offer to prepare an order for you. Nothing is ordered until you confirm.</p>
            </div>

            {rows.length === 0 && (
                <div className="card text-center py-10 text-gray-500">
                    <Headset className="w-10 h-10 mx-auto text-gray-300 mb-2" />
                    When a shop offers to prepare an order for you, it appears here for your approval.
                </div>
            )}

            {open.map((s) => (
                <div key={s.id} className="card space-y-3" data-testid="assist-request">
                    <div className="flex items-center gap-3">
                        <span className="w-10 h-10 rounded-full bg-teal-50 flex items-center justify-center"><Store className="w-5 h-5 text-[#00A886]" /></span>
                        <div>
                            <p className="font-semibold text-gray-700">{s.shop.name}</p>
                            <p className="text-xs text-gray-500">{s.assistant.name} · {new Date(s.created_at).toLocaleString()}</p>
                        </div>
                    </div>

                    {s.status === 'REQUESTED' && (
                        <>
                            <p className="text-sm text-gray-600">
                                {s.assistant.name} wants to prepare a new order for you at {s.shop.name}. They will not see your orders, history, profile or balances, and nothing is ordered until you confirm the final items and total.
                            </p>
                            {s.code && (
                                <div className="text-center rounded-xl bg-teal-50 p-4">
                                    <p className="text-xs text-gray-600">If they ask, read them this code</p>
                                    <p className="text-3xl font-black tracking-[0.4em] text-gray-800 my-1" data-testid="assist-code">{s.code}</p>
                                    <p className="text-xs text-gray-500">Only share it with someone you are talking to now.</p>
                                </div>
                            )}
                            <div className="flex gap-3">
                                <button className={btnGhost} onClick={async () => {
                                    if (await confirmDialog(`${s.shop.name} will not be able to prepare this order.`, { title: 'Decline this request?', confirmText: 'Decline', danger: true })) post(s.id, 'decline');
                                }}>Decline</button>
                                <button className={btnPrimary} onClick={() => post(s.id, 'approve', undefined, 'Approved')} data-testid="assist-approve">Approve</button>
                            </div>
                        </>
                    )}

                    {(s.status === 'AUTHORIZED' || s.status === 'ORDER_DRAFT') && (
                        <p className="text-sm text-gray-600">Approved. {s.assistant.name} is preparing your order. You will be asked to confirm it.</p>
                    )}

                    {(s.status === 'SUBMITTED' || s.status === 'CONFIRMING') && (
                        <>
                            <p className="font-bold text-gray-700">Please confirm your order</p>
                            {s.items.map((l, i) => (
                                <div key={i} className="flex justify-between text-sm">
                                    <span className="text-gray-700">{l.quantity} × {l.name}{l.unit_label ? ` (${l.unit_label})` : ''}</span>
                                    <span>{money(l.line_total)}</span>
                                </div>
                            ))}
                            <div className="flex justify-between border-t border-gray-100 pt-2 font-bold text-gray-700">
                                <span>Total</span><span>{money(s.total)}</span>
                            </div>
                            <p className="text-xs text-gray-500">
                                Payment: {PAYMENT[s.payment_method || 'cash'] || s.payment_method}{s.delivery_address ? ` · Deliver to ${s.delivery_address}` : ''}
                            </p>
                            <input className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm" placeholder="Need a change? Write it here and send it back"
                                value={notes[s.id] || ''} onChange={(e) => setNotes((n) => ({ ...n, [s.id]: e.target.value }))} />
                            <div className="flex gap-3">
                                <button className={btnGhost} onClick={() => post(s.id, 'send-back', { note: notes[s.id] || null }, 'Sent back')}>Send back</button>
                                <button className={btnPrimary} data-testid="assist-confirm" onClick={async () => {
                                    if (await confirmDialog(`${money(s.total)} at ${s.shop.name}.`, { title: 'Place this order?', confirmText: 'Place order' })) post(s.id, 'confirm', undefined, 'Order placed');
                                }}>Confirm order</button>
                            </div>
                        </>
                    )}
                </div>
            ))}

            {past.length > 0 && (
                <div className="card">
                    <h3 className="font-bold text-gray-700 mb-2">Earlier</h3>
                    <ul className="divide-y divide-gray-100">
                        {past.map((s) => (
                            <li key={s.id} className="py-2.5 flex items-center justify-between">
                                <div>
                                    <p className="text-sm font-semibold text-gray-700">{s.shop.name}</p>
                                    <p className="text-xs text-gray-500">{s.assistant.name} · {CLOSED[s.close_reason] || s.status}</p>
                                </div>
                                {s.total != null && <span className="text-sm text-gray-600">{money(s.total)}</span>}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}
