import React, { useEffect, useState } from 'react';
import Modal from '../Modal';
import api from '../../services/api';
import { CARGO_DAMAGE, CARGO_STATUSES, Chips, INCIDENT_TYPES, VEHICLE_CONDITIONS, errorMessage } from './transport';

const EMPTY = {
    delivery_reference: '',
    incident_type: null,
    vehicle_condition_percent: null,
    cargo_status: null,
    cargo_condition_percent: null,
    vehicle_identifier: '',
    location: '',
    latitude: null,
    longitude: null,
    description: '',
    police_reference: '',
};

/**
 * Transport spec §3: one dynamic incident form for transporters, receivers and
 * witnesses. Without deliveryId the reporter types the delivery reference.
 * The report is a manual record (D-11): nothing is decided automatically.
 */
export default function IncidentReportModal({ isOpen, onClose, deliveryId, onSubmitted }) {
    const [form, setForm] = useState(EMPTY);
    const [files, setFiles] = useState([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [locating, setLocating] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setForm(EMPTY);
            setFiles([]);
            setError('');
        }
    }, [isOpen]);

    const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
    const needsVehicle = form.incident_type === 'accident' || form.incident_type === 'breakdown';
    const needsPolice = form.incident_type === 'accident' || form.incident_type === 'theft';

    const useGps = () => {
        if (!navigator.geolocation) return setError('Location is not available in this browser.');
        setLocating(true);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                setForm((f) => ({ ...f, latitude: pos.coords.latitude, longitude: pos.coords.longitude }));
                setLocating(false);
            },
            () => {
                setError('Could not read your location. Describe it instead.');
                setLocating(false);
            },
            { timeout: 10000 }
        );
    };

    const submit = async (e) => {
        e.preventDefault();
        setError('');
        if (!form.incident_type) return setError('Choose the incident type.');
        if (!deliveryId && !form.delivery_reference.trim()) return setError('Enter the delivery reference or order code.');
        if (form.incident_type === 'other' && !form.description.trim()) return setError('Describe what happened.');
        if (!form.location.trim() && form.latitude == null) return setError('Add the location (GPS or description).');

        const fd = new FormData();
        Object.entries(form).forEach(([k, v]) => {
            if (v === null || v === '' || (k === 'delivery_reference' && deliveryId)) return;
            if (k === 'vehicle_condition_percent' && !needsVehicle) return;
            if (k === 'police_reference' && !needsPolice) return;
            fd.append(k, String(v));
        });
        files.forEach((f) => fd.append('evidence[]', f));

        setBusy(true);
        try {
            const url = deliveryId ? `/deliveries/${deliveryId}/incidents` : '/incidents';
            const res = await api.post(url, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
            onSubmitted?.(res.data?.incident ?? res.data?.data ?? res.data);
            onClose();
        } catch (err) {
            setError(errorMessage(err, 'Could not submit the report.'));
        } finally {
            setBusy(false);
        }
    };

    const label = 'block text-xs font-semibold text-gray-600 mb-1.5';
    const input = 'w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#00D4AA]/40';

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Report an incident" description="Initial report only. M TAI reviews it before any decision." size="lg">
            <form onSubmit={submit} className="space-y-4 pr-1">
                {!deliveryId && (
                    <div>
                        <label className={label}>Delivery reference / order code</label>
                        <input data-testid="incident-reference" className={input} value={form.delivery_reference} onChange={(e) => set('delivery_reference')(e.target.value)} placeholder="e.g. 1024 or TX-8F2K1" />
                    </div>
                )}
                <div>
                    <label className={label}>What happened?</label>
                    <Chips options={INCIDENT_TYPES} value={form.incident_type} onChange={set('incident_type')} testPrefix="incident-type" />
                </div>
                {needsVehicle && (
                    <div>
                        <label className={label}>Vehicle condition (approx.)</label>
                        <Chips options={VEHICLE_CONDITIONS} value={form.vehicle_condition_percent} onChange={set('vehicle_condition_percent')} format={(v) => `${v}%`} />
                    </div>
                )}
                <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                        <label className={label}>Cargo status</label>
                        <Chips options={CARGO_STATUSES} value={form.cargo_status} onChange={set('cargo_status')} />
                    </div>
                    <div>
                        <label className={label}>Cargo damage</label>
                        <Chips options={CARGO_DAMAGE} value={form.cargo_condition_percent} onChange={set('cargo_condition_percent')} format={(v) => `${v}%`} />
                    </div>
                </div>
                <div>
                    <label className={label}>Location</label>
                    <div className="flex gap-2">
                        <input data-testid="incident-location" className={input} value={form.location} onChange={(e) => set('location')(e.target.value)} placeholder="Road, area or landmark" />
                        <button type="button" onClick={useGps} className="shrink-0 px-3 py-2 rounded-lg border border-[#00D4AA] text-[#00A886] text-xs font-semibold hover:bg-[#E6FBF6]">
                            {locating ? 'Locating…' : form.latitude != null ? 'GPS added' : 'Use GPS'}
                        </button>
                    </div>
                    {form.latitude != null && <p className="text-[11px] text-gray-500 mt-1">GPS: {form.latitude.toFixed(5)}, {form.longitude.toFixed(5)}</p>}
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                        <label className={label}>Vehicle number (optional)</label>
                        <input className={input} value={form.vehicle_identifier} onChange={(e) => set('vehicle_identifier')(e.target.value)} placeholder="Defaults to the transporter's plate" />
                    </div>
                    {needsPolice && (
                        <div>
                            <label className={label}>Police reference (optional)</label>
                            <input className={input} value={form.police_reference} onChange={(e) => set('police_reference')(e.target.value)} />
                        </div>
                    )}
                </div>
                <div>
                    <label className={label}>Description {form.incident_type === 'other' ? '(required)' : '(optional)'}</label>
                    <textarea data-testid="incident-description" rows={3} className={input} value={form.description} onChange={(e) => set('description')(e.target.value)} />
                </div>
                <div>
                    <label className={label}>Photos / documents (up to 10, 5MB each)</label>
                    <input type="file" multiple accept="image/*,application/pdf" onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 10))} className="text-sm" />
                    {files.length > 0 && <p className="text-[11px] text-gray-500 mt-1">{files.length} file(s) selected</p>}
                </div>
                {error && <p className="text-sm text-red-600 bg-red-50 rounded-lg px-3 py-2">{error}</p>}
                <div className="flex justify-end gap-3 pt-1">
                    <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200">Cancel</button>
                    <button data-testid="incident-submit" type="submit" disabled={busy} className="px-5 py-2 text-sm font-semibold text-white rounded-lg bg-[#00A886] hover:bg-[#00967a] disabled:opacity-50">
                        {busy ? 'Submitting…' : 'Submit report'}
                    </button>
                </div>
            </form>
        </Modal>
    );
}
