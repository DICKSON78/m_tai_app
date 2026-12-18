import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, FileWarning, GitBranch } from 'lucide-react';
import api from '../../services/api';
import PageHeader from '../../components/casfeta/PageHeader';
import { IncidentFacts, IncidentTimeline } from '../incidents/IncidentDetailPage';
import { DELIVERY_STATUS, INCIDENT_STATUS, RESPONSIBLE_PARTIES, REVIEW_STATUSES, StatusPill, dateTime, errorMessage, humanize, money } from '../../components/delivery/transport';

const card = 'bg-white rounded-2xl border border-gray-100 p-5';
const input = 'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm';
const primary = 'px-4 py-2 rounded-lg text-sm font-semibold text-white bg-[#00A886] hover:bg-[#00967a] disabled:opacity-50';

export default function AdminIncidentShowPage() {
    const { id } = useParams();
    const [data, setData] = useState(null);
    const [flash, setFlash] = useState({ ok: true, text: '' });
    const [busy, setBusy] = useState('');
    const [review, setReview] = useState({ status: 'under_review', note: '' });
    const [shift, setShift] = useState({ pickup_location: '', offered_price: '', note: '' });
    const [fee, setFee] = useState({ decision: 'assessed', amount: '', delivery_id: '', reason: '' });
    const [resp, setResp] = useState({ responsible_party: 'undetermined', deduction_amount: '', reason: '' });

    const load = useCallback(async () => {
        try {
            const res = await api.get(`/admin/incidents/${id}`);
            setData(res.data);
        } catch (e) {
            setFlash({ ok: false, text: errorMessage(e, 'Incident not found.') });
        }
    }, [id]);

    useEffect(() => { load(); }, [load]);

    const send = async (key, url, body, reset) => {
        setBusy(key);
        try {
            const clean = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== '' && v != null));
            const res = await api.post(url, clean);
            setFlash({ ok: true, text: res.data?.message || 'Saved.' });
            reset?.();
            await load();
        } catch (e) {
            setFlash({ ok: false, text: errorMessage(e) });
        } finally {
            setBusy('');
        }
    };

    if (!data) return flash.text ? <p className="text-sm text-red-600">{flash.text}</p> : <div className="flex items-center justify-center h-48"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#00D4AA]" /></div>;

    const incident = data.data;
    const legs = data.legs || [];
    const fees = data.fee_events || [];
    const locked = incident.status === 'resolved';

    return (
        <div className="space-y-5">
            <Link to="/admin/incidents" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800"><ArrowLeft size={16} /> All incidents</Link>
            <PageHeader title={incident.reference_no} subtitle={`${humanize(incident.incident_type)} · Delivery #${incident.delivery_id}`} icon={<FileWarning size={20} />} />
            {flash.text && <p className={`text-sm rounded-lg px-3 py-2 ${flash.ok ? 'text-[#00A886] bg-[#E6FBF6]' : 'text-red-700 bg-red-50'}`}>{flash.text}</p>}

            <div className="grid lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2 space-y-5">
                    <div className={card}>
                        <div className="flex items-center justify-between mb-3">
                            <h3 className="font-semibold text-gray-800">Report</h3>
                            <StatusPill map={INCIDENT_STATUS} value={incident.status} />
                        </div>
                        <IncidentFacts incident={incident} />
                    </div>

                    <div className={card}>
                        <h3 className="font-semibold text-gray-800 mb-3 flex items-center gap-2"><GitBranch size={16} /> Delivery chain</h3>
                        <div className="space-y-2">
                            {legs.map((leg) => (
                                <div key={leg.id} className="flex items-center justify-between gap-3 border border-gray-100 rounded-xl p-3">
                                    <div>
                                        <p className="text-sm font-semibold text-gray-800">Leg {leg.leg_number} · #{leg.id}</p>
                                        <p className="text-xs text-gray-500">{leg.pickup_location || '-'} → {leg.destination || '-'}</p>
                                        <p className="text-xs text-gray-500">{leg.transporter ? `${leg.transporter.full_name} · ${leg.transporter.plate_number || ''}` : 'No transporter yet'}</p>
                                        {leg.loading_cost != null && <p className="text-xs text-gray-500">Loading cost {money(leg.loading_cost)} {leg.loading_cost_verified_at ? '· verified' : leg.loading_cost_disputed ? '· disputed' : '· awaiting customer'}</p>}
                                    </div>
                                    <StatusPill map={DELIVERY_STATUS} value={leg.status} />
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className={card}>
                        <h3 className="font-semibold text-gray-800 mb-3">Fee events (append-only)</h3>
                        {fees.length === 0 ? <p className="text-sm text-gray-400">No fee events yet.</p> : (
                            <table className="w-full text-sm">
                                <thead><tr className="text-left text-xs text-gray-500 uppercase"><th className="py-1">Type</th><th>Leg</th><th>Amount</th><th>By</th><th>Reason</th><th>When</th></tr></thead>
                                <tbody>
                                    {fees.map((f) => (
                                        <tr key={f.id} className="border-t border-gray-50">
                                            <td className="py-1.5 font-medium">{humanize(f.type)}</td>
                                            <td>#{f.delivery_id}</td>
                                            <td>{money(f.amount)}</td>
                                            <td>{f.actor?.name || '-'}</td>
                                            <td className="max-w-[220px] truncate" title={f.reason}>{f.reason || '-'}</td>
                                            <td className="text-xs text-gray-500">{dateTime(f.created_at)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>

                    <div className={card}><h3 className="font-semibold text-gray-800 mb-3">Audit history</h3><IncidentTimeline updates={incident.updates} /></div>
                </div>

                <div className="space-y-5">
                    <div className={`${card} space-y-2`}>
                        <h3 className="font-semibold text-gray-800">Review</h3>
                        <select data-testid="review-status" disabled={locked} value={review.status} onChange={(e) => setReview((r) => ({ ...r, status: e.target.value }))} className={input}>
                            {REVIEW_STATUSES.map((s) => <option key={s} value={s}>{INCIDENT_STATUS[s]?.label || humanize(s)}</option>)}
                        </select>
                        <textarea rows={3} disabled={locked} value={review.note} onChange={(e) => setReview((r) => ({ ...r, note: e.target.value }))} placeholder="Reason / note (required except Under review)" className={input} />
                        <button data-testid="review-submit" disabled={locked || busy === 'review'} onClick={() => send('review', `/admin/incidents/${id}/review`, review, () => setReview((r) => ({ ...r, note: '' })))} className={primary}>Save review</button>
                        {locked && <p className="text-xs text-gray-400">Resolved incidents are locked.</p>}
                    </div>

                    {incident.status === 'approved_for_shifting' && (
                        <div className={`${card} space-y-2 border-teal-200`}>
                            <h3 className="font-semibold text-gray-800">Create next leg</h3>
                            <p className="text-xs text-gray-500">Leg 1 becomes Transferred; a new job is offered to other transporters.</p>
                            <input value={shift.pickup_location} onChange={(e) => setShift((s) => ({ ...s, pickup_location: e.target.value }))} placeholder="Pickup (defaults to incident location)" className={input} />
                            <input type="number" value={shift.offered_price} onChange={(e) => setShift((s) => ({ ...s, offered_price: e.target.value }))} placeholder="Offered price (TZS)" className={input} />
                            <textarea rows={2} value={shift.note} onChange={(e) => setShift((s) => ({ ...s, note: e.target.value }))} placeholder="Note (required)" className={input} />
                            <button data-testid="shift-submit" disabled={busy === 'shift' || !shift.note.trim()} onClick={() => send('shift', `/admin/incidents/${id}/shift`, shift, () => setShift({ pickup_location: '', offered_price: '', note: '' }))} className={primary}>Approve shifting</button>
                        </div>
                    )}

                    <div className={`${card} space-y-2`}>
                        <h3 className="font-semibold text-gray-800">Shifting fee decision</h3>
                        <select value={fee.decision} onChange={(e) => setFee((f) => ({ ...f, decision: e.target.value }))} className={input}>
                            {['assessed', 'approved', 'rejected'].map((d) => <option key={d} value={d}>{humanize(d)}</option>)}
                        </select>
                        {fee.decision !== 'rejected' && <input type="number" value={fee.amount} onChange={(e) => setFee((f) => ({ ...f, amount: e.target.value }))} placeholder="Amount (TZS)" className={input} />}
                        <select value={fee.delivery_id} onChange={(e) => setFee((f) => ({ ...f, delivery_id: e.target.value }))} className={input}>
                            <option value="">Latest leg</option>
                            {legs.map((l) => <option key={l.id} value={l.id}>Leg {l.leg_number} (#{l.id})</option>)}
                        </select>
                        <textarea rows={2} value={fee.reason} onChange={(e) => setFee((f) => ({ ...f, reason: e.target.value }))} placeholder="Reason (required)" className={input} />
                        <button disabled={busy === 'fee' || !fee.reason.trim()} onClick={() => send('fee', `/admin/incidents/${id}/fees`, fee, () => setFee({ decision: 'assessed', amount: '', delivery_id: '', reason: '' }))} className={primary}>Record decision</button>
                    </div>

                    <div className={`${card} space-y-2`}>
                        <h3 className="font-semibold text-gray-800">Responsibility</h3>
                        <select value={resp.responsible_party} onChange={(e) => setResp((r) => ({ ...r, responsible_party: e.target.value }))} className={input}>
                            {RESPONSIBLE_PARTIES.map((p) => <option key={p} value={p}>{humanize(p)}</option>)}
                        </select>
                        {resp.responsible_party === 'first_transporter' && <input type="number" value={resp.deduction_amount} onChange={(e) => setResp((r) => ({ ...r, deduction_amount: e.target.value }))} placeholder="Approved deduction (≤ approved fees)" className={input} />}
                        <textarea rows={2} value={resp.reason} onChange={(e) => setResp((r) => ({ ...r, reason: e.target.value }))} placeholder="Reason (required)" className={input} />
                        <button disabled={busy === 'resp' || !resp.reason.trim()} onClick={() => send('resp', `/admin/incidents/${id}/responsibility`, resp, () => setResp({ responsible_party: 'undetermined', deduction_amount: '', reason: '' }))} className={primary}>Record responsibility</button>
                        <p className="text-[11px] text-gray-400">Recorded only. No automatic charge or payout.</p>
                    </div>
                </div>
            </div>
        </div>
    );
}
