import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileWarning, Search } from 'lucide-react';
import api from '../../services/api';
import PageHeader from '../../components/casfeta/PageHeader';
import Pagination from '../../components/Pagination';
import { INCIDENT_STATUS, INCIDENT_TYPES, StatusPill, dateTime, humanize } from '../../components/delivery/transport';

export default function AdminIncidentsPage() {
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [lastPage, setLastPage] = useState(1);
    const [filters, setFilters] = useState({ status: '', type: '', search: '' });

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const params = { page };
            Object.entries(filters).forEach(([k, v]) => { if (v) params[k] = v; });
            const res = await api.get('/admin/incidents', { params });
            setRows(res.data?.data || []);
            setLastPage(res.data?.last_page || 1);
        } catch {
            setRows([]);
        } finally {
            setLoading(false);
        }
    }, [page, filters]);

    useEffect(() => { load(); }, [load]);
    const setFilter = (k) => (e) => { setPage(1); setFilters((f) => ({ ...f, [k]: e.target.value })); };

    return (
        <div className="space-y-5">
            <PageHeader title="Delivery Incidents" subtitle="Review reports, approve cargo shifting and record fee decisions" icon={<FileWarning size={20} />} />
            <div className="flex flex-wrap gap-3">
                <div className="relative flex-1 min-w-[220px]">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input value={filters.search} onChange={setFilter('search')} placeholder="Reference, location or vehicle" className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm" />
                </div>
                <select value={filters.status} onChange={setFilter('status')} className="border border-gray-200 rounded-lg px-3 py-2 text-sm">
                    <option value="">All statuses</option>
                    {Object.entries(INCIDENT_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
                <select value={filters.type} onChange={setFilter('type')} className="border border-gray-200 rounded-lg px-3 py-2 text-sm">
                    <option value="">All types</option>
                    {INCIDENT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
            </div>
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead>
                            <tr className="border-b border-gray-100">
                                {['Reference', 'Type', 'Delivery', 'Reporter', 'Location', 'Evidence', 'Status', 'Reported'].map((h) => (
                                    <th key={h} className="text-left px-5 py-3 font-medium text-gray-500 text-xs uppercase tracking-wider">{h}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td colSpan={8} className="px-5 py-10 text-center text-sm text-gray-400">Loading…</td></tr>
                            ) : rows.length === 0 ? (
                                <tr><td colSpan={8} className="px-5 py-10 text-center text-sm text-gray-500">No incidents found.</td></tr>
                            ) : rows.map((r) => (
                                <tr key={r.id} className="border-b border-gray-50 hover:bg-gray-50">
                                    <td className="px-5 py-3 text-sm font-semibold"><Link className="text-[#00A886] hover:underline" to={`/admin/incidents/${r.id}`}>{r.reference_no}</Link></td>
                                    <td className="px-5 py-3 text-sm text-gray-700">{humanize(r.incident_type)}</td>
                                    <td className="px-5 py-3 text-sm text-gray-600">#{r.delivery_id}{r.delivery?.leg_number > 1 ? ` · Leg ${r.delivery.leg_number}` : ''}</td>
                                    <td className="px-5 py-3 text-sm text-gray-600">{r.reporter?.name || '-'} <span className="text-xs text-gray-400">({humanize(r.reporter_role)})</span></td>
                                    <td className="px-5 py-3 text-sm text-gray-600 max-w-[200px] truncate">{r.location || (r.latitude ? 'GPS' : '-')}</td>
                                    <td className="px-5 py-3 text-sm text-gray-600">{r.evidence_count ?? 0}</td>
                                    <td className="px-5 py-3"><StatusPill map={INCIDENT_STATUS} value={r.status} /></td>
                                    <td className="px-5 py-3 text-xs text-gray-500">{dateTime(r.created_at)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <div className="px-5 py-4 border-t border-gray-100"><Pagination currentPage={page} lastPage={lastPage} onPageChange={setPage} /></div>
            </div>
        </div>
    );
}
