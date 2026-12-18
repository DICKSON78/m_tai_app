import React, { useState } from 'react';
import { Hand } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../contexts/AuthContext';

const STAGES = ['preparing', 'packed', 'ready'];
const LABEL = { preparing: 'Preparing', packed: 'Packed', ready: 'Ready' };

/**
 * Requirements §8: staff claim an order so two people do not prepare it. The
 * claim is atomic on the server (409 when someone else got there first).
 */
export default function OrderClaimCell({ order, rolePrefix = 'owner', onChanged }) {
    const { user } = useAuth();
    const [busy, setBusy] = useState(false);
    if (['cancelled', 'delivered', 'completed'].includes(order.status)) return <span className="text-xs text-gray-400">-</span>;

    const call = async (action, body) => {
        setBusy(true);
        try {
            await api.post(`/${rolePrefix}/orders/${order.id}/${action}`, body);
            onChanged?.();
        } catch (e) {
            alert(e?.response?.data?.message || 'Could not update the order claim.');
            onChanged?.();
        } finally {
            setBusy(false);
        }
    };

    if (!order.claimed_by) {
        return (
            <button data-testid={`claim-${order.id}`} disabled={busy} onClick={() => call('claim')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-[#00A886] border border-[#00D4AA] hover:bg-[#E6FBF6] disabled:opacity-50">
                <Hand size={12} /> Claim
            </button>
        );
    }

    const mine = Number(order.claimed_by) === Number(user?.id);
    const idx = order.packaging_stage ? STAGES.indexOf(order.packaging_stage) : -1;
    const next = STAGES[idx + 1];

    return (
        <div className="space-y-1">
            <p className="text-xs text-gray-700">
                <span className="font-semibold">{mine ? 'You' : order.claimer?.name || 'Staff'}</span>
                {order.packaging_stage && <span className="ml-1 px-1.5 py-0.5 rounded-full bg-[#E6FBF6] text-[#00A886] text-[10px] font-semibold">{LABEL[order.packaging_stage]}</span>}
            </p>
            {mine && (
                <div className="flex gap-1">
                    {next && <button disabled={busy} onClick={() => call('stage', { stage: next })} className="px-2 py-0.5 rounded text-[11px] font-semibold text-white bg-[#00A886] disabled:opacity-50">Mark {LABEL[next]}</button>}
                    <button disabled={busy} onClick={() => call('release')} className="px-2 py-0.5 rounded text-[11px] font-semibold text-gray-600 bg-gray-100 disabled:opacity-50">Release</button>
                </div>
            )}
            {!mine && rolePrefix === 'owner' && (
                <button disabled={busy} onClick={() => call('release')} className="px-2 py-0.5 rounded text-[11px] font-semibold text-gray-600 bg-gray-100 disabled:opacity-50">Release</button>
            )}
        </div>
    );
}
