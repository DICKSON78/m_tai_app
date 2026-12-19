import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Search, Trash2, Eye, Send, CheckCircle2, AlertCircle, Plus, FileSpreadsheet, Download, X } from 'lucide-react';
import api from '../services/api';
import { personalApiPath } from '../services/personalMode';
import { useAuth } from '../contexts/AuthContext';
import SavedOrdersBar from './SavedOrdersBar';

function createEmptyRow(key) {
    return {
        key,
        query: '',
        product: null,
        unit: null,
        quantity: '',
        suggestions: [],
        searching: false,
        notListed: false,
        dropdownOpen: false,
    };
}

function unitPriceOf(product) {
    return Number(product?.price ?? product?.selling_price ?? product?.retail_price ?? 0);
}

/** Create Order §2/§4: units registered by the store (one → 2 columns, several → unit dropdown). */
function unitsOf(product) {
    return Array.isArray(product?.units) ? product.units : [];
}

function defaultUnit(product, label) {
    const units = unitsOf(product);
    if (!units.length) return null;
    return (label && units.find((u) => u.unit_label.toLowerCase() === String(label).toLowerCase())) || units.find((u) => u.is_default) || units[0];
}

function rowPrice(row) {
    return row.unit ? Number(row.unit.price) : unitPriceOf(row.product);
}

function rowUnitLabel(row) {
    return row.unit?.unit_label || row.product?.unit || '';
}

const IMPORT_STATUS = {
    matched: { label: 'Matched', cls: 'bg-[#00D4AA]/10 text-[#00A886]' },
    not_listed: { label: 'Not listed in this store', cls: 'bg-red-50 text-red-600' },
    ambiguous: { label: 'Choose product', cls: 'bg-amber-50 text-amber-700' },
    unit_not_registered: { label: 'Unit not sold here', cls: 'bg-amber-50 text-amber-700' },
    invalid_quantity: { label: 'Check quantity', cls: 'bg-amber-50 text-amber-700' },
};

function formatTZS(amount) {
    return `TZS ${Math.round(Number(amount || 0)).toLocaleString()}`;
}

export default function StoreCreateOrderPanel({ shop, onOrderCreated }) {
    const { user } = useAuth();
    const [rows, setRows] = useState([createEmptyRow(1)]);
    const [nextKey, setNextKey] = useState(2);
    const [mode, setMode] = useState('entry'); // 'entry' | 'preview' | 'direct_submit'
    const [customerName, setCustomerName] = useState(user?.name || '');
    const [customerPhone, setCustomerPhone] = useState(user?.phone || '');
    const [deliveryAddress, setDeliveryAddress] = useState('');
    const [paymentMethod, setPaymentMethod] = useState('mobile_money');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [submittedOrder, setSubmittedOrder] = useState(null);
    const [importing, setImporting] = useState(false);
    const [importResult, setImportResult] = useState(null);

    const anyMultiUnit = rows.some((r) => unitsOf(r.product).length > 1);

    // Create Order §3: match the file against THIS store only; nothing is submitted until the buyer confirms.
    const handleImport = async (file) => {
        setError('');
        setImporting(true);
        try {
            const fd = new FormData();
            fd.append('file', file);
            const res = await api.post(`/shops/${shop.id}/orders/import`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
            setImportResult(res.data);
        } catch (err) {
            setError(err?.response?.data?.message || 'Could not read that file.');
        } finally {
            setImporting(false);
        }
    };

    const addImportedRows = () => {
        const matched = (importResult?.rows || []).filter((r) => r.status === 'matched');
        setRows((prev) => {
            const kept = prev.filter((r) => r.product || r.query);
            let key = nextKey;
            const added = matched.map((r) => ({
                ...createEmptyRow(key++),
                query: r.product.name,
                product: r.product,
                unit: r.unit?.id ? r.unit : defaultUnit(r.product, r.unit?.unit_label),
                quantity: String(r.quantity),
            }));
            const next = [...kept, ...added, createEmptyRow(key++)];
            setNextKey(key);
            return next;
        });
        setImportResult(null);
    };

    useEffect(() => {
        if (user?.name) setCustomerName((prev) => prev || user.name);
        if (user?.phone) setCustomerPhone((prev) => prev || user.phone);
    }, [user]);

    const validItems = useMemo(
        () =>
            rows.filter(
                (r) => r.product && Number(r.quantity) > 0 && Number.isInteger(Number(r.quantity))
            ),
        [rows]
    );

    const loadSavedList = useCallback((list) => {
        const base = nextKey;
        const loaded = (list?.items || []).map((it, i) => ({
            ...createEmptyRow(base + i),
            query: it.name || '',
            product: { id: it.product_id, name: it.name, price: it.unit_price ?? 0, selling_price: it.unit_price ?? 0, unit: it.unit_label || it.unit },
            quantity: String(it.quantity),
        }));
        loaded.push(createEmptyRow(base + loaded.length));
        setRows(loaded);
        setNextKey(base + loaded.length + 1);
    }, [nextKey]);

    const grandTotal = useMemo(
        () =>
            validItems.reduce(
                (sum, r) => sum + rowPrice(r) * Number(r.quantity),
                0
            ),
        [validItems]
    );

    const searchStoreCatalog = useCallback(
        async (rowKey, searchTerm) => {
            const q = searchTerm.trim();
            if (!q) {
                setRows((prev) =>
                    prev.map((r) =>
                        r.key === rowKey
                            ? { ...r, suggestions: [], searching: false, notListed: false, dropdownOpen: false }
                            : r
                    )
                );
                return;
            }

            setRows((prev) =>
                prev.map((r) => (r.key === rowKey ? { ...r, searching: true, dropdownOpen: true } : r))
            );

            try {
                const res = await api.get(`/shops/${shop.id}/products`, {
                    params: {
                        search: q,
                        include_out_of_stock: 1,
                        per_page: 10,
                    },
                });
                const list = res.data?.data || [];
                setRows((prev) =>
                    prev.map((r) =>
                        r.key === rowKey
                            ? {
                                  ...r,
                                  suggestions: list,
                                  searching: false,
                                  notListed: list.length === 0,
                                  dropdownOpen: true,
                              }
                            : r
                    )
                );
            } catch {
                setRows((prev) =>
                    prev.map((r) =>
                        r.key === rowKey ? { ...r, suggestions: [], searching: false } : r
                    )
                );
            }
        },
        [shop.id]
    );

    const handleQueryChange = (rowKey, value) => {
        setError('');
        setRows((prev) =>
            prev.map((r) =>
                r.key === rowKey
                    ? {
                          ...r,
                          query: value,
                          product: null,
                          notListed: false,
                      }
                    : r
            )
        );
        searchStoreCatalog(rowKey, value);
    };

    const handleSelectProduct = (rowKey, product) => {
        setError('');
        setRows((prev) => {
            const updated = prev.map((r) =>
                r.key === rowKey
                    ? {
                          ...r,
                          query: product.name,
                          product,
                          unit: defaultUnit(product),
                          suggestions: [],
                          notListed: false,
                          dropdownOpen: false,
                      }
                    : r
            );
            return updated;
        });
    };

    const handleQuantityChange = (rowKey, rawValue) => {
        setError('');
        const cleaned = rawValue.replace(/[^0-9]/g, '');
        setRows((prev) => {
            const updated = prev.map((r) =>
                r.key === rowKey ? { ...r, quantity: cleaned } : r
            );
            const targetIndex = updated.findIndex((r) => r.key === rowKey);
            const target = updated[targetIndex];
            const isLastRow = targetIndex === updated.length - 1;

            if (isLastRow && target?.product && Number(cleaned) > 0) {
                const newKey = nextKey;
                setNextKey((k) => k + 1);
                return [...updated, createEmptyRow(newKey)];
            }
            return updated;
        });
    };

    const handleRemoveRow = (rowKey) => {
        setRows((prev) => {
            const remaining = prev.filter((r) => r.key !== rowKey);
            if (remaining.length === 0) {
                const newKey = nextKey;
                setNextKey((k) => k + 1);
                return [createEmptyRow(newKey)];
            }
            return remaining;
        });
    };

    const handleAddBlankRow = () => {
        const newKey = nextKey;
        setNextKey((k) => k + 1);
        setRows((prev) => [...prev, createEmptyRow(newKey)]);
    };

    const handleSubmitOrder = async (e) => {
        if (e) e.preventDefault();
        setError('');

        if (validItems.length === 0) {
            setError('Select at least one listed product from this store and enter a quantity.');
            return;
        }
        if (!customerName.trim() || !customerPhone.trim()) {
            setError('Please enter your contact name and phone number.');
            return;
        }

        setSubmitting(true);
        try {
            const payload = {
                customer_name: customerName.trim(),
                customer_phone: customerPhone.trim(),
                delivery_address: deliveryAddress.trim() || undefined,
                payment_method: paymentMethod,
                items: validItems.map((r) => ({
                    product_id: r.product.id,
                    quantity: Number(r.quantity),
                    ...(r.unit?.id ? { product_unit_id: r.unit.id } : {}),
                })),
            };
            const res = await api.post(personalApiPath(`/shops/${shop.id}/orders`), payload);
            const data = res.data?.data || res.data;
            const order = (data.orders && data.orders[0]) || data;
            setSubmittedOrder(order);
            if (onOrderCreated) onOrderCreated(order);
        } catch (err) {
            setError(
                err?.response?.data?.message ||
                    'Could not submit order. Please check your items and try again.'
            );
        } finally {
            setSubmitting(false);
        }
    };

    if (submittedOrder) {
        return (
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-8 text-center">
                <div className="w-16 h-16 rounded-full bg-[#00D4AA]/15 flex items-center justify-center mx-auto mb-4 text-[#00A886]">
                    <CheckCircle2 size={32} />
                </div>
                <h3 className="text-xl font-bold text-gray-900">Order Sent to {shop.business_name}</h3>
                {submittedOrder.transaction_code && (
                    <p className="text-sm font-mono font-semibold text-[#00A886] mt-1">
                        {submittedOrder.transaction_code}
                    </p>
                )}
                <p className="text-sm text-gray-500 max-w-md mx-auto mt-2">
                    Your order has been submitted. The store will confirm stock availability for each item next.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                    <button
                        type="button"
                        onClick={() => {
                            setSubmittedOrder(null);
                            setRows([createEmptyRow(nextKey)]);
                            setNextKey((k) => k + 1);
                            setMode('entry');
                        }}
                        className="px-5 py-2.5 bg-gray-100 text-gray-700 rounded-xl text-sm font-semibold hover:bg-gray-200 transition"
                    >
                        Create Another Order
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                    <h2 className="text-base font-bold text-gray-900">
                        Create Order · {shop.business_name}
                    </h2>
                    <p className="text-xs text-gray-500">
                        Type products listed in this store, enter quantity, then preview or submit. Submission is followed by store stock confirmation.
                    </p>
                </div>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-[#00D4AA]/10 text-[#00A886] self-start">
                    {validItems.length} {validItems.length === 1 ? 'item' : 'items'} · {formatTZS(grandTotal)}
                </span>
            </div>

            {user && mode === 'entry' && (shop?.id ?? shop?.business_id) && (
                <SavedOrdersBar
                    shopId={shop.id ?? shop.business_id}
                    items={validItems.map((r) => ({ product_id: Number(r.product.id), quantity: Number(r.quantity), unit_label: rowUnitLabel(r) || undefined }))}
                    onLoad={loadSavedList}
                    onNew={() => { setRows([createEmptyRow(nextKey)]); setNextKey((k) => k + 1); }}
                />
            )}

            {error && (
                <div className="mx-6 mt-4 bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-center gap-2 text-xs text-red-700">
                    <AlertCircle size={16} className="shrink-0" />
                    <span>{error}</span>
                </div>
            )}

            {mode === 'preview' ? (
                <form onSubmit={handleSubmitOrder} className="p-6 space-y-6">
                    <div className="overflow-x-auto border border-gray-200 rounded-xl">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="bg-gray-50 border-b border-gray-200 text-left">
                                    <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Product</th>
                                    <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Qty / Unit</th>
                                    <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase text-right">Unit Price</th>
                                    <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase text-right">Total</th>
                                    <th className="px-4 py-3 text-xs font-semibold text-gray-500 uppercase text-right">Remove</th>
                                </tr>
                            </thead>
                            <tbody>
                                {validItems.map((row) => {
                                    const price = rowPrice(row);
                                    const qty = Number(row.quantity);
                                    return (
                                        <tr key={row.key} className="border-b border-gray-100">
                                            <td className="px-4 py-3 font-medium text-gray-900">
                                                {row.product.name}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="inline-flex items-center gap-2">
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        value={row.quantity}
                                                        onChange={(e) => handleQuantityChange(row.key, e.target.value)}
                                                        className="w-20 px-2.5 py-1.5 border border-gray-300 rounded-lg text-sm text-center"
                                                    />
                                                    {rowUnitLabel(row) && (
                                                        <span className="text-xs text-gray-500">{rowUnitLabel(row)}</span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 text-right text-gray-600">{formatTZS(price)}</td>
                                            <td className="px-4 py-3 text-right font-semibold text-gray-900">
                                                {formatTZS(price * qty)}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveRow(row.key)}
                                                    className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition"
                                                    title="Remove item"
                                                >
                                                    <Trash2 size={15} />
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                            <tfoot>
                                <tr className="bg-[#00D4AA]/5">
                                    <td colSpan={3} className="px-4 py-3 font-bold text-gray-900 text-right">
                                        GRAND TOTAL
                                    </td>
                                    <td className="px-4 py-3 font-bold text-[#00A886] text-right text-base">
                                        {formatTZS(grandTotal)}
                                    </td>
                                    <td />
                                </tr>
                            </tfoot>
                        </table>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-xl border border-gray-200">
                        <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">Contact Name *</label>
                            <input
                                type="text"
                                value={customerName}
                                onChange={(e) => setCustomerName(e.target.value)}
                                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm"
                                required
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">Phone Number *</label>
                            <input
                                type="text"
                                value={customerPhone}
                                onChange={(e) => setCustomerPhone(e.target.value)}
                                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm"
                                required
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">Delivery Address</label>
                            <input
                                type="text"
                                value={deliveryAddress}
                                onChange={(e) => setDeliveryAddress(e.target.value)}
                                placeholder="Street, area or pickup note"
                                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">Payment Method</label>
                            <select
                                value={paymentMethod}
                                onChange={(e) => setPaymentMethod(e.target.value)}
                                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm"
                            >
                                <option value="mobile_money">Mobile Money</option>
                                <option value="cash">Cash on Delivery</option>
                                <option value="card">Bank Card</option>
                            </select>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <button
                            type="button"
                            onClick={() => setMode('entry')}
                            className="px-4 py-2.5 bg-gray-100 text-gray-700 rounded-xl text-sm font-semibold hover:bg-gray-200 transition"
                        >
                            ← Back to Edit
                        </button>
                        <button
                            type="submit"
                            disabled={submitting || validItems.length === 0}
                            className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#00D4AA] hover:bg-[#00B894] text-white rounded-xl text-sm font-bold transition shadow-sm disabled:opacity-50"
                        >
                            <Send size={15} />
                            {submitting ? 'Submitting...' : 'Submit Order to Store'}
                        </button>
                    </div>
                </form>
            ) : (
                <div className="p-6 space-y-5">
                    <div className="border border-gray-200 rounded-xl overflow-visible">
                        <div className="grid grid-cols-12 bg-gray-50 border-b border-gray-200 px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                            <div className={anyMultiUnit ? 'col-span-5' : 'col-span-8'}>Product / Size</div>
                            {anyMultiUnit && <div className="col-span-3">Selling unit</div>}
                            <div className="col-span-4 text-right">Quantity</div>
                        </div>

                        <div className="divide-y divide-gray-100">
                            {rows.map((row) => {
                                const price = row.product ? rowPrice(row) : 0;
                                const units = unitsOf(row.product);
                                const multi = units.length > 1;
                                return (
                                    <div key={row.key} data-testid="order-row" className="grid grid-cols-12 gap-3 px-4 py-3 items-start relative">
                                        <div className={`${anyMultiUnit ? (multi ? 'col-span-5' : 'col-span-8') : 'col-span-8'} relative`}>
                                            <div className="relative">
                                                <Search size={14} className="absolute left-3 top-3 text-gray-400 pointer-events-none" />
                                                <input
                                                    type="text"
                                                    value={row.query}
                                                    onChange={(e) => handleQueryChange(row.key, e.target.value)}
                                                    onFocus={() => {
                                                        if (row.suggestions.length > 0) {
                                                            setRows((prev) =>
                                                                prev.map((r) =>
                                                                    r.key === row.key ? { ...r, dropdownOpen: true } : r
                                                                )
                                                            );
                                                        }
                                                    }}
                                                    placeholder="Type product listed in this store..."
                                                    className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-[#00D4AA] focus:border-[#00D4AA] outline-none"
                                                />
                                            </div>

                                            {row.product && (
                                                <p className="text-xs text-gray-400 mt-1 pl-1">
                                                    {formatTZS(price)}
                                                    {rowUnitLabel(row) ? ` / ${rowUnitLabel(row)}` : ''}
                                                    {row.product.in_stock === false ? ' · Store will confirm availability' : ''}
                                                </p>
                                            )}

                                            {!row.product && row.notListed && (
                                                <p className="text-xs text-red-500 mt-1 pl-1">
                                                    Not listed in this store
                                                </p>
                                            )}

                                            {row.dropdownOpen && (row.searching || row.suggestions.length > 0) && (
                                                <div className="absolute left-0 right-0 top-11 z-30 bg-white border border-gray-200 rounded-xl shadow-lg max-h-52 overflow-y-auto">
                                                    {row.searching ? (
                                                        <div className="px-3 py-2.5 text-xs text-gray-400">
                                                            Searching {shop.business_name}...
                                                        </div>
                                                    ) : (
                                                        row.suggestions.map((prod) => (
                                                            <button
                                                                key={prod.id}
                                                                type="button"
                                                                onClick={() => handleSelectProduct(row.key, prod)}
                                                                className="w-full text-left px-3 py-2.5 hover:bg-[#00D4AA]/10 transition flex items-center justify-between gap-2 border-b border-gray-50 last:border-b-0"
                                                            >
                                                                <span className="text-sm font-medium text-gray-800 truncate">
                                                                    {prod.name}
                                                                </span>
                                                                <span className="text-xs font-semibold text-[#00A886] shrink-0">
                                                                    {formatTZS(unitPriceOf(prod))}
                                                                    {prod.unit ? ` / ${prod.unit}` : ''}
                                                                </span>
                                                            </button>
                                                        ))
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        {multi && (
                                            <div className="col-span-3">
                                                <select
                                                    data-testid="unit-select"
                                                    value={row.unit?.id ?? ''}
                                                    onChange={(e) => {
                                                        const u = units.find((x) => String(x.id) === e.target.value);
                                                        setRows((prev) => prev.map((r) => (r.key === row.key ? { ...r, unit: u || null } : r)));
                                                    }}
                                                    className="w-full px-2.5 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:ring-2 focus:ring-[#00D4AA] outline-none"
                                                >
                                                    {units.map((u) => (
                                                        <option key={u.id} value={u.id}>{u.unit_label} — {formatTZS(u.price)}</option>
                                                    ))}
                                                </select>
                                            </div>
                                        )}
                                        <div className="col-span-4 flex items-center justify-end gap-2">
                                            <input
                                                type="number"
                                                min="1"
                                                value={row.quantity}
                                                onChange={(e) => handleQuantityChange(row.key, e.target.value)}
                                                placeholder="Qty..."
                                                disabled={!row.product}
                                                className="w-20 px-2.5 py-2 border border-gray-200 rounded-lg text-sm text-center disabled:bg-gray-50 disabled:text-gray-400 focus:ring-2 focus:ring-[#00D4AA] outline-none"
                                            />
                                            {rows.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveRow(row.key)}
                                                    className="p-2 text-gray-400 hover:text-red-500 rounded-lg transition"
                                                    title="Remove row"
                                                >
                                                    <Trash2 size={15} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <button
                            type="button"
                            onClick={handleAddBlankRow}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00A886] hover:underline"
                        >
                            <Plus size={14} /> Add another product row
                        </button>
                        <div className="flex items-center gap-3">
                            <a href={`/api/public/shops/${shop.id}/order-template`} className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700">
                                <Download size={13} /> Template
                            </a>
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 cursor-pointer hover:bg-gray-50">
                                <FileSpreadsheet size={14} className="text-[#00A886]" /> {importing ? 'Reading…' : 'Upload Excel'}
                                <input data-testid="excel-upload" type="file" accept=".xlsx,.xls,.csv" className="hidden" disabled={importing} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleImport(f); }} />
                            </label>
                        </div>
                    </div>

                    {importResult && (
                        <div data-testid="import-preview" className="border border-gray-200 rounded-xl overflow-hidden">
                            <div className="flex items-center justify-between px-4 py-3 bg-gray-50 border-b border-gray-200">
                                <div>
                                    <p className="text-sm font-semibold text-gray-900">Excel preview · {importResult.summary.matched} of {importResult.summary.total} matched</p>
                                    <p className="text-xs text-gray-500">{importResult.notice}</p>
                                </div>
                                <button type="button" onClick={() => setImportResult(null)} aria-label="Close preview"><X size={16} className="text-gray-400" /></button>
                            </div>
                            <div className="max-h-64 overflow-y-auto divide-y divide-gray-100">
                                {importResult.rows.map((r) => {
                                    const st = IMPORT_STATUS[r.status] || IMPORT_STATUS.not_listed;
                                    return (
                                        <div key={r.row} className="px-4 py-2.5 flex items-center gap-3 text-sm">
                                            <span className="text-xs text-gray-400 w-8">#{r.row}</span>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-gray-900 truncate">{r.product?.name || [r.input.product, r.input.size].filter(Boolean).join(' ')}</p>
                                                <p className="text-xs text-gray-500">
                                                    {r.input.qty || '—'} {r.unit?.unit_label || r.input.unit || ''}
                                                    {r.unit ? ` · ${formatTZS(r.unit.price)}` : ''}
                                                    {r.message && r.status !== 'matched' ? ` · ${r.message}` : ''}
                                                </p>
                                            </div>
                                            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${st.cls}`}>{st.label}</span>
                                        </div>
                                    );
                                })}
                            </div>
                            <div className="flex justify-end gap-2 px-4 py-3 border-t border-gray-100">
                                <button type="button" onClick={() => setImportResult(null)} className="px-4 py-2 text-xs font-semibold text-gray-600">Discard</button>
                                <button type="button" data-testid="import-add" disabled={!importResult.summary.matched} onClick={addImportedRows}
                                    className="px-4 py-2 rounded-lg bg-[#00D4AA] text-white text-xs font-bold disabled:opacity-50">
                                    Add {importResult.summary.matched} matched to order
                                </button>
                            </div>
                        </div>
                    )}

                    {mode === 'direct_submit' && (
                        <form onSubmit={handleSubmitOrder} className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-gray-50 p-4 rounded-xl border border-gray-200">
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">Contact Name *</label>
                                <input
                                    type="text"
                                    value={customerName}
                                    onChange={(e) => setCustomerName(e.target.value)}
                                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm"
                                    required
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">Phone Number *</label>
                                <input
                                    type="text"
                                    value={customerPhone}
                                    onChange={(e) => setCustomerPhone(e.target.value)}
                                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm"
                                    required
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">Delivery Address</label>
                                <input
                                    type="text"
                                    value={deliveryAddress}
                                    onChange={(e) => setDeliveryAddress(e.target.value)}
                                    placeholder="Street, area or pickup note"
                                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">Payment Method</label>
                                <select
                                    value={paymentMethod}
                                    onChange={(e) => setPaymentMethod(e.target.value)}
                                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm"
                                >
                                    <option value="mobile_money">Mobile Money</option>
                                    <option value="cash">Cash on Delivery</option>
                                    <option value="card">Bank Card</option>
                                </select>
                            </div>
                            <div className="sm:col-span-2 flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setMode('entry')}
                                    className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg text-xs font-semibold"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={submitting || validItems.length === 0}
                                    className="inline-flex items-center gap-2 px-5 py-2 bg-[#00D4AA] hover:bg-[#00B894] text-white rounded-lg text-xs font-bold disabled:opacity-50"
                                >
                                    <Send size={14} /> {submitting ? 'Submitting...' : 'Confirm & Send'}
                                </button>
                            </div>
                        </form>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-gray-100">
                        <button
                            type="button"
                            disabled={validItems.length === 0}
                            onClick={() => setMode('preview')}
                            className="inline-flex items-center gap-2 px-5 py-2.5 bg-white border border-gray-300 text-gray-800 rounded-xl text-sm font-semibold hover:bg-gray-50 transition disabled:opacity-50"
                        >
                            <Eye size={15} /> Preview Order
                        </button>
                        <button
                            type="button"
                            disabled={validItems.length === 0}
                            onClick={() => setMode('direct_submit')}
                            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#00D4AA] hover:bg-[#00B894] text-white rounded-xl text-sm font-bold transition shadow-sm disabled:opacity-50"
                        >
                            <Send size={15} /> Submit Without Preview
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
