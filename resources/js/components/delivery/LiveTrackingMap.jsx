import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Phone, Truck } from 'lucide-react';
import api from '../../services/api';
import { LIVE_MAP_HTML } from './liveMapHtml';

function ago(iso) {
    if (!iso) return 'no signal yet';
    const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
    if (s < 60) return `updated ${s}s ago`;
    const m = Math.round(s / 60);
    return m < 60 ? `updated ${m} min ago` : 'signal lost';
}

/** P9 Uber-style live tracking (OpenStreetMap). Polls every 15s. */
export default function LiveTrackingMap({ deliveryId, height = 280 }) {
    const frame = useRef(null);
    const [ready, setReady] = useState(false);
    const [data, setData] = useState(null);
    const [route, setRoute] = useState(null);
    const [, tick] = useState(0);

    const load = useCallback(async () => {
        try {
            const res = await api.get(`/deliveries/${deliveryId}/tracking`);
            setData(res.data);
        } catch {
            /* keep the last position */
        }
    }, [deliveryId]);

    useEffect(() => {
        load();
        const poll = setInterval(load, 15000);
        const clock = setInterval(() => tick((n) => n + 1), 5000);
        return () => { clearInterval(poll); clearInterval(clock); };
    }, [load]);

    useEffect(() => {
        const onMessage = (e) => {
            if (e.source !== frame.current?.contentWindow || !e.data?.__liveMap) return;
            const msg = e.data.data;
            if (msg.type === 'ready') setReady(true);
            if (msg.type === 'route') setRoute(msg);
        };
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, []);

    useEffect(() => {
        if (!ready || !data) return;
        frame.current?.contentWindow?.postMessage(JSON.stringify({
            type: 'state',
            state: {
                pickup: data.pickup ? { ...data.pickup, label: data.pickup_label } : null,
                destination: data.destination ? { ...data.destination, label: data.destination_label } : null,
                vehicle: data.vehicle,
                headingTo: data.heading_to,
            },
        }), '*');
    }, [ready, data]);

    const live = data && (data.status === 'accepted' || data.status === 'in_transit');
    const km = route?.distance_km ?? data?.distance_km;
    const min = route?.duration_min ?? data?.eta_minutes;
    const t = data?.transporter;

    return (
        <div data-testid="live-tracking" className="rounded-2xl border border-gray-100 bg-white overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-3">
                <span className={`h-2.5 w-2.5 rounded-full ${data?.vehicle ? 'bg-[#00D4AA] animate-pulse' : 'bg-gray-300'}`} />
                <p className="font-semibold text-gray-900 flex-1">Track your delivery</p>
                {live && data?.vehicle && <span className="text-[10px] font-bold text-white bg-red-500 rounded px-1.5 py-0.5">LIVE</span>}
            </div>
            <iframe ref={frame} title="Live map" srcDoc={LIVE_MAP_HTML} style={{ border: 0, width: '100%', height }} sandbox="allow-scripts allow-same-origin allow-popups" />
            <div className="px-4 py-3 space-y-3">
                {live && data?.vehicle ? (
                    <div className="flex items-end justify-between">
                        <div>
                            <p className="text-2xl font-bold text-gray-900">{min != null ? `~${min} min` : '—'}</p>
                            <p className="text-sm text-gray-500">{data.heading_to === 'pickup' ? 'Heading to pickup' : 'On the way to you'}{km != null ? ` · ${km} km` : ''}</p>
                        </div>
                        <p className="text-xs text-gray-400">{ago(data.vehicle.updated_at)}</p>
                    </div>
                ) : live ? (
                    <p className="text-sm text-gray-500">Waiting for the transporter's location…</p>
                ) : null}
                {t && (
                    <div className="flex items-center gap-3 border-t border-gray-100 pt-3">
                        <div className="h-9 w-9 rounded-full bg-[#E6FBF6] flex items-center justify-center"><Truck size={16} className="text-[#00A886]" /></div>
                        <div className="flex-1">
                            <p className="text-sm font-semibold text-gray-900">{t.full_name}</p>
                            <p className="text-xs text-gray-500">{[t.vehicle_type, t.plate_number].filter(Boolean).join(' · ')}</p>
                        </div>
                        {t.phone && <a href={`tel:${t.phone}`} className="h-9 w-9 rounded-full bg-[#00A886] flex items-center justify-center" aria-label="Call transporter"><Phone size={16} className="text-white" /></a>}
                    </div>
                )}
            </div>
        </div>
    );
}
