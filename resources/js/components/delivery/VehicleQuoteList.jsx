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
            {quote.options.map((o) => {
                const on = value === o.vehicle_type;
                const near = o.drivers_nearby > 0;
                return (
                    <button
                        key={o.vehicle_type}
                        type="button"
                        onClick={() => onChange(o.vehicle_type)}
                        data-testid={`vehicle-${o.vehicle_type}`}
                        className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-all ${on ? 'border-[#00D4AA] bg-[#00D4AA]/10' : 'border-gray-200 hover:border-gray-300'}`}
                    >
                        <span className={`w-10 h-10 rounded-lg flex items-center justify-center ${on ? 'bg-[#00D4AA] text-white' : 'bg-[#00D4AA]/10 text-[#00A886]'}`}>
                            <VehicleIcon type={o.vehicle_type} />
                        </span>
                        <span className="flex-1 min-w-0">
                            <span className="block text-sm font-semibold text-gray-700">{o.label}</span>
                            <span className={`block text-xs ${near ? 'text-[#00A886]' : 'text-gray-400'}`}>
                                {near ? `${o.drivers_nearby} nearby${o.pickup_eta_minutes != null ? ` · ${o.pickup_eta_minutes} min away` : ''}` : 'None nearby now — we keep looking'}
                            </span>
                        </span>
                        <span className="text-sm font-bold text-gray-700">{tzs(o.fare)}</span>
                    </button>
                );
            })}
        </div>
    );
}
