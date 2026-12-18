import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, FileWarning, Paperclip } from 'lucide-react';
import api from '../../services/api';
import PageHeader from '../../components/casfeta/PageHeader';
import { INCIDENT_STATUS, StatusPill, dateTime, errorMessage, humanize } from '../../components/delivery/transport';

export function IncidentTimeline({ updates = [] }) {
    if (!updates.length) return <p className="text-sm text-gray-400">No history yet.</p>;
    return (
        <ol className="relative border-l-2 border-[#E6FBF6] ml-2 space-y-4">
            {updates.map((u) => (
                <li key={u.id} className="ml-4">
                    <span className="absolute -left-[7px] w-3 h-3 rounded-full bg-[#00D4AA]" />
                    <p className="text-sm font-semibold text-gray-800">{humanize(u.action)}{u.new_values?.status ? ` → ${humanize(u.new_values.status)}` : ''}</p>
                    <p className="text-xs text-gray-400">{u.user?.name || 'System'} · {dateTime(u.created_at)}</p>
                    {u.note && <p className="text-sm text-gray-600 mt-1 whitespace-pre-line">{u.note}</p>}
                </li>
            ))}
        </ol>
    );
}

export function IncidentFacts({ incident }) {
    const rows = [
        ['Type', humanize(incident.incident_type)],
        ['Cargo status', humanize(incident.cargo_status)],
        ['Cargo damage', incident.cargo_condition_percent != null ? `${incident.cargo_condition_percent}%` : '-'],
        ['Vehicle condition', incident.vehicle_condition_percent != null ? `${incident.vehicle_condition_percent}%` : '-'],
        ['Vehicle', incident.vehicle_identifier || '-'],
        ['Location', incident.location || (incident.latitude ? `${incident.latitude}, ${incident.longitude}` : '-')],
        ['Police ref.', incident.police_reference || '-'],
        ['Reported by', `${incident.reporter?.name || '-'} (${humanize(incident.reporter_role)})`],
        ['Reported at', dateTime(incident.created_at)],
        ['Responsible party', incident.responsible_party ? humanize(incident.responsible_party) : 'Not decided'],
    ];
    return (
        <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2">
            {rows.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 text-sm border-b border-gray-50 py-1.5">
                    <span className="text-gray-500">{k}</span>
                    <span className="font-medium text-gray-800 text-right">{v}</span>
                </div>
            ))}
            {incident.description && <p className="sm:col-span-2 text-sm text-gray-700 bg-gray-50 rounded-lg p-3 mt-1 whitespace-pre-line">{incident.description}</p>}
            {incident.evidence?.length > 0 && (
                <div className="sm:col-span-2 flex flex-wrap gap-2 mt-1">
                    {incident.evidence.map((ev) => (
                        <a key={ev.id} href={ev.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-[#00A886] bg-[#E6FBF6] px-2 py-1 rounded-full">
                            <Paperclip size={12} /> {ev.original_name || `Evidence ${ev.id}`}
                        </a>
                    ))}
                </div>
            )}
        </div>
    );
}

export default function IncidentDetailPage() {
    const { id } = useParams();
    const location = useLocation();
    const base = '/' + (location.pathname.split('/')[1] || 'customer');
    const [incident, setIncident] = useState(null);
    const [error, setError] = useState('');
    const [note, setNote] = useState('');
    const [files, setFiles] = useState([]);
    const [dispute, setDispute] = useState({ subject: 'assessment', reason: '' });
    const [busy, setBusy] = useState(false);
    const [flash, setFlash] = useState('');

    const load = useCallback(async () => {
        try {
            const res = await api.get(`/incidents/${id}`);
            setIncident(res.data?.data);
        } catch (e) {
            setError(errorMessage(e, 'Report not found.'));
        }
    }, [id]);

    useEffect(() => { load(); }, [load]);

    const respond = async () => {
        const fd = new FormData();
        if (note.trim()) fd.append('note', note.trim());
        files.forEach((f) => fd.append('evidence[]', f));
        setBusy(true);
        try {
            await api.post(`/incidents/${id}/respond`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
            setNote('');
            setFiles([]);
            setFlash('Your update was added.');
            load();
        } catch (e) {
            setFlash(errorMessage(e));
        } finally {
            setBusy(false);
        }
    };

    const sendDispute = async () => {
        setBusy(true);
        try {
            await api.post(`/incidents/${id}/dispute`, dispute);
            setDispute({ subject: 'assessment', reason: '' });
            setFlash('Dispute recorded. M TAI will review again.');
            load();
        } catch (e) {
            setFlash(errorMessage(e));
        } finally {
            setBusy(false);
        }
    };

    if (error) return <p className="text-sm text-red-600">{error}</p>;
    if (!incident) return <div className="flex items-center justify-center h-48"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#00D4AA]" /></div>;

    const card = 'bg-white rounded-2xl border border-gray-100 p-5';
    return (
        <div className="space-y-5">
            <Link to={`${base}/incident-reports`} className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800"><ArrowLeft size={16} /> My reports</Link>
            <PageHeader title={incident.reference_no} subtitle={`Delivery #${incident.delivery_id}`} icon={<FileWarning size={20} />} />
            <div className={`${card} flex items-center justify-between`}>
                <div>
                    <p className="text-xs text-gray-500">Status</p>
                    <StatusPill map={INCIDENT_STATUS} value={incident.status} />
                </div>
                <p className="text-xs text-gray-400 max-w-xs text-right">Your report is an initial record. M TAI reviews evidence before any decision.</p>
            </div>
            {flash && <p className="text-sm text-[#00A886] bg-[#E6FBF6] rounded-lg px-3 py-2">{flash}</p>}
            <div className={card}><h3 className="font-semibold text-gray-800 mb-3">Details</h3><IncidentFacts incident={incident} /></div>
            {incident.can_respond && (
                <div className={`${card} space-y-2`}>
                    <h3 className="font-semibold text-gray-800">Add information</h3>
                    <textarea data-testid="incident-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" placeholder="Extra details or answers to M TAI's questions" />
                    <input type="file" multiple accept="image/*,application/pdf" onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 10))} className="text-sm" />
                    <div className="flex justify-end"><button data-testid="incident-send-note" disabled={busy || (!note.trim() && !files.length)} onClick={respond} className="px-4 py-2 rounded-lg text-sm font-semibold text-white bg-[#00A886] disabled:opacity-50">Send</button></div>
                </div>
            )}
            {incident.status !== 'resolved' && incident.status !== 'disputed' && (
                <div className={`${card} space-y-2`}>
                    <h3 className="font-semibold text-gray-800">Disagree with the assessment?</h3>
                    <div className="flex flex-wrap gap-2">
                        <select value={dispute.subject} onChange={(e) => setDispute((d) => ({ ...d, subject: e.target.value }))} className="border border-gray-200 rounded-lg px-3 py-2 text-sm">
                            {['assessment', 'cargo_condition', 'cost', 'responsibility'].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
                        </select>
                        <input value={dispute.reason} onChange={(e) => setDispute((d) => ({ ...d, reason: e.target.value }))} placeholder="Reason" className="flex-1 min-w-[200px] border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                        <button data-testid="incident-dispute" disabled={busy || !dispute.reason.trim()} onClick={sendDispute} className="px-4 py-2 rounded-lg text-sm font-semibold text-red-700 border border-red-200 hover:bg-red-50 disabled:opacity-50">Dispute</button>
                    </div>
                </div>
            )}
            <div className={card}><h3 className="font-semibold text-gray-800 mb-3">History</h3><IncidentTimeline updates={incident.updates} /></div>
        </div>
    );
}
