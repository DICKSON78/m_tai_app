import React, { useCallback, useEffect, useState } from 'react';
import api from '../../services/api';
import LiveTrackingMap from './LiveTrackingMap';
import RequestDriverModal from './RequestDriverModal';
import RequestStatusCard from './RequestStatusCard';
import { tzs, VehicleIcon } from './VehicleQuoteList';

/**
 * An order's delivery, like Uber (same as the app): the shop requests a driver, everyone
 * sees "finding a driver" → driver on the map → rating. `shop` shows the request button.
 */
export default function OrderDeliverySection({ order, shop = false, onChanged }) {
    const [delivery, setDelivery] = useState(null);
    const [loaded, setLoaded] = useState(false);
    const [open, setOpen] = useState(false);

    const load = useCallback(async () => {
        if (!order?.id) return;
        try {
            const res = await api.get(`/orders/${order.id}/delivery`);
            setDelivery(res.data?.delivery || null);
        } catch { setDelivery(null); }
        finally { setLoaded(true); }
    }, [order?.id]);

    useEffect(() => { load(); }, [load, order?.status]);

    if (!loaded || !order) return null;
    const closed = ['completed', 'cancelled'].includes(String(order.status).toLowerCase());

    if (delivery) {
        return (
            <div className="space-y-4" data-testid="order-delivery">
                <RequestStatusCard deliveryId={delivery.id} onChanged={() => { load(); onChanged?.(); }} />
                {['accepted', 'in_transit'].includes(delivery.status) && (
                    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3"><LiveTrackingMap deliveryId={delivery.id} /></div>
                )}
            </div>
        );
    }

    if (closed) return null;

    if (!shop) {
        return order.delivery_requested ? (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 text-sm text-gray-600" data-testid="order-delivery">
                Delivery requested{order.delivery_fee ? ` · ${tzs(order.delivery_fee)} to the driver` : ''}. We call the nearest driver as soon as the shop confirms your order.
            </div>
        ) : null;
    }

    return (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5" data-testid="order-delivery">
            <div className="flex items-center gap-3 mb-2">
                <span className="w-9 h-9 rounded-lg bg-[#00D4AA]/10 text-[#00A886] flex items-center justify-center"><VehicleIcon type={order.delivery_vehicle_type || 'motorcycle'} /></span>
                <div className="flex-1">
                    <h3 className="text-sm font-semibold text-gray-900">Delivery</h3>
                    <p className="text-xs text-gray-500">
                        {order.delivery_requested
                            ? `The customer asked for delivery${order.delivery_vehicle_type ? ` by ${order.delivery_vehicle_type}` : ''}. Confirming the order calls the nearest driver, or request one now.`
                            : 'Send this order with a driver. The nearest one of the type you choose gets the job.'}
                    </p>
                </div>
                {order.delivery_fee ? <span className="text-sm font-bold text-gray-700">{tzs(order.delivery_fee)}</span> : null}
            </div>
            <button onClick={() => setOpen(true)} data-testid="order-request-driver"
                className="w-full py-2.5 rounded-xl bg-[#00D4AA] hover:bg-[#00B894] text-[#0A140C] text-sm font-bold">Request driver</button>
            <RequestDriverModal open={open} onClose={() => setOpen(false)} order={order} onRequested={() => { load(); onChanged?.(); }} />
        </div>
    );
}
