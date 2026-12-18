import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FileWarning, Plus } from 'lucide-react';
import api from '../../services/api';
import PageHeader from '../../components/casfeta/PageHeader';
import Pagination from '../../components/Pagination';
import IncidentReportModal from '../../components/delivery/IncidentReportModal';
import { INCIDENT_STATUS, StatusPill, dateTime, humanize } from '../../components/delivery/transport';

/** Transport §9: My Reports, reachable from the menu for every role. */
export default function MyReportsPage() {
    const location = useLocation();
    const base = '/' + (location.pathname.split('/')[1] || 'customer');
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [lastPage, setLastPage] = useState(1);
    const [open, setOpen] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.get('/incidents/mine', { params: { page } });
            setRows(res.data?.data || []);
            setLastPage(res.data?.last_page || 1);
        } catch {
            setRows([]);
        } finally {
            setLoading(false);
        }
    }, [page]);

    useEffect(() => { load(); }, [load]);

    return (
        <div className="space-y-5">
            <PageHeader title="My Incident Reports" subtitle="Reports you submitted and their review status" icon={<FileWarning size={20} />} />
            <div className="flex justify-end">
                <button data-testid="new-report" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-[#00A886] hover:bg-[#00967a]">
                    <Plus size={16} /> Report an incident
                </button>
            </div>
            {loading ? (
                <div className="flex items-center justify-center h-48"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#00D4AA]" /></div>
            ) : rows.length === 0 ? (
                <div className="text-center py-16 bg-white rounded-2xl border border-gray-100">
                    <div className="w-14 h-14 bg-[#E6FBF6] rounded-2xl flex items-center justify-center mx-auto mb-3"><FileWarning className="text-[#00A886]" /></div>
                    <p className="font-semibold text-gray-800">No reports yet</p>
                    <p className="text-sm text-gray-500">Accidents, breakdowns, theft or damaged goods you report appear here.</p>
                </div>
            ) : (
                <div className="space-y-3">
                    {rows.map((r) => (
                        <Link key={r.id} to={`${base}/incident-reports/${r.id}`} className="block bg-white rounded-2xl border border-gray-100 p-4 hover:shadow-sm transition-shadow">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <p className="font-semibold text-gray-800">{r.reference_no} · {humanize(r.incident_type)}</p>
                                    <p className="text-xs text-gray-400 mt-0.5">Delivery #{r.delivery_id} · {dateTime(r.created_at)}</p>
                                </div>
                                <StatusPill map={INCIDENT_STATUS} value={r.status} />
                            </div>
                            {r.status === 'more_info_required' && <p className="mt-2 text-xs font-medium text-amber-700">M TAI needs more information. Open to respond.</p>}
                        </Link>
                    ))}
                    <Pagination currentPage={page} lastPage={lastPage} onPageChange={setPage} />
                </div>
            )}
            <IncidentReportModal isOpen={open} onClose={() => setOpen(false)} onSubmitted={() => load()} />
        </div>
    );
}
