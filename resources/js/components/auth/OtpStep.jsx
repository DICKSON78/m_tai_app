import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';

/** 6-digit email code step (new account / new device), styled like the login form. */
export default function OtpStep({ pending, onVerified, onBack }) {
    const { verifyOtp, resendOtp } = useAuth();
    const [digits, setDigits] = useState(['', '', '', '', '', '']);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [wait, setWait] = useState(pending?.resend_in ?? 60);
    const refs = useRef([]);

    useEffect(() => {
        refs.current[0]?.focus();
    }, []);

    useEffect(() => {
        if (wait <= 0) return undefined;
        const t = setTimeout(() => setWait((w) => w - 1), 1000);
        return () => clearTimeout(t);
    }, [wait]);

    const code = digits.join('');

    const submit = async (value = code) => {
        if (value.length !== 6 || loading) return;
        setLoading(true);
        setError('');
        try {
            const user = await verifyOtp(pending.challenge, value);
            onVerified(user);
        } catch (err) {
            setError(err?.response?.data?.errors?.code?.[0] || err?.response?.data?.message || 'That code is not correct.');
            setDigits(['', '', '', '', '', '']);
            refs.current[0]?.focus();
        } finally {
            setLoading(false);
        }
    };

    const setAt = (i, raw) => {
        const clean = raw.replace(/\D/g, '');
        if (clean.length > 1) {
            // Pasted the whole code.
            const next = clean.slice(0, 6).padEnd(6, ' ').split('').map((c) => (c === ' ' ? '' : c));
            setDigits(next);
            refs.current[Math.min(clean.length, 5)]?.focus();
            if (clean.length >= 6) submit(clean.slice(0, 6));
            return;
        }
        const next = [...digits];
        next[i] = clean;
        setDigits(next);
        setError('');
        if (clean && i < 5) refs.current[i + 1]?.focus();
        if (next.join('').length === 6) submit(next.join(''));
    };

    const onKeyDown = (i, e) => {
        if (e.key === 'Backspace' && !digits[i] && i > 0) refs.current[i - 1]?.focus();
    };

    const resend = async () => {
        setError('');
        setNotice('');
        try {
            setWait(await resendOtp(pending.challenge));
            setNotice('A new code is on its way.');
        } catch (err) {
            setError(err?.response?.data?.errors?.code?.[0] || err?.response?.data?.message || 'Could not send a new code.');
        }
    };

    return (
        <div className="space-y-5" data-testid="otp-step">
            <div className="flex items-start gap-3 p-4 rounded-2xl bg-[#00D4AA]/10 border border-[#00D4AA]/30">
                <svg className="w-5 h-5 mt-0.5 text-[#00A886] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
                <p className="text-sm text-gray-600">
                    {pending.purpose === 'verify'
                        ? 'Confirm your email to finish creating your account. '
                        : 'This is a new device for your account. '}
                    We sent a 6-digit code to <span className="font-semibold">{pending.email}</span>.
                </p>
            </div>

            {error && (
                <div className="bg-red-50 border border-red-200 rounded-2xl p-4">
                    <p className="text-red-600 text-sm font-medium">{error}</p>
                </div>
            )}
            {notice && !error && <p className="text-sm text-[#00A886] font-medium text-center">{notice}</p>}

            <div className="flex justify-center gap-2 sm:gap-3">
                {digits.map((d, i) => (
                    <input
                        key={i}
                        ref={(el) => { refs.current[i] = el; }}
                        value={d}
                        onChange={(e) => setAt(i, e.target.value)}
                        onKeyDown={(e) => onKeyDown(i, e)}
                        inputMode="numeric"
                        autoComplete={i === 0 ? 'one-time-code' : 'off'}
                        maxLength={6}
                        aria-label={`Digit ${i + 1}`}
                        data-testid={`otp-digit-${i}`}
                        className="w-12 h-14 text-center text-xl font-bold text-gray-900 border border-gray-200 rounded-xl outline-none transition-all duration-200 focus:ring-2 focus:ring-[#00D4AA] focus:border-[#00D4AA]"
                    />
                ))}
            </div>

            <button
                type="button"
                onClick={() => submit()}
                disabled={loading || code.length !== 6}
                data-testid="otp-verify"
                className="w-full py-3 bg-[#00D4AA] hover:bg-[#00B894] text-[#0A140C] rounded-xl font-bold text-sm transition-all duration-200 disabled:opacity-50 shadow-md hover:shadow-lg"
            >
                {loading ? 'Verifying…' : 'VERIFY'}
            </button>

            <div className="flex items-center justify-between text-sm">
                <button type="button" onClick={onBack} className="text-gray-500 hover:text-gray-700 font-medium">← Back</button>
                {wait > 0 ? (
                    <span className="text-gray-400">Resend code in {wait}s</span>
                ) : (
                    <button type="button" onClick={resend} data-testid="otp-resend" className="text-[#00D4AA] hover:text-[#00B894] font-medium">Resend code</button>
                )}
            </div>
        </div>
    );
}
