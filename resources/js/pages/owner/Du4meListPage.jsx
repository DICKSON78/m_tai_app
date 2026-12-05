import React, { useEffect, useState } from 'react';
import api from '../../services/api';
import { useBusiness } from '../../contexts/BusinessContext';

const STATUSES = ['requested','purchased','ready','delivered','cancelled'];

export default function Du4meListPage() {
  const { selectedBusiness } = useBusiness();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/owner/du4me');
      const data = res.data?.data || [];
      setItems(selectedBusiness ? data.filter((r) => !r.business_id || r.business_id === selectedBusiness.id) : data);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [selectedBusiness?.id]);

  const updateStatus = async (id, status) => {
    try {
      await api.post(`/owner/du4me/${id}/status`, { status });
      load();
    } catch (e) { alert(e?.response?.data?.message || 'Failed to update'); }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Du4Me Requests</h1>
        <p className="text-sm text-gray-500">Handle customer "buy for me" requests. Final closure happens only when customer confirms receipt (D-13).</p>
      </div>
      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading ? <div className="p-8 text-sm text-gray-500">Loading...</div> : items.length === 0 ? <div className="p-8 text-sm text-gray-500">No Du4Me requests.</div> : (
          <div className="divide-y divide-gray-100">
            {items.map((r) => (
              <div key={r.id} className="p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="font-medium text-gray-800">{r.title} <span className="text-xs text-gray-400">#{r.id}</span></p>
                  <p className="text-sm text-gray-500">{r.description || 'No description'}</p>
                  <p className="text-xs text-gray-400 mt-1">Customer: {r.user?.name || r.user_id} · Status: <span className="capitalize">{r.status}</span>{r.attachment_path ? ' · Attachment uploaded' : ''}</p>
                </div>
                <div className="flex gap-2 flex-wrap">
                  {STATUSES.filter(s => s !== r.status && !(r.status === 'confirmed')).map((s) => (
                    <button key={s} onClick={() => updateStatus(r.id, s)} className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-medium capitalize hover:bg-gray-50">{s}</button>
                  ))}
                  {r.status === 'confirmed' && <span className="text-xs text-green-700">Confirmed by customer.</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
