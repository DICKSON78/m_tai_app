import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, HelpCircle, Info, Trash2, XCircle } from 'lucide-react';
import { resolveDialog, subscribeDialogs } from '../services/dialog';

const TONES = {
    info: { Icon: Info, ring: 'bg-[#E6FBF6] text-[#00A886]', btn: 'bg-[#00A886] hover:bg-[#00967a]' },
    success: { Icon: CheckCircle2, ring: 'bg-[#E6FBF6] text-[#00A886]', btn: 'bg-[#00A886] hover:bg-[#00967a]' },
    error: { Icon: XCircle, ring: 'bg-red-50 text-red-600', btn: 'bg-[#00A886] hover:bg-[#00967a]' },
    warning: { Icon: AlertTriangle, ring: 'bg-amber-50 text-amber-600', btn: 'bg-[#00A886] hover:bg-[#00967a]' },
    confirm: { Icon: HelpCircle, ring: 'bg-[#E6FBF6] text-[#00A886]', btn: 'bg-[#00A886] hover:bg-[#00967a]' },
    danger: { Icon: Trash2, ring: 'bg-red-50 text-red-600', btn: 'bg-red-500 hover:bg-red-600' },
};

export default function DialogHost() {
    const [current, setCurrent] = useState(null);
    useEffect(() => subscribeDialogs(setCurrent), []);
    useEffect(() => {
        if (!current) return undefined;
        const onKey = (e) => {
            if (e.key === 'Escape') resolveDialog(false);
            if (e.key === 'Enter') resolveDialog(true);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [current]);

    if (!current) return null;
    const tone = TONES[current.tone] || TONES.info;
    const { Icon } = tone;

    return (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4" role="dialog" aria-modal="true" data-testid="app-dialog">
            <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-[2px]" onClick={() => resolveDialog(false)} />
            <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl p-6 text-center animate-[fadeIn_.15s_ease-out]">
                <div className={`mx-auto w-14 h-14 rounded-full flex items-center justify-center mb-4 ${tone.ring}`}>
                    <Icon size={28} />
                </div>
                <h3 className="text-lg font-bold text-gray-900">{current.title}</h3>
                {current.message && <p className="text-sm text-gray-500 mt-1.5 whitespace-pre-line">{current.message}</p>}
                {current.details?.length > 0 && (
                    <div className="mt-4 rounded-xl bg-gray-50 divide-y divide-gray-200 text-left">
                        {current.details.map((d, i) => (
                            <div key={i} className="px-4 py-2.5">
                                {d.label && <p className="text-[11px] text-gray-500">{d.label}</p>}
                                <p className="text-sm font-semibold text-gray-800">{d.value}</p>
                            </div>
                        ))}
                    </div>
                )}
                <div className="flex gap-3 mt-6">
                    {current.kind === 'confirm' && (
                        <button data-testid="dialog-cancel" onClick={() => resolveDialog(false)} className="flex-1 h-11 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50">
                            {current.cancelText}
                        </button>
                    )}
                    <button data-testid="dialog-confirm" autoFocus onClick={() => resolveDialog(true)} className={`flex-1 h-11 rounded-xl text-sm font-bold text-white ${tone.btn}`}>
                        {current.confirmText}
                    </button>
                </div>
            </div>
        </div>
    );
}
