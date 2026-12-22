import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Dialog, DialogContent, DialogTitle } from '../ui/dialog';
import { useAuth } from '../../contexts/AuthContext';
import { roleDashboardPath } from '../../services/personalMode';

const ROLES = [
    { key: 'customer', title: 'Customer', text: 'Shop from stores near you', join: 'Start shopping on this account', icon: 'M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z' },
    { key: 'business_owner', title: 'Business Owner', text: 'Run your shop, stock and sales', join: 'Open a shop on this account', icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4' },
    { key: 'transporter', title: 'Driver', text: 'Deliver orders and earn', join: 'Deliver with your vehicle', icon: 'M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0zM13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1M5 17a2 2 0 104 0m-4 0a2 2 0 114 0m6 0a2 2 0 104 0m-4 0a2 2 0 114 0' },
];

export const JOINABLE = ROLES.map((r) => r.key);

/**
 * One account, several roles (same as the app's "Your roles" sheet): switch to a role the
 * account holds, or add one. A shop or driver role needs its details, so those open the
 * sign-up steps without the account step.
 */
export default function RoleSwitcherDialog({ open, onClose }) {
    const navigate = useNavigate();
    const { user, addRole, switchRole } = useAuth();
    const [busy, setBusy] = useState(null);
    const [error, setError] = useState('');

    const held = user?.available_roles?.length ? user.available_roles : user?.role ? [user.role] : [];

    const pick = async (role) => {
        setError('');
        if (role === user?.role) return onClose();
        if (!held.includes(role) && role !== 'customer') {
            onClose();
            navigate(role === 'business_owner' ? '/account/add-shop' : '/account/add-driver');
            return;
        }
        setBusy(role);
        try {
            const next = held.includes(role) ? await switchRole(role) : await addRole(role);
            window.location.href = roleDashboardPath(next.role);
        } catch (err) {
            setError(err?.response?.data?.message || 'Could not switch. Please try again.');
            setBusy(null);
        }
    };

    return (
        <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
            <DialogContent className="sm:max-w-md" data-testid="role-dialog">
                <div className="flex items-center gap-3 mb-2">
                    <div className="w-10 h-10 rounded-xl bg-[#00D4AA]/10 flex items-center justify-center">
                        <svg className="w-5 h-5 text-[#00A886]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" /></svg>
                    </div>
                    <div>
                        <DialogTitle>Your roles</DialogTitle>
                        <p className="text-xs text-gray-500">One account — switch or add a role</p>
                    </div>
                </div>
                <div className="space-y-3">
                    {ROLES.map((r) => {
                        const current = user?.role === r.key;
                        const has = held.includes(r.key);
                        return (
                            <button
                                key={r.key}
                                type="button"
                                disabled={busy !== null}
                                onClick={() => pick(r.key)}
                                data-testid={`role-${r.key}`}
                                className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${current ? 'border-[#00D4AA] bg-[#00D4AA]/10' : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'}`}
                            >
                                <div className="w-11 h-11 rounded-xl bg-[#00D4AA]/10 flex items-center justify-center shrink-0">
                                    <svg className="w-5 h-5 text-[#00A886]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={r.icon} /></svg>
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-semibold text-gray-700">{r.title}</p>
                                    <p className="text-xs text-gray-500">{has ? r.text : r.join}</p>
                                </div>
                                {busy === r.key ? (
                                    <span className="w-4 h-4 rounded-full border-2 border-[#00D4AA] border-t-transparent animate-spin" />
                                ) : current ? (
                                    <span className="px-2 py-0.5 rounded-full bg-[#00D4AA] text-[#0A140C] text-[11px] font-bold">In use</span>
                                ) : (
                                    <span className="text-sm font-semibold text-[#00D4AA]">{has ? 'Switch' : '+ Add'}</span>
                                )}
                            </button>
                        );
                    })}
                </div>
                {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
            </DialogContent>
        </Dialog>
    );
}
