import React, { useCallback, useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogTitle } from '../ui/dialog';
import api from '../../services/api';
import { geocode } from '../../services/geocode';
import VehicleQuoteList, { LoadSizePicker, tzs } from './VehicleQuoteList';

const here = () => new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 10000 },
    );
});

/** Shop side, same as the app's sheet: where the goods go, price per vehicle, "Request driver". */
export default function RequestDriverModal({ open, onClose, order, onRequested }) {
    const pinned = order?.delivery_latitude != null && order?.delivery_longitude != null;
    const [dest, setDest] = useState(null);
    const [address, setAddress] = useState('');
    const [pickup, setPickup] = useState(null);
    const [quote, setQuote] = useState(null);
    const [quoteError, setQuoteError] = useState('');
    const [needPickup, setNeedPickup] = useState(false);
    const [loading, setLoading] = useState(false);
    const [vehicle, setVehicle] = useState(null);
    const [loadSize, setLoadSize] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!open || !order) return;
        setDest(pinned ? { lat: Number(order.delivery_latitude), lng: Number(order.delivery_longitude) } : null);
        setAddress(order.delivery_address || '');
        setVehicle(order.delivery_vehicle_type || null);
        setLoadSize(order.delivery_load_size || null);
        setError(''); setQuote(null); setPickup(null); setNeedPickup(false);
    }, [open, order, pinned]);

    const loadQuote = useCallback(async () => {
        if (!dest || !order) return;
        setLoading(true); setQuoteError('');
        try {
            const res = await api.post('/deliveries/quote', {
                ...(pickup ? { pickup_latitude: pickup.lat, pickup_longitude: pickup.lng } : { business_id: order.business_id }),
                destination_latitude: dest.lat, destination_longitude: dest.lng,
                load_size: loadSize || undefined,
            });
            setQuote(res.data); setNeedPickup(false);
            setVehicle((v) => (v && res.data.options?.some((o) => o.vehicle_type === v && o.fits !== false) ? v : null));
        } catch (e) {
            setQuote(null);
            if (e?.response?.status === 422 && !pickup) setNeedPickup(true);
            setQuoteError(e?.response?.data?.message || 'Could not work out the price.');
        } finally { setLoading(false); }
    }, [dest, pickup, order, loadSize]);

    useEffect(() => { if (open) loadQuote(); }, [open, loadQuote]);

    const find = async () => {
        setError('');
        const p = await geocode(address);
        if (p) setDest({ lat: Number(p.lat), lng: Number(p.lng) });
        else setError('That address was not found on the map. Add the area or ward, e.g. "Sinza Mori, Ubungo".');
    };

    const useHere = async () => {
        const p = await here();
        if (p) setPickup(p); else setError('Allow location so we know where the driver collects the goods.');
    };

    const submit = async () => {
        setBusy(true); setError('');
        try {
            await api.post(`/orders/${order.id}/request-driver`, {
                vehicle_type: vehicle,
                load_size: loadSize,
                ...(pickup ? { pickup_latitude: pickup.lat, pickup_longitude: pickup.lng } : {}),
                destination: address.trim() || undefined,
                destination_latitude: dest.lat, destination_longitude: dest.lng,
            });
            onRequested?.(); onClose();
        } catch (e) {
            const d = e?.response?.data;
            setError((d?.errors && Object.values(d.errors).flat()[0]) || d?.message || 'Could not request a driver.');
        } finally { setBusy(false); }
    };

    const chosen = quote?.options?.find((o) => o.vehicle_type === vehicle);

    return (
        <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
            <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto" data-testid="request-driver-modal">
                <DialogTitle>Request a driver</DialogTitle>
                <p className="text-xs text-gray-500 -mt-1 mb-2">The nearest driver of the type you pick gets the job</p>

                <label className="block text-sm font-semibold text-gray-600 mb-1">Deliver to</label>
                {pinned ? (
                    <div className="rounded-xl bg-[#00D4AA]/10 p-3 text-sm text-gray-700 mb-3">📍 {order.delivery_address || 'Customer pinned location'}</div>
                ) : (
                    <div className="space-y-2 mb-3">
                        <input value={address} onChange={(e) => { setAddress(e.target.value); setDest(null); setQuote(null); }} data-testid="request-destination"
                            placeholder="Street, area, ward — e.g. Sinza Mori, Ubungo" className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-[#00D4AA]" />
                        {dest ? <p className="text-sm text-[#00A886] font-medium">✓ Found on the map</p>
                            : <button type="button" onClick={find} disabled={address.trim().length < 3} className="w-full py-2 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 disabled:opacity-50">Find on map</button>}
                    </div>
                )}

                {needPickup && (
                    <button type="button" onClick={useHere} data-testid="use-here-pickup" className="w-full text-left rounded-xl border border-[#00D4AA] p-3 text-sm text-[#00A886] font-medium mb-3">
                        Your shop has no location yet. Click here at the shop to use where you are as the pickup point.
                    </button>
                )}

                {dest && (
                    <>
                        <label className="block text-sm font-semibold text-gray-600 mb-1">How big is the load?</label>
                        <LoadSizePicker value={loadSize} onChange={setLoadSize} />
                        {loadSize && (
                            <>
                                <label className="block text-sm font-semibold text-gray-600 mb-1 mt-3">Vehicle</label>
                                <VehicleQuoteList quote={quote} loading={loading} error={needPickup ? '' : quoteError} value={vehicle} onChange={setVehicle} />
                            </>
                        )}
                    </>
                )}
                {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
                <p className="text-xs text-gray-400 mt-3">The customer pays the driver the delivery fee when the goods arrive.</p>
                <button onClick={submit} disabled={!chosen || chosen.fits === false || !loadSize || !dest || busy} data-testid="request-driver-submit"
                    className="w-full mt-3 py-3 rounded-xl bg-[#00D4AA] hover:bg-[#00B894] text-[#0A140C] text-sm font-bold disabled:opacity-50">
                    {busy ? 'Requesting…' : chosen ? `Request ${chosen.label} · ${tzs(chosen.fare)}` : 'Request driver'}
                </button>
            </DialogContent>
        </Dialog>
    );
}
