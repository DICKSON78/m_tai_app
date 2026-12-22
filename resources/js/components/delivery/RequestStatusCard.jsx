import React, { useCallback, useEffect, useRef, useState } from 'react';
import api from '../../services/api';
import { tzs, VehicleIcon } from './VehicleQuoteList';

/**
 * Uber-style request status for the receiver side (customer or shop), same as the app:
 * "finding a driver" with cancel, then the driver, then a star rating after delivery.
 */
export default function RequestStatusCard({ deliveryId, onChanged }) {
    const [data, setData] = useState(null);
    const [stars, setStars] = useState(0);
    const [comment, setComment] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [, tick] = useState(0);
    const last = useRef(null);

    const load = useCallback(async () => {
        try {
            const res = await api.get(`/deliveries/${deliveryId}/tracking`);
            setData(res.data);
            if (last.current && last.current !== res.data.status) onChanged?.();
            last.current = res.data.status;
        } catch { /* keep the last state */ }
    }, [deliveryId, onChanged]);

    useEffect(() => { load(); }, [load]);
    const done = data && ['delivered', 'cancelled'].includes(data.status);
    const pollMs = (data?.poll_seconds ?? 15) * 1000;
    useEffect(() => {
        if (done) return undefined;
        const t = setInterval(load, pollMs);
        const c = setInterval(() => tick((n) => n + 1), 1000);
        return () => { clearInterval(t); clearInterval(c); };
    }, [load, pollMs, done]);

    if (!data) return null;

    const cancel = async () => {
        if (!window.confirm(data.searching ? 'Cancel this request? We will stop looking for a driver.' : 'Cancel before pickup? The driver will be told.')) return;
        setBusy(true); setError('');
        try { await api.post(`/deliveries/${deliveryId}/cancel`); await load(); onChanged?.(); }
        catch (e) { setError(e?.response?.data?.message || 'Could not cancel.'); }
        finally { setBusy(false); }
    };

    const rate = async () => {
        setBusy(true); setError('');
        try { await api.post(`/deliveries/${deliveryId}/rate`, { rating: stars, comment: comment.trim() || undefined }); await load(); }
        catch (e) { setError(e?.response?.data?.message || 'Could not save the rating.'); }
        finally { setBusy(false); }
    };

    const meta = [data.fare != null ? tzs(data.fare) : null, data.trip_km != null ? `${data.trip_km} km` : null].filter(Boolean).join(' · ');
    const card = 'bg-white rounded-2xl border border-gray-100 shadow-sm p-5';

    if (data.searching) {
        const left = data.offer_expires_at ? Math.max(0, Math.round((new Date(data.offer_expires_at).getTime() - Date.now()) / 1000)) : null;
        return (
            <div className={`${card} text-center`} data-testid="request-searching">
                <div className="relative w-24 h-24 mx-auto mb-3">
                    <span className="absolute inset-0 rounded-full bg-[#00D4AA]/40 animate-ping" />
                    <span className="absolute inset-3 rounded-full bg-[#00D4AA]/30 animate-ping [animation-delay:600ms]" />
                    <span className="absolute inset-5 rounded-full bg-[#0A5C4A] text-white flex items-center justify-center"><VehicleIcon type={data.vehicle_type} className="w-7 h-7" /></span>
                </div>
                <p className="text-lg font-bold text-gray-700">Finding a driver…</p>
                <p className="text-sm text-gray-500 mt-1">
                    {data.offered_to_driver ? `Asking the nearest driver${left != null ? ` · ${left}s to answer` : ''}` : 'No driver free nearby yet — we keep looking and send it to the first one.'}
                </p>
                {meta && <p className="text-base font-semibold text-[#00A886] mt-2">{meta}</p>}
                {data.can_cancel && <button onClick={cancel} disabled={busy} data-testid="request-cancel" className="mt-4 w-full py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50">Cancel request</button>}
                {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
            </div>
        );
    }

    if (data.status === 'cancelled') return <div className={`${card} text-sm text-gray-500`} data-testid="request-cancelled">This delivery was cancelled.</div>;

    if (data.status === 'delivered') {
        if (data.rating) return <div className={`${card} text-sm text-gray-600`} data-testid="request-rated">★ You rated {data.transporter?.full_name || 'the driver'} {data.rating}/5 — thank you.</div>;
        if (!data.can_rate) return null;
        return (
            <div className={`${card} text-center`} data-testid="request-rate">
                <p className="text-lg font-bold text-gray-700">How was your driver?</p>
                {data.transporter && <p className="text-sm text-gray-500">{data.transporter.full_name}{data.transporter.plate_number ? ` · ${data.transporter.plate_number}` : ''}</p>}
                <div className="flex justify-center gap-1 my-3">
                    {[1, 2, 3, 4, 5].map((n) => (
                        <button key={n} type="button" onClick={() => setStars(n)} data-testid={`star-${n}`} className={`text-3xl leading-none ${n <= stars ? 'text-amber-400' : 'text-gray-300'}`}>★</button>
                    ))}
                </div>
                <input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Add a comment (optional)" className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm mb-3 outline-none focus:border-[#00D4AA]" />
                <button onClick={rate} disabled={!stars || busy} data-testid="rate-submit" className="w-full py-2.5 rounded-xl bg-[#00D4AA] text-[#0A140C] text-sm font-bold disabled:opacity-50">Submit rating</button>
                {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
            </div>
        );
    }

    const t = data.transporter;
    return (
        <div className={card} data-testid="request-driver-found">
            <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-full bg-[#00D4AA]/10 text-[#00A886] flex items-center justify-center"><VehicleIcon type={t?.vehicle_type || data.vehicle_type} /></span>
                <div className="flex-1 min-w-0">
                    <p className="font-bold text-gray-700">{data.status === 'accepted' ? 'Driver is coming to pick up' : 'Your goods are on the way'}</p>
                    <p className="text-sm text-gray-500 truncate">{[t?.full_name, t?.plate_number, t?.rating ? `${Number(t.rating).toFixed(1)}★` : null].filter(Boolean).join(' · ')}</p>
                </div>
                {data.fare != null && <span className="text-sm font-bold text-[#00A886]">{tzs(data.fare)}</span>}
            </div>
            {data.can_cancel && <button onClick={cancel} disabled={busy} data-testid="request-cancel" className="mt-3 text-sm font-semibold text-red-500">Cancel before pickup</button>}
            {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
        </div>
    );
}
