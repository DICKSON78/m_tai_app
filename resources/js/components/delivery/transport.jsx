export const INCIDENT_TYPES = [
    { value: 'accident', label: 'Accident' },
    { value: 'breakdown', label: 'Breakdown' },
    { value: 'theft', label: 'Theft' },
    { value: 'other', label: 'Other' },
];
export const CARGO_STATUSES = [
    { value: 'safe', label: 'Safe' },
    { value: 'damaged', label: 'Damaged' },
    { value: 'missing', label: 'Missing' },
    { value: 'unknown', label: 'Unknown' },
];
export const VEHICLE_CONDITIONS = [25, 50, 75, 100];
export const CARGO_DAMAGE = [0, 25, 50, 75, 100];
export const RESPONSIBLE_PARTIES = ['first_transporter', 'second_transporter', 'customer', 'shop', 'none', 'undetermined'];
export const REVIEW_STATUSES = ['under_review', 'more_info_required', 'approved_for_shifting', 'not_approved', 'resolved'];

export const INCIDENT_STATUS = {
    submitted: { label: 'Submitted', classes: 'bg-blue-100 text-blue-700' },
    under_review: { label: 'Under review', classes: 'bg-indigo-100 text-indigo-700' },
    more_info_required: { label: 'More info required', classes: 'bg-amber-100 text-amber-800' },
    approved_for_shifting: { label: 'Approved for shifting', classes: 'bg-teal-100 text-teal-800' },
    not_approved: { label: 'Not approved', classes: 'bg-gray-200 text-gray-700' },
    in_progress: { label: 'In progress', classes: 'bg-purple-100 text-purple-700' },
    resolved: { label: 'Resolved', classes: 'bg-green-100 text-green-700' },
    disputed: { label: 'Disputed', classes: 'bg-red-100 text-red-700' },
};

export const DELIVERY_STATUS = {
    pending: { label: 'Pending', classes: 'bg-yellow-100 text-yellow-700' },
    accepted: { label: 'Accepted', classes: 'bg-blue-100 text-blue-700' },
    in_transit: { label: 'In Transit', classes: 'bg-purple-100 text-purple-700' },
    delivered: { label: 'Delivered', classes: 'bg-green-100 text-green-700' },
    transferred: { label: 'Transferred', classes: 'bg-gray-200 text-gray-700' },
    cancelled: { label: 'Cancelled', classes: 'bg-red-100 text-red-700' },
};

export const humanize = (v) => (v == null ? '-' : String(v).replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()));
export const money = (v) => (v == null || v === '' ? '-' : `TZS ${Number(v).toLocaleString()}`);
export const dateTime = (v) => {
    if (!v) return '-';
    try {
        return new Date(v).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
        return v;
    }
};
export function errorMessage(e, fallback = 'Something went wrong. Please try again.') {
    const data = e?.response?.data;
    if (data?.errors) {
        const first = Object.values(data.errors)[0];
        if (Array.isArray(first) && first[0]) return first[0];
    }
    return data?.message || fallback;
}

export function StatusPill({ map, value }) {
    const cfg = map[value] || { label: humanize(value), classes: 'bg-gray-100 text-gray-700' };
    return <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${cfg.classes}`}>{cfg.label}</span>;
}

export function Chips({ options, value, onChange, format = (o) => o.label ?? o, testPrefix }) {
    return (
        <div className="flex flex-wrap gap-2">
            {options.map((o) => {
                const v = o.value ?? o;
                const active = value === v;
                return (
                    <button
                        type="button"
                        key={String(v)}
                        data-testid={testPrefix ? `${testPrefix}-${v}` : undefined}
                        onClick={() => onChange(active ? null : v)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${active ? 'bg-[#00A886] border-[#00A886] text-white' : 'bg-[#E6FBF6] border-transparent text-[#00A886] hover:border-[#00D4AA]'}`}
                    >
                        {format(o)}
                    </button>
                );
            })}
        </div>
    );
}
