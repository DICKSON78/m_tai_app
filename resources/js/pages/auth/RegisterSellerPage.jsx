import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import OtpStep from '../../components/auth/OtpStep';
import { useTranslation } from 'react-i18next';
import LocationFields from '../../components/casfeta/LocationFields';
import StreetField from '../../components/casfeta/StreetField';

const COUNTRIES = [
    { code: 'TZ', name: 'Tanzania', dial: '+255' },
    { code: 'KE', name: 'Kenya', dial: '+254' },
    { code: 'UG', name: 'Uganda', dial: '+256' },
    { code: 'RW', name: 'Rwanda', dial: '+250' },
];

// Same list as the app's "What do you sell?" so shops look alike whichever way they signed up.
const INDUSTRIES = [
    { value: '', label: 'What do you sell?' },
    ...['Groceries & Retail', 'Fashion & Clothing', 'Electronics', 'Hardware & Building', 'Pharmacy & Health',
        'Beauty & Cosmetics', 'Food & Restaurant', 'Agriculture', 'Wholesale', 'Other'].map((c) => ({ value: c, label: c })),
];

const BUSINESS_TYPES = [
    { value: '', label: 'Select business type' },
    { value: 'sole_proprietor', label: 'Sole Proprietor' },
    { value: 'partnership', label: 'Partnership' },
    { value: 'limited_company', label: 'Limited Company' },
    { value: 'corporation', label: 'Corporation' },
    { value: 'other', label: 'Other' },
];

// adding: a signed-in customer/driver opens a shop on the same account (no account step).
export default function RegisterSellerPage({ adding = false }) {
    const [step, setStep] = useState(1);
    const [stepDir, setStepDir] = useState('left');
    const [userType, setUserType] = useState('');
    const [animKey, setAnimKey] = useState(0);
    const [formData, setFormData] = useState({
        firstName: '',
        middleName: '',
        lastName: '',
        email: '',
        phone: '',
        countryCode: '+255',
        password: '',
        confirmPassword: '',
        businessName: '',
        businessRegNo: '',
        industry: '',
        businessType: '',
        region: '',
        district: '',
        ward: '',
        street: '',
    });
    const [error, setError] = useState('');
    const [otp, setOtp] = useState(null);
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const { register, googleSignupToken, addRole, user } = useAuth();
    // Signed up with Google: verified email, no password needed.
    const [googleToken, setGoogleToken] = useState(null);

    const signUpWithGoogle = async () => {
        setError('');
        try {
            const g = await googleSignupToken();
            const parts = (g.name || '').trim().split(/\s+/);
            setFormData((f) => ({
                ...f,
                email: g.email || f.email,
                firstName: f.firstName || parts[0] || '',
                lastName: f.lastName || (parts.length > 1 ? parts[parts.length - 1] : ''),
            }));
            setGoogleToken(g.idToken);
        } catch (err) {
            if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') return;
            setError('Google sign-up failed. Please try again.');
        }
    };
    const { t } = useTranslation();

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const goStep = (s, dir) => {
        setStepDir(dir);
        setStep(s);
        setAnimKey(k => k + 1);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        if (adding) {
            if (!formData.region || !formData.district) {
                setError('Region and District are required');
                setLoading(false);
                return;
            }
            try {
                await addRole('business_owner', {
                    business_name: formData.businessName || `${user?.name || ''}'s Business`.trim(),
                    business_type: formData.businessType || 'sole_proprietor',
                    business_category: formData.industry || 'Other',
                    region: formData.region,
                    district: formData.district,
                    ward: formData.ward || null,
                    street: formData.street || null,
                });
                window.location.href = '/owner/dashboard';
            } catch (err) {
                const data = err?.response?.data;
                setError((data?.errors && Object.values(data.errors).flat()[0]) || data?.message || 'Could not open the shop. Please try again.');
            } finally {
                setLoading(false);
            }
            return;
        }

        if (!googleToken && formData.password !== formData.confirmPassword) {
            setError('Passwords do not match');
            setLoading(false);
            return;
        }

        if (!googleToken && formData.password.length < 8) {
            setError('Password must be at least 8 characters');
            setLoading(false);
            return;
        }

        if (!formData.region || !formData.district) {
            setError('Region and District are required');
            setLoading(false);
            return;
        }

        const fullName = [formData.firstName, formData.middleName, formData.lastName].filter(Boolean).join(' ');

        try {
            const result = await register({
                name: fullName,
                email: formData.email,
                phone: `${formData.countryCode}${formData.phone}`.replace(/\s/g, ''),
                password: googleToken ? undefined : formData.password,
                password_confirmation: googleToken ? undefined : formData.confirmPassword,
                google_id_token: googleToken || undefined,
                business_name: formData.businessName || fullName + "'s Business",
                business_type: formData.businessType || 'sole_proprietor',
                business_category: formData.industry || 'Other',
                region: formData.region,
                district: formData.district,
                ward: formData.ward || null,
                street: formData.street || null,
            });

            if (result && result.otpRequired) {
                setOtp(result);
                return;
            }
            if (result && result.id) {
                window.location.href = '/owner/dashboard';
            } else if (result && result.message) {
                setError(result.message);
            } else {
                window.location.href = '/login';
            }
        } catch (err) { console.error('Registration failed:', err);
            const msg = err?.response?.data?.message || err?.response?.data?.errors?.name?.[0] || 'Registration failed. Please try again.';
            setError(msg);
        } finally {
            setLoading(false);
        }
    };

    const inputClasses = "w-full pl-11 pr-4 py-3 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-400 outline-none transition-all duration-200 focus:ring-2 focus:ring-[#00D4AA] focus:border-[#00D4AA]";

    if (otp) {
        return (
            <div className="min-h-screen bg-white flex items-center justify-center px-6 py-12 auth-page">
                <div className="w-full max-w-md">
                    <div className="text-center mb-8">
                        <p className="text-[10px] font-bold text-[#00D4AA] uppercase tracking-[3px] mb-3">CONFIRM YOUR EMAIL</p>
                        <h1 className="text-3xl font-black text-gray-600">Enter your code</h1>
                    </div>
                    <OtpStep pending={otp} onVerified={() => { window.location.href = '/owner/dashboard'; }} onBack={() => setOtp(null)} />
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
                    <p className="text-[10px] font-bold text-[#00D4AA] uppercase tracking-[3px] mb-3">{adding ? 'Open a shop on your account' : 'Seller Registration'}</p>
                    <h1 className="text-4xl font-black text-gray-600 mb-3">Start Selling</h1>
                    {step === 1 && <p className="text-gray-500 text-lg">Choose your seller type to get started</p>}
                    {step > 1 && (
                        <div className="flex items-center justify-center gap-3 mt-4">
                            {(adding ? [1, 3] : [1, 2, 3]).map((s, i, all) => (
                                <React.Fragment key={s}>
                                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${step >= s ? 'bg-[#00D4AA] text-[#0A140C]' : 'bg-gray-200 text-gray-400'}`}>{i + 1}</div>
                                    {i < all.length - 1 && <div className={`w-8 h-0.5 ${step > s ? 'bg-[#00D4AA]' : 'bg-gray-200'}`}></div>}
                                </React.Fragment>
                            ))}
                        </div>
                    )}
                </div>

                {error && (
                    <div className="bg-red-50 border border-red-200 rounded-2xl p-4 mb-6">
                        <p className="text-red-600 text-sm font-medium">{error}</p>
                    </div>
                )}

                {!userType && step === 1 && (
                    <div className="grid md:grid-cols-2 gap-6 mb-10">
                        <button
                            onClick={() => { setUserType('individual'); goStep(adding ? 3 : 2, 'left'); }}
                            className="group relative bg-white border border-gray-200 rounded-2xl p-8 text-left hover:border-[#00D4AA] hover:shadow-lg hover:shadow-[#00D4AA]/10 transition-all duration-500"
                        >
                            <div className="w-16 h-16 bg-[#00D4AA]/10 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 group-hover:bg-[#00D4AA]/20 transition-all duration-300">
                                <svg className="w-8 h-8 text-[#00D4AA]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                </svg>
                            </div>
                            <h3 className="text-xl font-bold text-gray-600 mb-2">Individual Seller</h3>
                            <p className="text-gray-500 text-sm mb-6">Sell as a person without a registered business entity.</p>
                            <div className="flex items-center gap-2 text-[#00D4AA] font-semibold text-sm">
                                <span>Get Started</span>
                                <svg className="w-4 h-4 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                                </svg>
                            </div>
                        </button>

                        <button
                            onClick={() => { setUserType('business'); goStep(adding ? 3 : 2, 'left'); }}
                            className="group relative bg-white border border-gray-200 rounded-2xl p-8 text-left hover:border-[#00D4AA] hover:shadow-lg hover:shadow-[#00D4AA]/10 transition-all duration-500"
                        >
                            <div className="w-16 h-16 bg-[#00D4AA]/10 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 group-hover:bg-[#00D4AA]/20 transition-all duration-300">
                                <svg className="w-8 h-8 text-[#00D4AA]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                                </svg>
                            </div>
                            <h3 className="text-xl font-bold text-gray-600 mb-2">Business Seller</h3>
                            <p className="text-gray-500 text-sm mb-6">Sell under a registered business entity.</p>
                            <div className="flex items-center gap-2 text-[#00D4AA] font-semibold text-sm">
                                <span>Get Started</span>
                                <svg className="w-4 h-4 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                                </svg>
                            </div>
                        </button>
                    </div>
                )}

                {userType && step === 2 && (
                    <form key={`step2-${animKey}`} onSubmit={(e) => { e.preventDefault(); goStep(3, 'left'); }} className={`space-y-5 ${stepDir === 'left' ? 'step-enter-left' : 'step-enter-right'}`}>
                        {googleToken ? (
                            <div className="flex items-center gap-3 p-3 rounded-xl border border-[#00D4AA]/40 bg-[#00D4AA]/10 text-sm text-gray-600" data-testid="google-linked">
                                <svg className="w-5 h-5 text-[#00A886] shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                <span className="flex-1">Signing up with Google · <span className="font-semibold">{formData.email}</span></span>
                                <button type="button" onClick={() => setGoogleToken(null)} className="text-[#00D4AA] hover:text-[#00B894] font-medium">Use password</button>
                            </div>
                        ) : (
                            <button type="button" onClick={signUpWithGoogle} data-testid="google-signup" className="w-full flex items-center justify-center gap-3 py-3 border border-gray-200 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-50 hover:border-gray-300 transition-all duration-200">
                                <svg className="w-5 h-5" viewBox="0 0 24 24">
                                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
                                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                                </svg>
                                Sign up with Google
                            </button>
                        )}
                        <div className="grid md:grid-cols-2 gap-5">
                            <div>
                                <label className="block text-sm font-semibold text-gray-600 mb-1.5">First Name</label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                        <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                        </svg>
                                    </div>
                                    <input type="text" name="firstName" value={formData.firstName} onChange={handleChange} className={inputClasses} placeholder="First name" required />
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-gray-600 mb-1.5">Middle Name</label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                        <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                        </svg>
                                    </div>
                                    <input type="text" name="middleName" value={formData.middleName} onChange={handleChange} className={inputClasses} placeholder="Middle name (optional)" />
                                </div>
                            </div>
                        </div>
                        <div>
                            <label className="block text-sm font-semibold text-gray-600 mb-1.5">Last Name</label>
                            <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                    <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                    </svg>
                                </div>
                                <input type="text" name="lastName" value={formData.lastName} onChange={handleChange} className={inputClasses} placeholder="Last name" required />
                            </div>
                        </div>
                        <div className="grid md:grid-cols-2 gap-5">
                            <div>
                                <label className="block text-sm font-semibold text-gray-600 mb-1.5">Email</label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                        <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                                        </svg>
                                    </div>
                                    <input type="email" name="email" value={formData.email} onChange={handleChange} readOnly={!!googleToken} className={inputClasses} placeholder="email@example.com" required />
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-gray-600 mb-1.5">Phone Number</label>
                                <div className="flex gap-2">
                                    <select name="countryCode" value={formData.countryCode} onChange={handleChange} className="w-32 px-3 py-3 border border-gray-200 rounded-xl text-sm text-gray-900 outline-none bg-white">
                                        {COUNTRIES.map(c => (
                                            <option key={c.code} value={c.dial}>{c.code} {c.dial}</option>
                                        ))}
                                    </select>
                                    <input type="tel" name="phone" value={formData.phone} onChange={handleChange} className="flex-1 px-4 py-3 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-400 outline-none transition-all duration-200 focus:ring-2 focus:ring-[#00D4AA] focus:border-[#00D4AA]" placeholder="712 345 678" required />
                                </div>
                            </div>
                        </div>
                        {!googleToken && (
                        <div className="grid md:grid-cols-2 gap-5">
                            <div>
                                <label className="block text-sm font-semibold text-gray-600 mb-1.5">Password</label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                        <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                        </svg>
                                    </div>
                                    <input type={showPassword ? 'text' : 'password'} name="password" value={formData.password} onChange={handleChange} className={`${inputClasses} pr-11`} placeholder="Min. 8 characters" required />
                                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-gray-400 hover:text-gray-600 transition-colors">
                                        {showPassword ? (
                                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.878 9.878L3 3m6.878 6.878l4.242 4.242M21 21l-6.879-6.879" /></svg>
                                        ) : (
                                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                                        )}
                                    </button>
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-gray-600 mb-1.5">Confirm Password</label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                        <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                                        </svg>
                                    </div>
                                    <input type={showPassword ? 'text' : 'password'} name="confirmPassword" value={formData.confirmPassword} onChange={handleChange} className={inputClasses} placeholder="Re-enter password" required />
                                </div>
                            </div>
                        </div>
                        )}
                        <button type="submit" className="w-full py-3 bg-[#00D4AA] hover:bg-[#00B894] text-[#0A140C] rounded-xl font-bold text-sm transition-all duration-200 shadow-md hover:shadow-lg">
                            Continue →
                        </button>
                    </form>
                )}

                {userType && step === 3 && (
                    <form key={`step3-${animKey}`} onSubmit={handleSubmit} className={`space-y-5 ${stepDir === 'left' ? 'step-enter-left' : 'step-enter-right'}`}>
                        <div className="grid md:grid-cols-2 gap-5">
                            <div>
                                <label className="block text-sm font-semibold text-gray-600 mb-1.5">What do you sell?</label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                        <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                                        </svg>
                                    </div>
                                    <select name="industry" value={formData.industry} onChange={handleChange} required className="w-full pl-11 pr-4 py-3 border border-gray-200 rounded-xl text-sm text-gray-900 outline-none bg-white appearance-none">
                                        {INDUSTRIES.map(ind => (
                                            <option key={ind.value} value={ind.value}>{ind.label}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            {userType === 'business' && (
                                <div>
                                    <label className="block text-sm font-semibold text-gray-600 mb-1.5">Business Type</label>
                                    <div className="relative">
                                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                            <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                                            </svg>
                                        </div>
                                        <select name="businessType" value={formData.businessType} onChange={handleChange} className="w-full pl-11 pr-4 py-3 border border-gray-200 rounded-xl text-sm text-gray-900 outline-none bg-white appearance-none">
                                            {BUSINESS_TYPES.map(bt => (
                                                <option key={bt.value} value={bt.value}>{bt.label}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            )}
                        </div>
                        {userType === 'business' && (
                            <>
                                <div>
                                    <label className="block text-sm font-semibold text-gray-600 mb-1.5">Business Name</label>
                                    <div className="relative">
                                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                            <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                                            </svg>
                                        </div>
                                        <input type="text" name="businessName" value={formData.businessName} onChange={handleChange} className={inputClasses} placeholder="Business name" required />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-sm font-semibold text-gray-600 mb-1.5">Business Registration No.</label>
                                    <div className="relative">
                                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                            <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                            </svg>
                                        </div>
                                        <input type="text" name="businessRegNo" value={formData.businessRegNo} onChange={handleChange} className={inputClasses} placeholder="e.g. REG-12345" />
                                    </div>
                                </div>
                            </>
                        )}
                        <LocationFields
                            value={{ region: formData.region, district: formData.district, ward: formData.ward }}
                            onChange={(loc) => setFormData((prev) => ({ ...prev, ...loc }))}
                            className={inputClasses.replace('pl-11', 'pl-4')}
                        />
                        <div className="grid md:grid-cols-2 gap-5">
                            <StreetField label="Street Address" value={formData.street} onChange={(v) => setFormData(prev => ({ ...prev, street: v }))} wardId={formData.ward_id} className={inputClasses.replace('pl-11', 'pl-4')} placeholder="Street address" icon={
                                <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                </svg>
                            } />
                        </div>
                        <div className="flex gap-3">
                            <button type="button" onClick={() => { if (adding) { setUserType(''); goStep(1, 'right'); } else goStep(2, 'right'); }} className="flex-1 py-3 border border-gray-200 rounded-xl text-sm font-semibold text-gray-500 hover:bg-gray-50 transition-all">
                                ← Back
                            </button>
                            <button type="submit" disabled={loading} className="flex-1 py-3 bg-[#00D4AA] hover:bg-[#00B894] text-[#0A140C] rounded-xl font-bold text-sm transition-all duration-200 disabled:opacity-50 shadow-md hover:shadow-lg">
                                {loading ? 'Creating...' : 'CREATE ACCOUNT'}
                            </button>
                        </div>
                    </form>
                )}

                {!adding && <div className="mt-10 text-center">
                    <p className="text-gray-500 text-sm">
                        Already have an account?{' '}
                        <Link to="/login" className="text-[#00D4AA] font-semibold hover:text-[#00B894] transition-colors">Sign In</Link>
                    </p>
                </div>}
            </div>
        </div>
    );
}
