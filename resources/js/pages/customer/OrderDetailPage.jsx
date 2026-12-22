import { confirmDialog } from '../../services/dialog';
import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { isPersonalPath, personalApiPath } from '../../services/personalMode';
import { X, RotateCcw, CheckCircle, ClipboardList, Check, Truck, Home, XCircle } from 'lucide-react';
import CustomerPageHeader from '../../components/CustomerPageHeader';
import { FileText } from 'lucide-react';
import OrderDeliverySection from '../../components/delivery/OrderDeliverySection';

const STATUS_CONFIG = {
    pending: { label: 'Pending', badge: 'badge badge-yellow' },
    confirmed: { label: 'Confirmed', badge: 'badge badge-blue' },
    processing: { label: 'Processing', badge: 'badge badge-purple' },
    completed: { label: 'Completed', badge: 'badge badge-green' },
    cancelled: { label: 'Cancelled', badge: 'badge badge-red' },
    delivered: { label: 'Delivered', badge: 'badge badge-indigo' },
    shipped: { label: 'Shipped', badge: 'badge badge-cyan' },
};

const PAYMENT_STATUS_CONFIG = {
    paid: { label: 'Paid', badge: 'badge badge-green' },
    pending: { label: 'Pending', badge: 'badge badge-yellow' },
    unpaid: { label: 'Unpaid', badge: 'badge badge-orange' },
    failed: { label: 'Failed', badge: 'badge badge-red' },
    refunded: { label: 'Refunded', badge: 'badge badge-indigo' },
};

const PAYMENT_METHOD_LABELS = {
    mobile_money: 'Mobile Money',
    bank_card: 'Bank Card',
    cash: 'M-Pesa',
};

const STOCK_STATUS_MAP = {
    pending: { label: 'Awaiting store confirmation', badge: 'badge badge-yellow' },
    available: { label: 'Available', badge: 'badge badge-green' },
    partially_available: { label: 'Partially available', badge: 'badge badge-purple' },
    out_of_stock: { label: 'Out of stock', badge: 'badge badge-red' },
};

const TRACK_STEPS = [
    { key: 'placed', label: 'Order Placed', desc: 'We received your order', Icon: ClipboardList },
    { key: 'confirmed', label: 'Confirmed', desc: 'Shop accepted your order', Icon: Check },
    { key: 'shipped', label: 'On the Way', desc: 'Your products are moving', Icon: Truck },
    { key: 'delivered', label: 'Delivered', desc: 'Enjoy your products', Icon: Home },
];

const STEP_INDEX = {
    pending: 0,
    confirmed: 1,
    processing: 1,
    shipped: 2,
    completed: 3,
    delivered: 3,
};

function OrderTracker({ status }) {
    if (status === 'cancelled') {
        return (
            <div className="bg-white rounded-2xl border border-red-200 shadow-sm p-5 mb-4">
                <div className="flex items-center gap-3">
                    <span className="w-10 h-10 rounded-full bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                        <XCircle size={20} />
                    </span>
                    <div>
                        <h2 className="font-bold text-gray-900">Order Cancelled</h2>
                        <p className="text-sm text-gray-500">This order was cancelled and will not be delivered.</p>
                    </div>
                </div>
            </div>
        );
    }

    const current = STEP_INDEX[status] ?? 0;

    return (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 mb-4">
            <h2 className="font-bold text-gray-900 mb-1">Track Your Order</h2>
            <p className="text-sm text-gray-500 mb-5">Follow your products step by step until they arrive.</p>
            <div className="overflow-x-auto">
                <div className="flex items-start min-w-[560px]">
                    {TRACK_STEPS.map((step, i) => {
                        const done = i < current;
                        const active = i === current;
                        const { Icon } = step;
                        return (
                            <div key={step.key} className="flex-1 flex items-start last:flex-none">
                                <div className="flex flex-col items-center text-center w-full">
                                    <span
                                        className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-all ${
                                            done
                                                ? 'bg-[#00D4AA] text-white'
                                                : active
                                                    ? 'bg-[#00D4AA]/15 text-[#00B894] ring-4 ring-[#00D4AA]/20'
                                                    : 'bg-gray-100 text-gray-400'
                                        }`}
                                    >
                                        {done ? <Check size={20} strokeWidth={3} /> : <Icon size={20} />}
                                    </span>
                                    <p className={`text-xs font-bold mt-2 ${i <= current ? 'text-gray-900' : 'text-gray-400'}`}>
                                        {step.label}
                                    </p>
                                    <p className="text-[11px] text-gray-400 mt-0.5 hidden sm:block">{step.desc}</p>
                                </div>
                                {i < TRACK_STEPS.length - 1 && (
                                    <div className={`h-0.5 flex-1 mx-2 mt-[22px] rounded-full ${i < current ? 'bg-[#00D4AA]' : 'bg-gray-200'}`} />
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}

export default function OrderDetailPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const base = isPersonalPath() ? '/personal' : '/customer';

    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [cancelling, setCancelling] = useState(false);
    const [reordering, setReordering] = useState(false);
    const [message, setMessage] = useState('');

    useEffect(() => {
        fetchOrder();
    }, [id]);

    const fetchOrder = async () => {
        setLoading(true);
        setError('');
        try {
            const res = await api.get(personalApiPath(`/orders/${id}`));
            setOrder(res.data.data || res.data);
        } catch {
            setError('Failed to fetch order details.');
        } finally {
            setLoading(false);
        }
    };

    const formatDate = (dateStr) => {
        if (!dateStr) return '-';
        try {
            return new Date(dateStr).toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
            });
        } catch {
            return dateStr;
        }
    };

    const formatPrice = (price) => `TZS ${Number(price || 0).toLocaleString()}`;

    const handleCancel = async () => {
        if (!(await confirmDialog('Are you sure you want to cancel this order?'))) return;
        setCancelling(true);
        try {
            await api.post(personalApiPath(`/customer/orders/${id}/cancel`));
            setMessage('Order cancelled successfully.');
            fetchOrder();
        } catch (err) {
            alert(err.response?.data?.message || 'Failed to cancel order.');
        } finally {
            setCancelling(false);
        }
    };

    const handleReorder = async () => {
        setReordering(true);
        try {
            const res = await api.get(personalApiPath(`/customer/orders/${id}/reorder`));
            setMessage(`Items added to cart! (${res.data.cart_count} items)`);
        } catch (err) {
            alert(err.response?.data?.message || 'Failed to reorder.');
        } finally {
            setReordering(false);
        }
    };

    const getStatusConfig = (status) => STATUS_CONFIG[status] || { label: status, badge: 'badge badge-gray' };
    const getPaymentStatusConfig = (status) => PAYMENT_STATUS_CONFIG[status] || { label: status, badge: 'badge badge-gray' };

    if (loading) {
        return (
            <div>
                <div className="flex items-center justify-center h-64">
                    <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div>
                <div className="max-w-3xl mx-auto px-4 py-16 text-center">
                    <div className="bg-red-50 border border-red-200 text-red-700 px-6 py-4 rounded-2xl mb-6">
                        {error}
                    </div>
                    <Link
                        to={`${base}/orders`}
                        className="btn-primary inline-flex"
                    >
                        Back to Orders
                    </Link>
                </div>
            </div>
        );
    }

    if (!order) return null;

    const status = getStatusConfig(order.status);
    const payStatus = getPaymentStatusConfig(order.payment_status);
    const stockStatus = STOCK_STATUS_MAP[order.stock_status] || STOCK_STATUS_MAP.pending;
    const items = order.items || order.order_items || [];
    const subtotal = order.subtotal || order.sub_total || items.reduce((sum, item) => {
        return sum + (parseFloat(item.selling_price || item.price || 0) * parseInt(item.quantity || 1, 10));
    }, 0);
    const discount = order.discount || 0;
    const tax = order.tax || 0;
    const total = order.total || order.total_amount || (subtotal - discount + tax);

    const timeline = order.timeline || order.status_history || order.statuses || [];

    return (
        <div>
            <CustomerPageHeader
                title="Order Details"
                subtitle={order.transaction_code || order.code || `Order #${order.id}`}
            />
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 mb-4">
                <div className="flex items-center gap-2 text-sm text-gray-500">
                    <Link to={`${base}/orders`} className="hover:text-primary transition">Orders</Link>
                    <span>/</span>
                    <span className="text-gray-900 font-medium">
                        {order.transaction_code || order.code || `Order #${order.id}`}
                    </span>
                </div>
                <div className="mt-2">
                    <h1 className="text-xl font-black text-gray-900">
                        Order {order.transaction_code || order.code || `#${order.id}`}
                    </h1>
                    <p className="text-sm text-gray-500 mt-0.5">
                        Created: {formatDate(order.created_at || order.date)}
                    </p>
                </div>
                <div className="mt-3 flex items-center flex-wrap gap-2">
                    <span className={status.badge}>
                        {status.label}
                    </span>
                    <span className={payStatus.badge}>
                        {payStatus.label}
                    </span>
                    <span className={stockStatus.badge}>
                        {stockStatus.label}
                    </span>
                    {['pending', 'confirmed'].includes(order.status) && (
                        <button
                            onClick={handleCancel}
                            disabled={cancelling}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 disabled:opacity-50 transition-colors"
                        >
                            <X size={14} />
                            {cancelling ? 'Cancelling...' : 'Cancel Order'}
                        </button>
                    )}
                    {order.status === 'completed' && (
                        <button
                            onClick={handleReorder}
                            disabled={reordering}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#00D4AA] bg-[#d0f9f1] rounded-lg hover:bg-[#b0f2e3] disabled:opacity-50 transition-colors"
                        >
                            <RotateCcw size={14} />
                            {reordering ? 'Adding...' : 'Reorder'}
                        </button>
                    )}
                    <button
                        onClick={() => navigate(`${base}/orders/${id}/invoice`)}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white rounded-lg transition-colors"
                        style={{ background: 'linear-gradient(135deg, #00D4AA, #00b894)' }}
                    >
                        <FileText size={14} />
                        Invoice
                    </button>
                </div>

                {message && (
                    <div className="mt-4 flex items-center gap-2 bg-[#d0f9f1] text-[#006b53] px-4 py-2.5 rounded-lg text-sm">
                        <CheckCircle size={16} />
                        {message}
                        <button onClick={() => setMessage('')} className="ml-auto text-[#006b53]/60 hover:text-[#006b53]">
                            <X size={14} />
                        </button>
                    </div>
                )}
            </div>

            <div className="pb-6">
                <OrderTracker status={order.status} />
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    <div className="lg:col-span-2 space-y-6">
                        <OrderDeliverySection order={order} />
                        {order.shop_name && (
                            <div className="card">
                                <h2 className="text-sm font-semibold text-gray-500 uppercase mb-3">Shop</h2>
                                <div className="flex items-center space-x-3">
                                    <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center shrink-0">
                                        <span className="text-primary font-bold text-sm">
                                            {order.shop_name?.charAt(0)?.toUpperCase()}
                                        </span>
                                    </div>
                                    <div>
                                        <p className="font-semibold text-gray-800">{order.shop_name}</p>
                                        {order.shop_code && (
                                            <p className="text-xs text-gray-500">{order.shop_code}</p>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="re-table-wrap">
                            <div className="px-6 py-4 bg-gray-50 border-b border-gray-200">
                                <h2 className="text-sm font-semibold text-gray-700">Ordered Items</h2>
                            </div>

                            <div className="overflow-x-auto">
                                <table className="re-table">
                                    <thead>
                                        <tr className="border-b border-gray-200">
                                            <th className="text-left py-3 px-6 font-medium text-gray-500">Product</th>
                                            <th className="text-center py-3 px-4 font-medium text-gray-500">Requested</th>
                                            <th className="text-center py-3 px-4 font-medium text-gray-500">Store Feedback</th>
                                            <th className="text-right py-3 px-4 font-medium text-gray-500">Unit Price</th>
                                            <th className="text-right py-3 px-6 font-medium text-gray-500">Total</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {items.map((item, index) => {
                                            const price = parseFloat(item.selling_price || item.price || 0);
                                            const qty = parseInt(item.quantity || 1, 10);
                                            const lineTotal = price * qty;
                                            const itemStock = STOCK_STATUS_MAP[item.availability_status] || STOCK_STATUS_MAP.pending;
                                            const confirmedQty = item.confirmed_quantity;
                                            return (
                                                <tr key={item.id || index} className="border-b border-gray-100 last:border-0">
                                                    <td className="py-4 px-6">
                                                        <div className="flex items-center space-x-3">
                                                            <div className="w-10 h-10 rounded-lg overflow-hidden bg-gray-100 shrink-0">
                                                                {item.image || item.product?.image ? (
                                                                    <img
                                                                        src={item.image_url || item.product?.image_url || `/storage/${item.image || item.product?.image}`}
                                                                        alt={item.name || item.product?.name}
                                                                        className="w-full h-full object-cover"
                                                                    />
                                                                ) : (
                                                                    <div className="w-full h-full flex items-center justify-center">
                                                                        <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                                                        </svg>
                                                                    </div>
                                                                )}
                                                            </div>
                                                            <span className="font-medium text-gray-800">
                                                                {item.name || item.product?.name}
                                                            </span>
                                                        </div>
                                                    </td>
                                                    <td className="py-4 px-4 text-center text-gray-700">{qty}</td>
                                                    <td className="py-4 px-4 text-center">
                                                        <span className={itemStock.badge}>{itemStock.label}</span>
                                                        {confirmedQty !== null && confirmedQty !== undefined && Number(confirmedQty) !== qty ? (
                                                            <p className="text-[11px] text-gray-500 mt-1">Confirmed: {confirmedQty}</p>
                                                        ) : null}
                                                    </td>
                                                    <td className="py-4 px-4 text-right text-gray-700">{formatPrice(price)}</td>
                                                    <td className="py-4 px-6 text-right font-semibold text-gray-800">{formatPrice(lineTotal)}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {timeline.length > 0 && (
                            <div className="card">
                                <h2 className="text-sm font-semibold text-gray-500 uppercase mb-4">Order History</h2>
                                <div className="relative">
                                    <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-200"></div>
                                    <div className="space-y-6">
                                        {timeline.map((event, index) => {
                                            const eventStatus = getStatusConfig(event.status || event.new_status);
                                            return (
                                                <div key={event.id || index} className="relative flex items-start space-x-4">
                                                    <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 z-10 ${
                                                        index === 0 ? 'bg-primary text-white' : 'bg-gray-100 text-gray-500'
                                                    }`}>
                                                        <span className="text-xs font-bold">
                                                            {timeline.length - index}
                                                        </span>
                                                    </div>
                                                    <div className="flex-1 pb-2">
                                                        <div className="flex items-center space-x-2">
                                                            <p className="font-medium text-gray-800 text-sm">
                                                                {eventStatus.label}
                                                            </p>
                                                            {event.note && (
                                                                <span className="text-xs text-gray-400">
                                                                    — {event.note}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="text-xs text-gray-500 mt-0.5">
                                                            {formatDate(event.created_at || event.date)}
                                                        </p>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="space-y-6">
                        <div className="card">
                            <h2 className="text-sm font-semibold text-gray-500 uppercase mb-4">Payment Details</h2>
                            <dl className="space-y-3">
                                <div className="flex justify-between">
                                    <dt className="text-sm text-gray-500">Payment Method</dt>
                                    <dd className="text-sm font-medium text-gray-800">
                                        {PAYMENT_METHOD_LABELS[order.payment_method] || order.payment_method || '-'}
                                    </dd>
                                </div>
                                <div className="flex justify-between">
                                    <dt className="text-sm text-gray-500">Payment Status</dt>
                                    <dd>
                                        <span className={payStatus.badge}>
                                            {payStatus.label}
                                        </span>
                                    </dd>
                                </div>
                                {order.paid_at && (
                                    <div className="flex justify-between">
                                        <dt className="text-sm text-gray-500">Payment Date</dt>
                                        <dd className="text-sm font-medium text-gray-800">{formatDate(order.paid_at)}</dd>
                                    </div>
                                )}
                            </dl>
                        </div>

                        <div className="card">
                            <h2 className="text-sm font-semibold text-gray-500 uppercase mb-4">Cost Summary</h2>
                            <dl className="space-y-3">
                                <div className="flex justify-between">
                                    <dt className="text-sm text-gray-500">Product</dt>
                                    <dd className="text-sm text-gray-800">{formatPrice(subtotal)}</dd>
                                </div>
                                {discount > 0 && (
                                    <div className="flex justify-between">
                                        <dt className="text-sm text-gray-500">Discount</dt>
                                        <dd className="text-sm text-green-600">-{formatPrice(discount)}</dd>
                                    </div>
                                )}
                                {tax > 0 && (
                                    <div className="flex justify-between">
                                        <dt className="text-sm text-gray-500">Tax</dt>
                                        <dd className="text-sm text-gray-800">{formatPrice(tax)}</dd>
                                    </div>
                                )}
                                {order.shipping_cost > 0 && (
                                    <div className="flex justify-between">
                                        <dt className="text-sm text-gray-500">Shipping</dt>
                                        <dd className="text-sm text-gray-800">{formatPrice(order.shipping_cost)}</dd>
                                    </div>
                                )}
                                <div className="border-t border-gray-200 pt-3">
                                    <div className="flex justify-between">
                                        <dt className="font-semibold text-gray-800">Total</dt>
                                        <dd className="text-lg font-bold text-primary">{formatPrice(total)}</dd>
                                    </div>
                                </div>
                            </dl>
                        </div>

                        <Link
                            to={`${base}/orders`}
                            className="block text-center text-sm text-primary hover:underline"
                        >
                            ← Back to Orders
                        </Link>
                    </div>
                </div>
            </div>
        </div>
    );
}
