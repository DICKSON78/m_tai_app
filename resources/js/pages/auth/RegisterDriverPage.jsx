import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import OtpStep from '../../components/auth/OtpStep';
import LocationFields from '../../components/casfeta/LocationFields';

const COUNTRIES = [
    { code: 'TZ', dial: '+255' },
    { code: 'KE', dial: '+254' },
    { code: 'UG', dial: '+256' },
    { code: 'RW', dial: '+250' },
];

// Same vehicle types as the app's driver sign-up.
const VEHICLES = [
    { value: 'motorcycle', label: 'Boda boda', hint: 'Small parcels' },
    { value: 'tuktuk', label: 'Bajaji', hint: 'Light loads' },
    { value: 'car', label: 'Car', hint: 'Boxes and bags' },
    { value: 'pickup', label: 'Pickup', hint: 'Medium cargo' },
    { value: 'truck', label: 'Truck (Lori)', hint: 'Heavy cargo' },
    { value: 'bicycle', label: 'Bicycle', hint: 'Short trips' },
];

const inputClasses = 'w-full pl-4 pr-4 py-3 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-400 outline-none transition-all duration-200 focus:ring-2 focus:ring-[#00D4AA] focus:border-[#00D4AA]';

// adding: a signed-in customer/shop owner starts delivering on the same account (no account step).
export default function RegisterDriverPage({ adding = false }) {
    const { register, googleSignupToken, addRole } = useAuth();
    const [form, setForm] = useState({
        name: '', email: '', countryCode: '+255', phone: '', password: '', confirmPassword: '',
        vehicle: 'motorcycle', plate: '', region: '', district: '', ward: '',
    });
    const [googleToken, setGoogleToken] = useState(null);
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [otp, setOtp] = useState(null);
    // Same 3 steps as the app: account -> vehicle -> where you work.
    const first = adding ? 2 : 1;
    const [step, setStep] = useState(first);
    const [stepDir, setStepDir] = useState('left');
    const [animKey, setAnimKey] = useState(0);

    const goStep = (s, dir) => {
        setError('');
        setStepDir(dir);
        setStep(s);
        setAnimKey((k) => k + 1);
    };

    const accountNext = (e) => {
        e.preventDefault();
        if (!googleToken && form.password.length < 8) return setError('Password must be at least 8 characters');
        if (!googleToken && form.password !== form.confirmPassword) return setError('Passwords do not match');
        goStep(2, 'left');
    };

    const enter = stepDir === 'left' ? 'step-enter-left' : 'step-enter-right';
    const backBtn = (to) => (
        <button type="button" onClick={() => goStep(to, 'right')} className="flex-1 py-3 border border-gray-200 rounded-xl text-sm font-semibold text-gray-500 hover:bg-gray-50 transition-all">
            ← Back
        </button>
    );

    const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

    const signUpWithGoogle = async () => {
        setError('');
        try {
            const g = await googleSignupToken();
            setForm((f) => ({ ...f, email: g.email || f.email, name: f.name || g.name || '' }));
            setGoogleToken(g.idToken);
        } catch (err) {
            if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') return;
            setError('Google sign-up failed. Please try again.');
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        if (adding) {
            try {
                await addRole('transporter', { vehicle_type: form.vehicle, plate_number: form.plate.trim() || undefined, region: form.region || undefined });
                window.location.href = '/transporter/dashboard';
            } catch (err) {
                const data = err?.response?.data;
                setError((data?.errors && Object.values(data.errors).flat()[0]) || data?.message || 'Could not add the driver role. Please try again.');
            } finally {
                setLoading(false);
            }
            return;
        }
        try {
            const result = await register({
                name: form.name.trim(),
                email: form.email.trim(),
                phone: `${form.countryCode}${form.phone}`.replace(/\s/g, ''),
                password: googleToken ? undefined : form.password,
                password_confirmation: googleToken ? undefined : form.confirmPassword,
                google_id_token: googleToken || undefined,
                vehicle_type: form.vehicle,
                plate_number: form.plate.trim() || undefined,
                region: form.region || undefined,
            }, 'transporter');

            if (result?.otpRequired) return setOtp(result);
            if (result?.id) window.location.href = '/transporter/dashboard';
            else {
                setError(result?.message || 'Registration failed. Please try again.');
                // Account fields (e.g. email taken) live on step 1.
                if (result?.errors && ['name', 'email', 'phone', 'password'].some((f) => result.errors[f])) goStep(1, 'right');
            }
        } finally {
            setLoading(false);
        }
    };

    if (otp) {
        return (
            <div className="min-h-screen bg-white flex items-center justify-center px-6 py-12 auth-page">
                <div className="w-full max-w-md">
                    <div className="text-center mb-8">
                        <p className="text-[10px] font-bold text-[#00D4AA] uppercase tracking-[3px] mb-3">CONFIRM YOUR EMAIL</p>
                        <h1 className="text-3xl font-black text-gray-600">Enter your code</h1>
                    </div>
                    <OtpStep pending={otp} onVerified={() => { window.location.href = '/transporter/dashboard'; }} onBack={() => setOtp(null)} />
                </div>
            </div>
        );
    }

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
                    <p className="text-[10px] font-bold text-[#00D4AA] uppercase tracking-[3px] mb-3">{adding ? 'DELIVER WITH YOUR ACCOUNT' : 'DRIVER REGISTRATION'}</p>
                    <h1 className="text-4xl font-black text-gray-600 mb-3">Start Delivering</h1>
                    <p className="text-gray-500 text-lg">{['Your account', 'Your vehicle', 'Where you work'][step - 1]}</p>
                    <div className="flex items-center justify-center gap-3 mt-4" data-testid="driver-stepper">
                        {[1, 2, 3].filter((s) => s >= first).map((s) => (
                            <React.Fragment key={s}>
                                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${step >= s ? 'bg-[#00D4AA] text-[#0A140C]' : 'bg-gray-200 text-gray-400'}`}>{s - first + 1}</div>
                                {s < 3 && <div className={`w-8 h-0.5 ${step > s ? 'bg-[#00D4AA]' : 'bg-gray-200'}`}></div>}
                            </React.Fragment>
                        ))}
                    </div>
                </div>

                {error && (
                    <div className="bg-red-50 border border-red-200 rounded-2xl p-4 mb-6">
                        <p className="text-red-600 text-sm font-medium">{error}</p>
                    </div>
                )}

                {step === 1 && (
                <form key={`d1-${animKey}`} onSubmit={accountNext} className={`space-y-5 ${enter}`} data-testid="driver-form">
                    {googleToken ? (
                        <div className="flex items-center gap-3 p-3 rounded-xl border border-[#00D4AA]/40 bg-[#00D4AA]/10 text-sm text-gray-600">
                            <svg className="w-5 h-5 text-[#00A886] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                            <span className="flex-1">Signing up with Google · <span className="font-semibold">{form.email}</span></span>
                            <button type="button" onClick={() => setGoogleToken(null)} className="text-[#00D4AA] hover:text-[#00B894] font-medium">Use password</button>
                        </div>
                    ) : (
                        <button type="button" onClick={signUpWithGoogle} data-testid="google-signup" className="w-full flex items-center justify-center gap-3 py-3 border border-gray-200 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-50 hover:border-gray-300 transition-all duration-200">
                            <svg className="w-5 h-5" viewBox="0 0 24 24">
                                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
                                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                            </svg>
                            Sign up with Google
                        </button>
                    )}

                    <div className="grid md:grid-cols-2 gap-5">
                        <div>
                            <label className="block text-sm font-semibold text-gray-600 mb-1.5">Full Name</label>
                            <input type="text" value={form.name} onChange={(e) => set('name', e.target.value)} className={inputClasses} placeholder="Your full name" required />
                        </div>
                        <div>
                            <label className="block text-sm font-semibold text-gray-600 mb-1.5">Email</label>
                            <input type="email" value={form.email} onChange={(e) => set('email', e.target.value)} readOnly={!!googleToken} className={inputClasses} placeholder="email@example.com" required />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-semibold text-gray-600 mb-1.5">Phone Number</label>
                        <div className="flex gap-2">
                            <select value={form.countryCode} onChange={(e) => set('countryCode', e.target.value)} className="w-32 px-3 py-3 border border-gray-200 rounded-xl text-sm text-gray-900 outline-none bg-white">
                                {COUNTRIES.map((c) => <option key={c.code} value={c.dial}>{c.code} {c.dial}</option>)}
                            </select>
                            <input type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} className={`flex-1 ${inputClasses}`} placeholder="712 345 678" required />
                        </div>
                    </div>

                    {!googleToken && (
                        <div className="grid md:grid-cols-2 gap-5">
                            <div>
                                <label className="block text-sm font-semibold text-gray-600 mb-1.5">Password</label>
                                <div className="relative">
                                    <input type={showPassword ? 'text' : 'password'} value={form.password} onChange={(e) => set('password', e.target.value)} className={`${inputClasses} pr-16`} placeholder="Min. 8 characters" required />
                                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute inset-y-0 right-0 pr-3.5 text-xs font-semibold text-gray-400 hover:text-gray-600">
                                        {showPassword ? 'Hide' : 'Show'}
                                    </button>
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-gray-600 mb-1.5">Confirm Password</label>
                                <input type={showPassword ? 'text' : 'password'} value={form.confirmPassword} onChange={(e) => set('confirmPassword', e.target.value)} className={inputClasses} placeholder="Re-enter password" required />
                            </div>
                        </div>
                    )}

                    <button type="submit" className="w-full py-3 bg-[#00D4AA] hover:bg-[#00B894] text-[#0A140C] rounded-xl font-bold text-sm transition-all duration-200 shadow-md hover:shadow-lg">
                        Continue →
                    </button>
                </form>
                )}

                {step === 2 && (
                <form key={`d2-${animKey}`} onSubmit={(e) => { e.preventDefault(); goStep(3, 'left'); }} className={`space-y-5 ${enter}`}>
                    <div>
                        <label className="block text-sm font-semibold text-gray-600 mb-2">Vehicle</label>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                            {VEHICLES.map((v) => (
                                <button
                                    key={v.value}
                                    type="button"
                                    onClick={() => set('vehicle', v.value)}
                                    className={`text-left p-3 rounded-xl border transition-all ${form.vehicle === v.value ? 'border-[#00D4AA] bg-[#00D4AA]/10' : 'border-gray-200 hover:border-gray-300'}`}
                                >
                                    <span className="block text-sm font-semibold text-gray-600">{v.label}</span>
                                    <span className="block text-xs text-gray-400">{v.hint}</span>
                                </button>
                            ))}
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-semibold text-gray-600 mb-1.5">Plate Number (optional)</label>
                        <input type="text" value={form.plate} onChange={(e) => set('plate', e.target.value.toUpperCase())} className={inputClasses} placeholder="e.g. MC 123 ABC" />
                    </div>

                    <div className="flex gap-3">
                        {!adding && backBtn(1)}
                        <button type="submit" className="flex-1 py-3 bg-[#00D4AA] hover:bg-[#00B894] text-[#0A140C] rounded-xl font-bold text-sm transition-all duration-200 shadow-md hover:shadow-lg">
                            Continue →
                        </button>
                    </div>
                </form>
                )}

                {step === 3 && (
                <form key={`d3-${animKey}`} onSubmit={handleSubmit} className={`space-y-5 ${enter}`}>
                    <p className="text-sm text-gray-500">You get delivery offers in this area first.</p>

                    <LocationFields
                        value={{ region: form.region, district: form.district, ward: form.ward }}
                        onChange={(loc) => setForm((prev) => ({ ...prev, ...loc }))}
                        className={inputClasses}
                    />

                    <div className="flex gap-3">
                        {backBtn(2)}
                        <button
                            type="submit"
                            disabled={loading}
                            className="flex-1 py-3 bg-[#00D4AA] hover:bg-[#00B894] text-[#0A140C] rounded-xl font-bold text-sm transition-all duration-200 disabled:opacity-50 shadow-md hover:shadow-lg"
                        >
                            {loading ? 'Creating account…' : 'CREATE DRIVER ACCOUNT'}
                        </button>
                    </div>
                </form>
                )}

                {!adding && <div className="mt-10 text-center">
                    <p className="text-gray-500 text-sm">
                        Already have an account?{' '}
                        <Link to="/login" className="text-[#00D4AA] font-semibold hover:text-[#00B894] transition-colors">Login</Link>
                    </p>
                </div>}
            </div>
        </div>
    );
}
