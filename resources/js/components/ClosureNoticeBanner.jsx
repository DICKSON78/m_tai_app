import React from 'react';
import { Clock } from 'lucide-react';

/** Requirements §10: warn shoppers in the last 3 days before a shop goes dormant. */
export default function ClosureNoticeBanner({ notice }) {
    if (!notice) return null;
    return (
        <div data-testid="closure-notice" className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <Clock size={20} className="text-amber-700 shrink-0 mt-0.5" />
            <div>
                <p className="text-sm font-bold text-amber-900">Shop may close soon</p>
                <p className="text-sm text-amber-800">{notice.message}</p>
                {notice.message_sw && <p className="text-xs text-amber-700 italic mt-1">{notice.message_sw}</p>}
            </div>
        </div>
    );
}
