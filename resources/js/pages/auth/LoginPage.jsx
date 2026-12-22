import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from '../../components/LanguageSwitcher';
import { sanitizeInternalRedirect } from '../../services/shopShare';
import OtpStep from '../../components/auth/OtpStep';

export default function LoginPage() {
    const [searchParams] = useSearchParams();
    const redirectTarget = sanitizeInternalRedirect(searchParams.get('redirect'));
    const [credentials, setCredentials] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [googleLoading, setGoogleLoading] = useState(false);
    const [guestDevice, setGuestDevice] = useState(false);
    const [otp, setOtp] = useState(null);
    const { login, loginWithGoogle } = useAuth();
    const { t } = useTranslation();

    const redirectByRole = (role) => {
        if (redirectTarget) {
            window.location.href = redirectTarget;
            return;
        }
        if (role === 'admin') window.location.href = '/admin/dashboard';
        else if (role === 'business_owner') window.location.href = '/owner/dashboard';
        else if (role === 'employee') window.location.href = '/employee/dashboard';
        else if (role === 'transporter') window.location.href = '/transporter/dashboard';
        else window.location.href = '/customer/dashboard';
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        try {
            const userData = await login(credentials, password, { guestDevice });
            if (userData?.otpRequired) setOtp(userData);
            else redirectByRole(userData.role);
        } catch (err) { console.error('Login failed:', err);
            const msg = err.response?.data?.message
                || err.response?.data?.errors?.login?.[0]
                || 'Network error. Please try again.';
            setError(msg);
        } finally {
            setLoading(false);
        }
    };

    const handleGoogleLogin = async () => {
        setGoogleLoading(true);
        setError('');
        try {
            const userData = await loginWithGoogle();
            redirectByRole(userData.role);
        } catch (err) {
            if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') return;
            console.error('Google login failed:', err);
            const msg = err?.response?.data?.errors?.id_token?.[0]
                || err?.response?.data?.message
                || 'Google sign-in failed. Please try again.';
            setError(msg);
        } finally {
            setGoogleLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-white flex items-center justify-center px-6 py-12 auth-page">
            <div className="w-full max-w-2xl">
                <div className="text-center mb-12">
                    <div className="flex items-center justify-center gap-3 mb-8">
                        <div className="w-12 h-12 rounded-full flex items-center justify-center overflow-hidden border border-gray-100 shadow-sm">
                            <img src="/icons/icon-96x96.png?v=2" alt="M-TAI" className="w-10 h-10 rounded-full object-cover" />
                        </div>
                        <span className="text-gray-600 font-black text-3xl">M-TAI</span>
                    </div>
                    <p className="text-[10px] font-bold text-[#00D4AA] uppercase tracking-[3px] mb-3">{t("auth.login")}</p>
                    <h1 className="text-4xl font-black text-gray-600 mb-3">{t("auth.welcome_back")}</h1>
                    <p className="text-gray-500 text-lg">{t("auth.sign_in_continue")}</p>
                </div>

                {error && (
                    <div className="bg-red-50 border border-red-200 rounded-2xl p-4 mb-6">
                        <p className="text-red-600 text-sm font-medium">{error}</p>
                    </div>
                )}

                {otp ? (
                    <OtpStep pending={otp} onVerified={(u) => redirectByRole(u.role)} onBack={() => setOtp(null)} />
                ) : (
                <>
                <form onSubmit={handleSubmit} className="space-y-5">
                    <div>
                        <label className="block text-sm font-semibold text-gray-600 mb-1.5">
                            {t("common.email")} / {t("common.phone")}
                        </label>
                        <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                                </svg>
                            </div>
                            <input
                                type="text"
                                value={credentials}
                                onChange={(e) => setCredentials(e.target.value)}
                                className="w-full pl-11 pr-4 py-3 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-400 outline-none transition-all duration-200 focus:ring-2 focus:ring-[#00D4AA] focus:border-[#00D4AA]"
                                placeholder={t("auth.email_phone_placeholder")}
                                required
                            />
                        </div>
                    </div>
                    <div>
                        <label className="block text-sm font-semibold text-gray-600 mb-1.5">
                            {t("common.password")}
                        </label>
                        <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                </svg>
                            </div>
                            <input
                                type={showPassword ? 'text' : 'password'}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full pl-11 pr-11 py-3 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-400 outline-none transition-all duration-200 focus:ring-2 focus:ring-[#00D4AA] focus:border-[#00D4AA]"
                                placeholder={t("auth.password_placeholder")}
                                required
                            />
                            <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-gray-600 transition-colors">
                                {showPassword ? (
                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.878 9.878L3 3m6.878 6.878l4.242 4.242M21 21l-6.879-6.879" /></svg>
                                ) : (
                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                                )}
                            </button>
                        </div>
                    </div>
                    <label className="flex items-start gap-3 p-3 rounded-xl border border-gray-200 cursor-pointer hover:bg-gray-50" data-testid="guest-device-toggle">
                        <input
                            type="checkbox"
                            checked={guestDevice}
                            onChange={(e) => setGuestDevice(e.target.checked)}
                            className="mt-0.5 w-4 h-4 accent-[#00D4AA]"
                        />
                        <span>
                            <span className="block text-sm font-semibold text-gray-600">{t('auth.guest_device', 'Shared or borrowed device')}</span>
                            <span className="block text-xs text-gray-500">{t('auth.guest_device_hint', "Nothing is saved on this device, and you're signed out after 10 minutes of inactivity or when the tab closes.")}</span>
                        </span>
                    </label>
                    <div className="flex items-center justify-end mb-6">
                        <Link to="/forgot-password" className="text-sm text-[#00D4AA] hover:text-[#00B894] font-medium transition-colors">
                            {t("auth.forgot_password")}
                        </Link>
                    </div>
                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-3 bg-[#00D4AA] hover:bg-[#00B894] text-[#0A140C] rounded-xl font-bold text-sm transition-all duration-200 disabled:opacity-50 shadow-md hover:shadow-lg"
                    >
                        {loading ? t("common.loading") : t("common.login").toUpperCase()}
                    </button>
                </form>

                <div className="relative my-8">
                    <div className="absolute inset-0 flex items-center">
                        <div className="w-full border-t border-gray-200"></div>
                    </div>
                    <div className="relative flex justify-center text-sm">
                        <span className="bg-white px-4 text-gray-400">{t("auth.or_continue")}</span>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={googleLoading}
                    className="w-full flex items-center justify-center gap-3 py-3 border border-gray-200 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-50 hover:border-gray-300 transition-all duration-200 disabled:opacity-50"
                >
                    <svg className="w-5 h-5" viewBox="0 0 24 24">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                    </svg>
                    {googleLoading ? t("common.loading") : t("auth.google_signin")}
                </button>

                </>
                )}

                <div className="mt-10 text-center">
                    <p className="text-gray-500 text-sm">
                        {t("auth.dont_have_account")}{' '}
                        <Link
                            to={redirectTarget ? `/register?redirect=${encodeURIComponent(redirectTarget)}` : '/register'}
                            className="text-[#00D4AA] font-semibold hover:text-[#00B894] transition-colors"
                        >
                            {t("auth.sign_up")}
                        </Link>
                    </p>
                </div>
            </div>
        </div>
    );
}
