import { confirmDialog } from '../services/dialog';
import React, { useCallback, useEffect, useState } from 'react';
import { Bookmark, EyeOff, Trash2 } from 'lucide-react';
import api from '../services/api';
import { errorMessage } from './delivery/transport';

/**
 * Create Order §7: saved lists are per customer and per store. Loading one
 * gives a working copy; the template changes only on Save Changes.
 */
export default function SavedOrdersBar({ shopId, items, onLoad, onNew }) {
    const [lists, setLists] = useState([]);
    const [mode, setMode] = useState('new');
    const [active, setActive] = useState(null);
    const [name, setName] = useState('');
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState({ ok: true, text: '' });

    const refresh = useCallback(async () => {
        try {
            const res = await api.get(`/shops/${shopId}/saved-orders`);
            setLists(res.data?.data || []);
        } catch {
            setLists([]);
        }
    }, [shopId]);

    useEffect(() => { refresh(); }, [refresh]);

    const wrap = async (fn, okText) => {
        setBusy(true);
        setMsg({ ok: true, text: '' });
        try {
            await fn();
            if (okText) setMsg({ ok: true, text: okText });
        } catch (e) {
            setMsg({ ok: false, text: errorMessage(e) });
        } finally {
            setBusy(false);
        }
    };

    const open = (id) => wrap(async () => {
        const res = await api.get(`/saved-orders/${id}`);
        setActive(res.data?.data);
        onLoad(res.data?.data);
    });

    const saveNew = () => {
        if (!items.length) return setMsg({ ok: false, text: 'Add at least one product with a quantity first.' });
        if (!name.trim()) return setMsg({ ok: false, text: 'Give this list a name.' });
        wrap(async () => {
            const res = await api.post(`/shops/${shopId}/saved-orders`, { name: name.trim(), items });
            setActive(res.data?.data);
            setMode('existing');
            setName('');
            await refresh();
        }, 'Saved for this store.');
    };

    const saveChanges = () => {
        if (!items.length) return setMsg({ ok: false, text: 'Add at least one product with a quantity first.' });
        const hidden = (active.hidden_items || []).map((h) => ({ product_id: h.product_id, quantity: h.quantity }));
        wrap(async () => {
            const res = await api.put(`/saved-orders/${active.id}`, { items: [...items, ...hidden] });
            setActive(res.data?.data);
            await refresh();
        }, 'Changes saved.');
    };

    const remove = async () => {
        if (!(await confirmDialog(`Delete "${active.name}"? Past orders are not affected.`))) return;
        wrap(async () => {
            await api.delete(`/saved-orders/${active.id}`);
            setActive(null);
            onNew();
            await refresh();
        }, 'List deleted.');
    };

    const seg = (m, label) => (
        <button
            type="button"
            data-testid={`saved-mode-${m}`}
            onClick={() => { setMode(m); if (m === 'new') { setActive(null); onNew(); } }}
            className={`flex-1 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${mode === m ? 'bg-[#00A886] text-white' : 'text-gray-600 hover:text-gray-900'}`}
        >
            {label}
        </button>
    );

    return (
        <div className="mx-6 mt-4 rounded-xl border border-gray-200 bg-gray-50 p-3 space-y-3">
            <div className="flex bg-white rounded-full p-1 border border-gray-200 max-w-sm">
                {seg('new', 'New Order')}
                {seg('existing', `Edit Existing (${lists.length})`)}
            </div>
            {mode === 'existing' && (
                lists.length === 0 ? (
                    <p className="text-xs text-gray-500">No saved lists for this store yet. Build an order and use “Save New”.</p>
                ) : (
                    <div className="flex flex-wrap gap-2">
                        {lists.map((l) => (
                            <button type="button" key={l.id} onClick={() => open(l.id)} className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold ${active?.id === l.id ? 'bg-[#00A886] text-white' : 'bg-[#E6FBF6] text-[#00A886]'}`}>
                                <Bookmark size={12} /> {l.name}{l.items_count != null ? ` · ${l.items_count}` : ''}
                            </button>
                        ))}
                    </div>
                )
            )}
            {active?.hidden_items?.length > 0 && (
                <p className="flex items-start gap-1.5 text-xs text-amber-800 bg-amber-50 rounded-lg px-3 py-2">
                    <EyeOff size={14} className="shrink-0 mt-0.5" /> Not available now (kept in your list): {active.hidden_items.map((h) => h.name || `#${h.product_id}`).join(', ')}
                </p>
            )}
            {active ? (
                <div className="flex flex-wrap items-center gap-2">
                    <button type="button" disabled={busy} onClick={saveChanges} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[#00A886] disabled:opacity-50">Save Changes</button>
                    <button type="button" disabled={busy} onClick={() => open(active.id)} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-700 border border-gray-300 bg-white">Ignore Changes</button>
                    <button type="button" disabled={busy} onClick={remove} className="p-1.5 rounded-lg text-red-500 hover:bg-red-50" title="Delete list"><Trash2 size={14} /></button>
                </div>
            ) : (
                <div className="flex flex-wrap items-center gap-2">
                    <input value={name} onChange={(e) => setName(e.target.value)} placeholder="List name (to save for reuse)" className="flex-1 min-w-[180px] border border-gray-200 rounded-lg px-3 py-1.5 text-xs bg-white" />
                    <button type="button" disabled={busy} onClick={saveNew} className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[#00A886] border border-[#00D4AA] bg-white disabled:opacity-50">Save New</button>
                </div>
            )}
            {msg.text && <p className={`text-xs ${msg.ok ? 'text-[#00A886]' : 'text-red-600'}`}>{msg.text}</p>}
        </div>
    );
}
