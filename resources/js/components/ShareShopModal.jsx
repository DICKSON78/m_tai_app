import React, { useState, useEffect } from 'react';
import { Share2, Copy, Check, ExternalLink } from 'lucide-react';
import Modal from './Modal';
import { buildShopShareUrl, buildShopShareMessage } from '../services/shopShare';

export default function ShareShopModal({ isOpen, onClose, business }) {
    const [customNote, setCustomNote] = useState('');
    const [copied, setCopied] = useState(false);
    const [sharedStatus, setSharedStatus] = useState('');

    useEffect(() => {
        if (isOpen) {
            setCopied(false);
            setSharedStatus('');
            setCustomNote('');
        }
    }, [isOpen, business?.id]);

    if (!business) return null;

    const isPublic = business.status === 'active' && Boolean(business.is_published);
    const shareUrl = buildShopShareUrl(business.id);
    const shareMessage = buildShopShareMessage(business, customNote);

    const handleCopy = async () => {
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(shareUrl);
            }
            setCopied(true);
            setSharedStatus('Shop link copied to clipboard.');
            setTimeout(() => setCopied(false), 2500);
        } catch {
            setSharedStatus('Copy failed. Please copy the link manually.');
        }
    };

    const handleNativeShare = async () => {
        if (navigator.share) {
            try {
                await navigator.share({
                    title: `${business.business_name || 'M-TAI Shop'} — M-TAI`,
                    text: customNote.trim() || `Browse products and order from ${business.business_name || 'our shop'} on M-TAI.`,
                    url: shareUrl,
                });
                setSharedStatus('Shop link shared.');
                return;
            } catch (err) {
                if (err?.name === 'AbortError') return;
            }
        }
        await handleCopy();
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Share My Shop" size="md">
            {!isPublic ? (
                <div className="space-y-4">
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
                        This shop must be <strong>Active</strong> and <strong>Published</strong> before its public social link can be opened by customers.
                    </div>
                    <div className="flex justify-end">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-5 py-2.5 bg-gray-100 text-gray-700 font-medium rounded-lg hover:bg-gray-200 transition-all text-sm"
                        >
                            Close
                        </button>
                    </div>
                </div>
            ) : (
                <div className="space-y-4">
                    <div className="bg-[#F8FAFC] border border-gray-200 rounded-xl p-4">
                        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-1">
                            Public Shop Link
                        </p>
                        <div className="flex items-center gap-2">
                            <input
                                type="text"
                                readOnly
                                value={shareUrl}
                                className="flex-1 bg-white border border-gray-200 rounded-lg px-3 py-2 text-xs font-mono text-gray-700 select-all"
                            />
                            <button
                                type="button"
                                onClick={handleCopy}
                                className="inline-flex items-center gap-1.5 px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-semibold transition"
                            >
                                {copied ? <Check size={14} className="text-[#00A886]" /> : <Copy size={14} />}
                                {copied ? 'Copied' : 'Copy'}
                            </button>
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                            Promotional Note (optional)
                        </label>
                        <textarea
                            rows={2}
                            value={customNote}
                            onChange={(e) => setCustomNote(e.target.value)}
                            placeholder="e.g. Fresh stock available today — order directly on M-TAI!"
                            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-[#00D4AA] focus:border-[#00D4AA] outline-none"
                        />
                    </div>

                    <div className="bg-gray-50 border border-gray-100 rounded-lg p-3">
                        <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-1">
                            Message Preview
                        </p>
                        <p className="text-xs text-gray-700 whitespace-pre-line break-all">{shareMessage}</p>
                    </div>

                    {sharedStatus && (
                        <p className="text-xs font-medium text-[#00A886]">{sharedStatus}</p>
                    )}

                    <div className="flex items-center justify-between pt-2">
                        <a
                            href={shareUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00A886] hover:underline"
                        >
                            <ExternalLink size={14} /> Preview Public Page
                        </a>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={onClose}
                                className="px-4 py-2 bg-gray-100 text-gray-700 font-medium rounded-lg hover:bg-gray-200 transition text-sm"
                            >
                                Close
                            </button>
                            <button
                                type="button"
                                onClick={handleNativeShare}
                                className="inline-flex items-center gap-2 px-5 py-2 bg-[#00D4AA] hover:bg-[#00B894] text-white font-semibold rounded-lg transition text-sm shadow-sm"
                            >
                                <Share2 size={15} /> Share My Shop
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </Modal>
    );
}
