import { confirmDialog } from '../../services/dialog';
import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck, ShieldCheck, Star, Truck } from 'lucide-react';
import api from '../../services/api';
import { dateTime, errorMessage, money } from './transport';
import LiveTrackingMap from './LiveTrackingMap';

/**
 * Receiver actions for one delivery (customer, personal shopper or shop owner):
 *  - D-09: choose the transporter. M-TAI only suggests; no hidden reassignment.
 *  - Transport §7: inspect, then reveal the Delivery Completion Code.
 *  - §6: verify or dispute the initial loading cost.
 */
export default function ReceiverDeliveryPanel({ delivery, onChanged, onReportIncident }) {
    const [options, setOptions] = useState(null);
    const [picking, setPicking] = useState(false);
    const [busy, setBusy] = useState('');
    const [revealed, setRevealed] = useState(false);
    const [reason, setReason] = useState('');
    const [error, setError] = useState('');
    const status = delivery.status;

    const loadOptions = useCallback(async () => {
        try {
            const res = await api.get(`/deliveries/${delivery.id}/transporters`);
            setOptions(res.data?.data || []);
        } catch (e) {
            setOptions([]);
            setError(errorMessage(e, 'Could not load transporters.'));
        }
    }, [delivery.id]);

    useEffect(() => {
        if (picking && options === null) loadOptions();
    }, [picking, options, loadOptions]);

    const run = async (key, fn) => {
        setBusy(key);
        setError('');
        try {
            await fn();
            await onChanged?.();
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setBusy('');
        }
    };

    const choose = async (t) => {
        const ok = await confirmDialog('They must accept the load before pickup.', {
            title: `Offer this load to ${t.full_name}?`,
            confirmText: 'Offer load',
            details: [
                { label: 'Vehicle', value: [t.vehicle_type, t.plate_number].filter(Boolean).join(' · ') || '—' },
                ...(t.distance_km != null ? [{ label: 'Distance', value: `${t.distance_km} km away` }] : []),
            ],
        });
        if (!ok) return;
        run(`pick-${t.id}`, async () => {
            await api.post(`/deliveries/${delivery.id}/select-transporter`, { transporter_id: t.id });
            setPicking(false);
            setOptions(null);
        });
    };

    const issueCode = async () => {
        if (!(await confirmDialog('Have you inspected the goods? Sharing the code confirms you received them.'))) return;
        run('code', async () => {
            await api.post(`/deliveries/${delivery.id}/completion-code`);
            setRevealed(true);
        });
    };

    const btn = 'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50';

    return (
        <div className="mt-4 border-t border-gray-100 pt-3 space-y-3">
            {status === 'pending' && (
                <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                        <p className="text-xs text-gray-500">
                            {delivery.transporter_id ? 'Waiting for the offered transporter to accept.' : 'No transporter yet.'} You choose; M-TAI only suggests.
                        </p>
                        <button data-testid={`choose-transporter-${delivery.id}`} onClick={() => setPicking((p) => !p)} className={`${btn} text-[#00A886] border border-[#00D4AA] hover:bg-[#E6FBF6] shrink-0`}>
                            {picking ? 'Close' : 'Choose transporter'}
                        </button>
                    </div>
                    {picking && (
                        <div className="rounded-xl border border-gray-100 divide-y divide-gray-50">
                            {options === null ? (
                                <p className="p-3 text-xs text-gray-400">Loading…</p>
                            ) : options.length === 0 ? (
                                <p className="p-3 text-xs text-gray-500">No transporters available right now.</p>
                            ) : (
                                options.slice(0, 8).map((t) => (
                                    <div key={t.id} className="flex items-center gap-3 p-3">
                                        <div className="w-9 h-9 rounded-full bg-[#E6FBF6] flex items-center justify-center"><Truck size={16} className="text-[#00A886]" /></div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-semibold text-gray-800 truncate">
                                                {t.full_name}
                                                {t.suggested && <span className="ml-2 text-[10px] font-semibold text-[#00A886] bg-[#E6FBF6] px-2 py-0.5 rounded-full">Suggested</span>}
                                            </p>
                                            <p className="text-xs text-gray-500 truncate">
                                                {[t.vehicle_type, t.plate_number, t.distance_km != null ? `${t.distance_km} km` : null, t.is_online ? 'Online' : 'Offline'].filter(Boolean).join(' · ')}
                                                {t.rating > 0 && <span className="inline-flex items-center gap-0.5 ml-2"><Star size={11} className="text-amber-500" />{t.rating.toFixed(1)}</span>}
                                            </p>
                                        </div>
                                        {delivery.transporter_id === t.id ? (
                                            <span className="text-xs font-semibold text-[#00A886]">Offered</span>
                                        ) : (
                                            <button disabled={!!busy} onClick={() => choose(t)} className={`${btn} text-white bg-[#00A886] hover:bg-[#00967a]`}>Choose</button>
                                        )}
                                    </div>
                                ))
                            )}
                        </div>
                    )}
                </div>
            )}

            {(status === 'accepted' || status === 'in_transit') && delivery.transporter_id && (
                <div className="space-y-2">
                    <LiveTrackingMap deliveryId={delivery.id} />
                    <div className="flex gap-2 bg-[#E6FBF6] rounded-xl p-3">
                        <ClipboardCheck size={16} className="text-[#00A886] shrink-0 mt-0.5" />
                        <p className="text-xs text-gray-700">Please inspect your goods before sharing the Delivery Completion Code. If something is wrong, report an incident instead.</p>
                    </div>
                    {delivery.completion_code && revealed ? (
                        <div className="rounded-xl bg-[#00A886] text-white text-center py-4">
                            <p className="text-xs opacity-90">Give this code to the transporter</p>
                            <p data-testid="receiver-code" className="text-3xl font-bold tracking-[0.4em] my-1">{delivery.completion_code}</p>
                            <p className="text-[11px] opacity-90">Valid until {dateTime(delivery.completion_code_expires_at)} · single use</p>
                        </div>
                    ) : (
                        <button
                            data-testid={`issue-code-${delivery.id}`}
                            disabled={busy === 'code'}
                            onClick={delivery.completion_code ? () => setRevealed(true) : issueCode}
                            className={`${btn} text-white bg-[#00A886] hover:bg-[#00967a]`}
                        >
                            {delivery.completion_code ? 'I have inspected — show my code' : 'I have inspected — create code'}
                        </button>
                    )}
                </div>
            )}

            {delivery.completion_code_used_at && (
                <p className="flex items-center gap-1.5 text-xs text-green-700"><ShieldCheck size={14} /> Delivered and confirmed with your code · {dateTime(delivery.completion_code_used_at)}</p>
            )}

            {delivery.loading_cost != null && !delivery.loading_cost_verified_at && (
                <div className="rounded-xl border border-amber-100 bg-amber-50 p-3 space-y-2">
                    <p className="text-xs text-amber-900">
                        Initial loading cost reported: <strong>{money(delivery.loading_cost)}</strong>
                        {delivery.loading_cost_disputed ? ' · you disputed this amount' : ''}
                    </p>
                    <div className="flex flex-wrap gap-2">
                        <button disabled={!!busy} onClick={() => run('verify', () => api.post(`/deliveries/${delivery.id}/loading-cost/verify`))} className={`${btn} text-white bg-[#00A886]`}>Verify amount</button>
                        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason if wrong" className="flex-1 min-w-[140px] border border-amber-200 rounded-lg px-2 py-1 text-xs" />
                        <button disabled={!!busy || !reason.trim()} onClick={() => run('dispute', () => api.post(`/deliveries/${delivery.id}/loading-cost/dispute`, { reason: reason.trim() }).then(() => setReason('')))} className={`${btn} text-amber-800 border border-amber-300`}>Dispute</button>
                    </div>
                </div>
            )}

            {status !== 'cancelled' && onReportIncident && (
                <button onClick={() => onReportIncident(delivery)} className="text-xs font-semibold text-amber-700 hover:text-amber-800">Report an incident</button>
            )}
            {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
    );
}
