import React, { useState } from 'react';
import { KeyRound, X, CheckCircle2, XCircle } from 'lucide-react';
import api from '../services/api';

/** Create Order §9: key icon on the store page → enter store-issued code → read-only availability. */
export default function TrustedStockButton({ businessId }) {
    const [open, setOpen] = useState(false);
    const [code, setCode] = useState('');
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const close = () => { setOpen(false); setData(null); setCode(''); setError(''); };

    const unlock = async (e) => {
        e.preventDefault();
        setBusy(true); setError('');
        try {
            const res = await api.post(`/shops/${businessId}/trusted-view`, { code: code.trim() });
            setData(res.data);
        } catch (err) {
            setError(err?.response?.status === 429 ? 'Too many attempts. Please wait a minute.' : (err?.response?.data?.message || 'Could not open the stock view.'));
        } finally { setBusy(false); }
    };

    return (
        <>
            <button type="button" data-testid="trusted-stock-open" onClick={() => setOpen(true)} title="Trusted stock view" aria-label="Trusted stock view"
                className="h-10 w-10 rounded-full border border-gray-200 bg-white flex items-center justify-center hover:bg-gray-50">
                <KeyRound size={17} className="text-[#00A886]" />
            </button>
            {open && (
                <div className="fixed inset-0 z-[60] bg-black/40 flex items-center justify-center p-4" onClick={close}>
                    <div className="bg-white rounded-2xl w-full max-w-md max-h-[85vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                            <div className="flex items-center gap-2"><KeyRound size={18} className="text-[#00A886]" /><p className="font-semibold text-gray-900">{data ? data.business?.name : 'Trusted stock view'}</p></div>
                            <button onClick={close} aria-label="Close"><X size={18} className="text-gray-400" /></button>
                        </div>
                        {!data ? (
                            <form onSubmit={unlock} className="p-5 space-y-3">
                                <p className="text-sm text-gray-600">Enter the access code this store gave you. It only works on your account.</p>
                                <input data-testid="trusted-code" autoFocus value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="XXXX-XXXX"
                                    className="w-full px-4 py-3 border border-gray-200 rounded-lg text-center text-lg tracking-widest font-semibold focus:outline-none focus:ring-2 focus:ring-[#00D4AA]/30" />
                                {error && <p className="text-sm text-red-600">{error}</p>}
                                <button disabled={busy || code.trim().length < 4} className="w-full py-3 rounded-lg bg-[#00A886] text-white font-semibold disabled:opacity-50">{busy ? 'Checking…' : 'View availability'}</button>
                            </form>
                        ) : (
                            <div className="overflow-y-auto p-2" data-testid="trusted-list">
                                <p className="px-3 py-2 text-xs text-gray-500">Read-only. Shows availability only.</p>
                                {data.items.map((i) => (
                                    <div key={i.id} className="flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-gray-50">
                                        <span className="text-sm text-gray-900">{i.name}{i.unit ? <span className="text-gray-400"> · {i.unit}</span> : null}</span>
                                        {i.status === 'in_stock'
                                            ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#00A886]"><CheckCircle2 size={14} /> In stock</span>
                                            : <span className="inline-flex items-center gap-1 text-xs font-semibold text-gray-400"><XCircle size={14} /> Out of stock</span>}
                                    </div>
                                ))}
                                <button onClick={close} className="w-full mt-2 py-2.5 text-sm font-semibold text-gray-600">Close</button>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </>
    );
}
