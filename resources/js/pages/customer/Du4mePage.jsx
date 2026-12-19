import { confirmDialog } from '../../services/dialog';
import React, { useEffect, useState } from 'react';
import api from '../../services/api';
import { isPersonalPath, personalApiPath } from '../../services/personalMode';

export default function Du4mePage() {
  const personal = isPersonalPath();
  const base = personal ? '/api/personal/du4me' : '/api/personal/du4me'; // Du4Me is personal-scoped
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/personal/du4me');
      setItems(res.data?.data || []);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (!title.trim()) return alert('Title is required');
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('title', title.trim());
      if (description.trim()) fd.append('description', description.trim());
      if (attachment) fd.append('attachment', attachment); // D-14 attachment-only
      await api.post('/personal/du4me', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      setTitle(''); setDescription(''); setAttachment(null);
      await load();
    } catch (e2) { alert(e2?.response?.data?.message || 'Failed to create request'); }
    finally { setSaving(false); }
  };

  const confirm = async (id) => {
    if (!(await confirmDialog('Confirm you received this Du4Me request? This will close it.'))) return;
    await api.post(`/personal/du4me/${id}/confirm`);
    load();
  };
  const cancel = async (id) => {
    if (!(await confirmDialog('Cancel this request?'))) return;
    await api.post(`/personal/du4me/${id}/cancel`);
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Du4Me Requests</h1>
        <p className="text-sm text-gray-500">Ask M-TAI/shop to buy for you. Request closes only after you confirm receipt (D-13). Attachments are review-only (D-14).</p>
      </div>

      <form onSubmit={submit} className="bg-white rounded-2xl border border-gray-100 p-5 space-y-3">
        <input value={title} onChange={(e)=>setTitle(e.target.value)} placeholder="What should we buy for you?" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
        <textarea value={description} onChange={(e)=>setDescription(e.target.value)} placeholder="Details (size, brand, quantity...)" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" rows={3} />
        <div>
          <label className="block text-xs text-gray-500 mb-1">Attach list/photo/PDF (optional, no auto-import)</label>
          <input type="file" accept=".pdf,.jpg,.jpeg,.png,.csv,.txt" onChange={(e)=>setAttachment(e.target.files?.[0] || null)} className="text-sm" />
        </div>
        <button disabled={saving} className="px-4 py-2 rounded-lg bg-[#00D4AA] text-white text-sm font-medium disabled:opacity-50">{saving ? 'Submitting...' : 'Submit Du4Me Request'}</button>
      </form>

      <div className="bg-white rounded-2xl border border-gray-100 p-5">
        <h2 className="font-semibold text-gray-800 mb-3">My requests</h2>
        {loading ? <p className="text-sm text-gray-500">Loading...</p> : items.length === 0 ? <p className="text-sm text-gray-500">No requests yet.</p> : (
          <div className="space-y-3">
            {items.map((r) => (
              <div key={r.id} className="border border-gray-100 rounded-xl p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-medium text-gray-800">{r.title}</p>
                    <p className="text-xs text-gray-500 mt-1">{r.description || 'No description'}</p>
                    {r.attachment_path && <p className="text-xs text-gray-400 mt-1">Attachment: {r.attachment_path}</p>}
                  </div>
                  <span className="text-xs px-2 py-1 rounded-full bg-gray-100 text-gray-700 capitalize">{r.status}</span>
                </div>
                <div className="mt-3 flex gap-2">
                  {r.status !== 'confirmed' && r.status !== 'cancelled' && (
                    <>
                      <button onClick={() => confirm(r.id)} className="px-3 py-1.5 rounded-lg bg-[#00D4AA] text-white text-xs font-medium">Confirm Received</button>
                      <button onClick={() => cancel(r.id)} className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-medium">Cancel</button>
                    </>
                  )}
                  {r.status === 'confirmed' && <span className="text-xs text-green-700">Closed on receiver confirmation.</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
