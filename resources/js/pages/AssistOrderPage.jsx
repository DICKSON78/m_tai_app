import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Headset, Search, Store, User, CheckCircle2, Info, Minus, Plus, Loader2, MessageSquare } from 'lucide-react';
import api from '../services/api';
import { confirmDialog, alertDialog } from '../services/dialog';

/**
 * Du4Me / Do for Me — assistant side (Req §5–6). Owner or employee of the
 * selling shop prepares a NEW order for a customer who authorises it in their
 * own app and confirms the final items and total.
 */

const input = 'w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#00D4AA]/30 focus:border-[#00D4AA]';
const btnPrimary = 'px-5 py-2.5 rounded-xl bg-[#00D4AA] hover:bg-[#00B894] text-[#0A140C] text-sm font-bold disabled:opacity-50';
const OPEN = ['REQUESTED', 'AUTHORIZED', 'ORDER_DRAFT', 'SUBMITTED', 'CONFIRMING'];
const STATUS = {
    REQUESTED: 'Waiting for approval', AUTHORIZED: 'Authorized', ORDER_DRAFT: 'Preparing order',
    SUBMITTED: 'Waiting for customer to confirm', CONFIRMING: 'Confirming…', CLOSED: 'Order placed', EXPIRED: 'Expired', REVOKED: 'Closed',
};
const money = (n) => `TZS ${Math.round(Number(n || 0)).toLocaleString()}`;
const errMsg = (e, f) => e?.response?.data?.message || f;
const minutesLeft = (iso) => (iso ? Math.max(0, Math.ceil((new Date(iso) - Date.now()) / 60000)) : null);

function Pill({ status }) {
    const cls = status === 'CLOSED' ? 'bg-teal-50 text-[#00A886]' : OPEN.includes(status) ? 'bg-amber-50 text-amber-700' : 'bg-gray-100 text-gray-500';
    return <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${cls}`}>{STATUS[status] || status}</span>;
}

export default function AssistOrderPage() {
    const [params] = useSearchParams();
    const [shops, setShops] = useState([]);
    const [shopId, setShopId] = useState('');
    const [code, setCode] = useState('');
    const [preview, setPreview] = useState(null);
    const [session, setSession] = useState(null);
    const [recent, setRecent] = useState([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const loadRecent = useCallback(() => api.get('/assisted-sessions').then((r) => setRecent(r.data?.data || [])).catch(() => {}), []);

    useEffect(() => {
        api.get('/assisted-sessions/shops').then((r) => {
            const list = r.data?.data || [];
            setShops(list);
            if (list.length) setShopId(list[0].id);
        }).catch(() => {});
        loadRecent();
    }, [loadRecent]);

    useEffect(() => {
        const id = params.get('session');
        if (id) api.get(`/assisted-sessions/${id}`).then((r) => setSession(r.data?.data)).catch(() => {});
    }, [params]);

    const ref = useRef(session);
    ref.current = session;
    useEffect(() => {
        if (!session || !['REQUESTED', 'SUBMITTED', 'CONFIRMING'].includes(session.status)) return undefined;
        const t = setInterval(() => {
            if (!ref.current) return;
            api.get(`/assisted-sessions/${ref.current.id}`).then((r) => setSession(r.data?.data || ref.current)).catch(() => {});
        }, 5000);
        return () => clearInterval(t);
    }, [session?.id, session?.status]);

    const find = async (e) => {
        e.preventDefault();
        setBusy(true); setError(''); setPreview(null);
        try {
            const r = await api.post('/assisted-sessions/lookup', { business_id: shopId, code: code.trim() });
            setPreview(r.data?.data);
        } catch (err) {
            setError(errMsg(err, 'Check the Customer ID or Shop ID.'));
        } finally { setBusy(false); }
    };

    const request = async () => {
        setBusy(true); setError('');
        try {
            const r = await api.post('/assisted-sessions', { business_id: shopId, code: code.trim() });
            setSession(r.data?.data); setPreview(null); setCode(''); loadRecent();
        } catch (err) {
            setError(errMsg(err, 'Could not send the request.'));
        } finally { setBusy(false); }
    };

    const done = () => { setSession(null); loadRecent(); };

    return (
        <div className="max-w-3xl mx-auto space-y-4">
            <div>
                <h1 className="text-2xl font-black text-gray-700">Du4Me</h1>
                <p className="text-sm text-gray-500">Prepare a new order for a customer who called or sent a WhatsApp message.</p>
            </div>

            {!session ? (
                <>
                    <div className="flex gap-3 p-4 rounded-2xl bg-teal-50 text-sm text-gray-700">
                        <Headset className="w-5 h-5 text-[#00A886] shrink-0" />
                        Du4Me is not a login. The customer approves this one order in their own M-TAI account, then confirms the final items and total. You never see their orders, history or balances.
                    </div>
                    <form onSubmit={find} className="card space-y-3">
                        {shops.length > 1 && (
                            <div>
                                <label className="form-label">Selling shop</label>
                                <select className={input} value={shopId} onChange={(e) => { setShopId(Number(e.target.value)); setPreview(null); }}>
                                    {shops.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                                </select>
                            </div>
                        )}
                        {shops.length === 0 && <p className="text-sm text-gray-500">Du4Me is available to staff of an active shop.</p>}
                        <label className="form-label">Customer ID or Shop ID</label>
                        <div className="flex gap-2">
                            <input className={input} value={code} onChange={(e) => { setCode(e.target.value); setPreview(null); }} placeholder="e.g. CTVK-000123" data-testid="du4me-code" />
                            <button className={btnPrimary} disabled={busy || !code.trim() || !shopId}><Search className="w-4 h-4" /></button>
                        </div>
                        {error && <p className="text-sm text-red-600">{error}</p>}
                        {preview && (
                            <div className="border border-gray-100 rounded-xl p-4" data-testid="du4me-preview">
                                <div className="flex items-center gap-3">
                                    <span className="w-10 h-10 rounded-full bg-teal-50 flex items-center justify-center">
                                        {preview.kind === 'shop' ? <Store className="w-5 h-5 text-[#00A886]" /> : <User className="w-5 h-5 text-[#00A886]" />}
                                    </span>
                                    <div>
                                        <p className="font-semibold text-gray-700">{preview.name}</p>
                                        <p className="text-xs text-gray-500">{[preview.shop, preview.city].filter(Boolean).join(' · ') || 'M-TAI customer'}</p>
                                    </div>
                                </div>
                                <p className="text-xs text-gray-500 mt-3">Confirm with the customer that this is them before sending the request.</p>
                                <button type="button" onClick={request} disabled={busy} className={`${btnPrimary} w-full mt-3`}>Send authorization request</button>
                            </div>
                        )}
                    </form>
                    {recent.length > 0 && (
                        <div className="card">
                            <h3 className="font-bold text-gray-700 mb-2">Recent</h3>
                            <ul className="divide-y divide-gray-100">
                                {recent.map((s) => (
                                    <li key={s.id} className="py-2.5 flex items-center gap-3 cursor-pointer" onClick={() => setSession(s)}>
                                        <div className="flex-1">
                                            <p className="text-sm font-semibold text-gray-700">{s.customer?.name}</p>
                                            <p className="text-xs text-gray-500">{s.shop?.name} · {new Date(s.created_at).toLocaleString()}</p>
                                        </div>
                                        {s.total != null && <span className="text-sm text-gray-600">{money(s.total)}</span>}
                                        <Pill status={s.status} />
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </>
            ) : (
                <SessionPanel session={session} setSession={setSession} onDone={done} />
            )}
        </div>
    );
}

function Summary({ session }) {
    return (
        <div className="card">
            <h3 className="font-bold text-gray-700 mb-2">Order</h3>
            {session.items.map((l, i) => (
                <div key={i} className="flex justify-between text-sm py-1">
                    <span className="text-gray-700">{l.quantity} × {l.name}{l.unit_label ? ` (${l.unit_label})` : ''}</span>
                    <span>{money(l.line_total)}</span>
                </div>
            ))}
            <div className="flex justify-between border-t border-gray-100 mt-2 pt-2 font-bold text-gray-700">
                <span>Total</span><span>{money(session.total)}</span>
            </div>
        </div>
    );
}

function SessionPanel({ session, setSession, onDone }) {
    const [otp, setOtp] = useState('');
    const [busy, setBusy] = useState(false);

    const act = async (fn, fail) => {
        setBusy(true);
        try {
            const r = await fn();
            if (r?.data?.data) setSession(r.data.data);
            return r;
        } catch (e) {
            alertDialog(errMsg(e, 'Please try again.'), { title: fail, tone: 'error' });
            return null;
        } finally { setBusy(false); }
    };

    const cancel = async () => {
        if (!(await confirmDialog('The customer will need to authorize again for a new order.', { title: 'Close this Du4Me session?', confirmText: 'Close session', danger: true }))) return;
        await act(() => api.post(`/assisted-sessions/${session.id}/cancel`), 'Could not close');
        onDone();
    };

    const header = (
        <div className="card flex items-center gap-3">
            <span className="w-10 h-10 rounded-full bg-teal-50 flex items-center justify-center">
                {session.customer?.kind === 'shop' ? <Store className="w-5 h-5 text-[#00A886]" /> : <User className="w-5 h-5 text-[#00A886]" />}
            </span>
            <div className="flex-1">
                <p className="font-semibold text-gray-700">{session.customer?.name}</p>
                <p className="text-xs text-gray-500">{[session.customer?.city, session.shop?.name].filter(Boolean).join(' · ')}</p>
            </div>
            <Pill status={session.status} />
        </div>
    );
    const cancelLink = <button onClick={cancel} className="block mx-auto text-sm font-semibold text-red-600">Close session</button>;

    if (session.status === 'REQUESTED') {
        const left = minutesLeft(session.code_expires_at);
        return (
            <>
                {header}
                <div className="card text-center space-y-3">
                    <Loader2 className="w-6 h-6 mx-auto animate-spin text-[#00A886]" />
                    <p className="font-bold text-gray-700">Waiting for the customer to approve</p>
                    <p className="text-sm text-gray-500">They can tap Approve in their M-TAI account, or read you the 6-digit code shown there.{left != null ? ` Code valid for ${left} min.` : ''}</p>
                    <input className={`${input} text-center text-2xl tracking-[0.5em] font-bold max-w-xs mx-auto`} value={otp} maxLength={6}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••••" data-testid="du4me-otp" />
                    <div>
                        <button className={btnPrimary} disabled={busy || otp.length !== 6}
                            onClick={() => act(() => api.post(`/assisted-sessions/${session.id}/verify`, { code: otp }), 'Code not accepted').then(() => setOtp(''))}>
                            Verify code
                        </button>
                    </div>
                </div>
                {cancelLink}
            </>
        );
    }

    if (session.status === 'AUTHORIZED' || session.status === 'ORDER_DRAFT') {
        return (<>{header}<DraftEditor session={session} busy={busy} act={act} />{cancelLink}</>);
    }

    if (session.status === 'SUBMITTED' || session.status === 'CONFIRMING') {
        return (
            <>
                {header}
                <Summary session={session} />
                <div className="card text-center text-sm text-gray-500">
                    <Loader2 className="w-5 h-5 mx-auto animate-spin text-[#00A886] mb-2" />
                    Sent. The customer reviews the items and total in their account. Nothing is ordered until they confirm.
                </div>
                {cancelLink}
            </>
        );
    }

    const placed = session.status === 'CLOSED';
    return (
        <>
            {header}
            {placed && <Summary session={session} />}
            <div className="card text-center space-y-2" data-testid="du4me-final">
                {placed ? <CheckCircle2 className="w-10 h-10 mx-auto text-[#00A886]" /> : <Info className="w-10 h-10 mx-auto text-gray-400" />}
                <p className="font-bold text-gray-700">{placed ? 'Order placed' : STATUS[session.status]}</p>
                <p className="text-sm text-gray-500">
                    {placed ? 'The customer confirmed. Your Du4Me access has ended; the order now follows the normal shop workflow.'
                        : 'This session is closed. A new order needs a new authorization from the customer.'}
                </p>
                <button className={btnPrimary} onClick={onDone}>Start a new Du4Me</button>
            </div>
        </>
    );
}

function DraftEditor({ session, busy, act }) {
    const [products, setProducts] = useState([]);
    const [search, setSearch] = useState('');
    const [picks, setPicks] = useState({});
    const [payment, setPayment] = useState(session.payment_method || 'cash');
    const [address, setAddress] = useState(session.delivery_address || '');
    const [notes, setNotes] = useState(session.notes || '');

    useEffect(() => {
        const t = setTimeout(() => {
            api.get(`/public/shops/${session.shop.id}/products`, { params: { search: search || undefined, per_page: 50 } }).then((r) => {
                const list = r.data?.data || [];
                setProducts(list);
                setPicks((cur) => {
                    if (Object.keys(cur).length || !session.items?.length) return cur;
                    const next = {};
                    session.items.forEach((l) => {
                        const p = list.find((x) => x.id === l.product_id) || { id: l.product_id, name: l.name, selling_price: l.unit_price };
                        next[l.product_id] = { product: p, unitId: l.product_unit_id ?? null, qty: l.quantity };
                    });
                    return next;
                });
            }).catch(() => setProducts([]));
        }, 300);
        return () => clearTimeout(t);
    }, [search, session.shop.id]);

    const defaultUnit = (p) => p.units?.find((u) => u.is_default)?.id ?? p.units?.[0]?.id ?? null;
    const priceOf = (p, unitId) => {
        const u = p.units?.find((x) => x.id === unitId) ?? p.units?.find((x) => x.is_default) ?? p.units?.[0];
        return Number(u ? u.price : p.selling_price);
    };
    const setQty = (p, qty) => setPicks((cur) => {
        const next = { ...cur };
        if (qty <= 0) delete next[p.id];
        else next[p.id] = { product: p, unitId: cur[p.id]?.unitId ?? defaultUnit(p), qty };
        return next;
    });
    const list = Object.values(picks);
    const total = useMemo(() => list.reduce((s, x) => s + priceOf(x.product, x.unitId) * x.qty, 0), [picks]);
    const left = minutesLeft(session.expires_at);

    const send = async () => {
        const items = list.map((x) => ({ product_id: x.product.id, product_unit_id: x.unitId, quantity: x.qty }));
        const saved = await act(() => api.put(`/assisted-sessions/${session.id}/draft`, {
            items, payment_method: payment, delivery_address: address || null, notes: notes || null,
        }), 'Could not save the order');
        if (saved) await act(() => api.post(`/assisted-sessions/${session.id}/submit`), 'Could not send to customer');
    };

    return (
        <div className="space-y-3">
            {session.customer_note && (
                <div className="flex gap-2 p-3 rounded-xl bg-amber-50 text-amber-800 text-sm">
                    <MessageSquare className="w-4 h-4 mt-0.5" /> Customer asked: {session.customer_note}
                </div>
            )}
            {left != null && <p className="text-xs text-gray-500">Authorized · {left} min left to prepare this order</p>}
            <div className="card space-y-2">
                <input className={input} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={`Search ${session.shop.name} products`} />
                <ul className="divide-y divide-gray-100 max-h-[420px] overflow-y-auto">
                    {products.map((p) => {
                        const pick = picks[p.id];
                        return (
                            <li key={p.id} className="py-2.5 flex items-center gap-3" data-testid="du4me-product">
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-semibold text-gray-700 truncate">{p.name}</p>
                                    <p className="text-xs text-[#00A886]">{money(priceOf(p, pick?.unitId ?? null))}{!p.units?.length && p.unit ? ` / ${p.unit}` : ''}</p>
                                </div>
                                {p.units?.length > 1 && (
                                    <select className="text-xs border border-gray-200 rounded-lg px-2 py-1" value={pick?.unitId ?? defaultUnit(p) ?? ''}
                                        onChange={(e) => setPicks((cur) => ({ ...cur, [p.id]: { product: p, unitId: Number(e.target.value), qty: cur[p.id]?.qty ?? 1 } }))}>
                                        {p.units.map((u) => <option key={u.id} value={u.id}>{u.unit_label}</option>)}
                                    </select>
                                )}
                                <div className="flex items-center gap-2">
                                    <button type="button" className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center" onClick={() => setQty(p, (pick?.qty ?? 0) - 1)}><Minus className="w-4 h-4" /></button>
                                    <span className="w-6 text-center font-bold text-gray-700">{pick?.qty ?? 0}</span>
                                    <button type="button" className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center" onClick={() => setQty(p, (pick?.qty ?? 0) + 1)} data-testid="du4me-add"><Plus className="w-4 h-4" /></button>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            </div>
            <div className="card grid sm:grid-cols-2 gap-3">
                <div>
                    <label className="form-label">Payment</label>
                    <select className={input} value={payment} onChange={(e) => setPayment(e.target.value)}>
                        <option value="cash">Cash</option>
                        <option value="mobile_money">Mobile money</option>
                        <option value="bank_transfer">Bank transfer</option>
                    </select>
                </div>
                <div>
                    <label className="form-label">Delivery address (optional)</label>
                    <input className={input} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, area, city" />
                </div>
                <div className="sm:col-span-2">
                    <label className="form-label">Notes (optional)</label>
                    <textarea className={input} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. order received on WhatsApp" />
                </div>
            </div>
            <div className="card flex items-center justify-between gap-3">
                <div>
                    <p className="text-xs text-gray-500">{list.length} item{list.length === 1 ? '' : 's'}</p>
                    <p className="text-lg font-black text-gray-700">{money(total)}</p>
                </div>
                <button className={btnPrimary} disabled={!list.length || busy} onClick={send} data-testid="du4me-submit">Send to customer to confirm</button>
            </div>
        </div>
    );
}
