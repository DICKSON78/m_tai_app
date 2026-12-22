import React from 'react';

/** Same vehicle icons as the app (Material-style outlines). */
const ICON = {
    motorcycle: 'M5 17a2 2 0 104 0 2 2 0 00-4 0zm10 0a2 2 0 104 0 2 2 0 00-4 0zM7 17h8m-3-9h3l3 6m-9-3l2-3h2',
    tuktuk: 'M4 16V9a3 3 0 013-3h6l4 5v5M6 18a2 2 0 104 0 2 2 0 00-4 0zm8 0a2 2 0 104 0 2 2 0 00-4 0z',
    car: 'M5 13l1.5-4.5A2 2 0 018.4 7h7.2a2 2 0 011.9 1.5L19 13M5 13h14v4H5zm2 4v1m10-1v1',
    pickup: 'M3 15V8h10v7m0-5h4l3 3v2H3m3 2a2 2 0 104 0m6 0a2 2 0 104 0',
    truck: 'M3 7h11v9H3zm11 3h4l3 3v3h-7M6 18a2 2 0 104 0 2 2 0 00-4 0zm9 0a2 2 0 104 0 2 2 0 00-4 0z',
    bicycle: 'M5 17a3 3 0 106 0 3 3 0 00-6 0zm8 0a3 3 0 106 0 3 3 0 00-6 0zM8 17l3-6h4l3 6M11 11L9 7h3',
};

/** How big the load is — same keys and wording as the app and the API. */
export const LOAD_SIZES = [
    { key: 'small', label: 'Small', hint: 'A bag or small box · up to 20 kg' },
    { key: 'medium', label: 'Medium', hint: 'A few boxes or sacks · up to 100 kg' },
    { key: 'large', label: 'Large', hint: 'Furniture, appliances · up to 1 tonne' },
    { key: 'bulk', label: 'Bulk', hint: 'Very heavy goods · over 1 tonne' },
];

/** "What are you sending?" — decides which vehicles can take the load. */
export function LoadSizePicker({ value, onChange }) {
    return (
        <div className="grid grid-cols-2 gap-2" data-testid="load-sizes">
            {LOAD_SIZES.map((l) => {
                const on = value === l.key;
                return (
                    <button key={l.key} type="button" onClick={() => onChange(l.key)} data-testid={`load-${l.key}`}
                        className={`text-left p-3 rounded-xl border transition-all ${on ? 'border-[#00D4AA] bg-[#00D4AA]/10' : 'border-gray-200 hover:border-gray-300'}`}>
                        <span className="flex items-center justify-between">
                            <span className="text-sm font-semibold text-gray-700">{l.label}</span>
                            {on && <span className="w-4 h-4 rounded-full bg-[#00D4AA] text-white text-[10px] flex items-center justify-center">✓</span>}
                        </span>
                        <span className="block text-[11px] text-gray-500 mt-0.5 leading-snug">{l.hint}</span>
                    </button>
                );
            })}
        </div>
    );
}

export const tzs = (n) => `TZS ${Math.round(Number(n) || 0).toLocaleString('en-US')}`;

export function VehicleIcon({ type, className = 'w-5 h-5' }) {
    return (
        <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d={ICON[type] || ICON.truck} />
        </svg>
    );
}

/** Uber-style vehicle picker: each type with its fare and how soon a driver can come. */
export default function VehicleQuoteList({ quote, loading, error, value, onChange }) {
    if (loading && !quote) return <p className="text-sm text-gray-500 py-4 text-center">Working out prices…</p>;
    if (error) return <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">{error}</div>;
    if (!quote) return null;

    return (
        <div className="space-y-2" data-testid="vehicle-quotes">
            <p className="text-xs text-gray-500">{quote.distance_km} km · about {quote.eta_minutes} min on the road</p>
            {[...quote.options].sort((a, b) => Number(b.fits !== false) - Number(a.fits !== false)).map((o) => {
                const on = value === o.vehicle_type;
                const near = o.drivers_nearby > 0;
                const tooSmall = o.fits === false;
                const best = !tooSmall && quote.recommended === o.vehicle_type;
                return (
                    <button
                        key={o.vehicle_type}
                        type="button"
                        disabled={tooSmall}
                        onClick={() => !tooSmall && onChange(o.vehicle_type)}
                        data-testid={`vehicle-${o.vehicle_type}`}
                        className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${tooSmall ? 'border-gray-100 bg-gray-50 cursor-not-allowed' : on ? 'border-[#00D4AA] bg-[#00D4AA]/10' : 'border-gray-200 hover:border-gray-300'}`}
                    >
                        <span className={`w-10 h-10 rounded-lg flex items-center justify-center ${tooSmall ? 'bg-gray-100 text-gray-400' : on ? 'bg-[#00D4AA] text-white' : 'bg-[#00D4AA]/10 text-[#00A886]'}`}>
                            <VehicleIcon type={o.vehicle_type} />
                        </span>
                        <span className="flex-1 min-w-0">
                            <span className="flex items-center gap-1.5">
                                <span className={`text-sm font-semibold truncate ${tooSmall ? 'text-gray-400' : 'text-gray-700'}`}>{o.label}</span>
                                {best && <span className="text-[10px] font-semibold text-white bg-[#00D4AA] rounded-full px-2">Best fit</span>}
                            </span>
                            {o.capacity && <span className={`block text-[11px] truncate ${tooSmall ? 'text-gray-400' : 'text-gray-500'}`}>{o.capacity}</span>}
                            <span className={`block text-xs ${tooSmall ? 'text-red-500' : near ? 'text-[#00A886]' : 'text-gray-400'}`}>
                                {tooSmall ? 'Too small for your load' : near ? `${o.drivers_nearby} nearby${o.pickup_eta_minutes != null ? ` · ${o.pickup_eta_minutes} min away` : ''}` : 'None nearby now — we keep looking'}
                            </span>
                        </span>
                        <span className={`text-sm font-bold ${tooSmall ? 'text-gray-400' : 'text-gray-700'}`}>{tzs(o.fare)}</span>
                    </button>
                );
            })}
        </div>
    );
}
