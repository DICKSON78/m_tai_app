import React, { useEffect, useState } from 'react';
import Modal from '../Modal';
import api from '../../services/api';
import { errorMessage } from './transport';

/** Transport §7: the transporter enters the code the receiver gives after inspecting. */
export default function CompletionCodeModal({ delivery, onClose, onDone }) {
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        setCode('');
        setError('');
    }, [delivery?.id]);

    const submit = async (e) => {
        e.preventDefault();
        if (!/^\d{6}$/.test(code.trim())) return setError('Enter the 6-digit code from the receiver.');
        setBusy(true);
        setError('');
        try {
            await api.post(`/deliveries/${delivery.id}/confirm-completion`, { completion_code: code.trim() });
            onDone?.();
            onClose();
        } catch (err) {
            setError(errorMessage(err, 'Code not accepted.'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal isOpen={!!delivery} onClose={onClose} title="Confirm delivery" size="sm">
            <form onSubmit={submit} className="space-y-4">
                <div className="bg-[#E6FBF6] rounded-xl p-3 text-sm text-gray-700">
                    Ask the receiver to inspect the goods. They will give you the <strong>Delivery Completion Code</strong> once satisfied.
                </div>
                <input
                    data-testid="completion-code-input"
                    autoFocus
                    inputMode="numeric"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                    placeholder="000000"
                    className="w-full text-center tracking-[0.5em] text-2xl font-bold border border-gray-200 rounded-xl px-3 py-3 focus:outline-none focus:ring-2 focus:ring-[#00D4AA]/40"
                />
                {error && <p className="text-sm text-red-600">{error}</p>}
                <div className="flex justify-end gap-3">
                    <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200">Cancel</button>
                    <button data-testid="completion-submit" disabled={busy} className="px-5 py-2 text-sm font-semibold text-white rounded-lg bg-[#00A886] disabled:opacity-50">{busy ? 'Checking…' : 'Confirm delivery'}</button>
                </div>
            </form>
        </Modal>
    );
}
