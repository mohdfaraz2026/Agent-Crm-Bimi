import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Users, Loader2, AlertCircle, ArrowRight, Lock, Mail, User, Phone } from 'lucide-react';
import { useToast } from '../../components/ui/toast';
import { agentStaffService } from '../../services/agentStaffService';

const TeamRegistration = () => {
    const navigate = useNavigate();
    const toast = useToast();
    const [searchParams] = useSearchParams();
    const referralCode = (searchParams.get('ref') || '').trim();

    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [referralInfo, setReferralInfo] = useState(null);
    const [emailVerified, setEmailVerified] = useState(false);
    const [formData, setFormData] = useState({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        password: '',
        confirmPassword: ''
    });

    // SEO and OG Tags
    useEffect(() => {
        const publicOrigin = (window.location.origin || '').replace(/\/$/, '');
        const title = `Join Agent Team | ${referralInfo?.agentName || 'BIMI University'} Recruitment Partner`;
        const description = "Accept your invitation to join an authorized recruitment team for BIMI University (Kyrgyzstan). Register now to start managing student applications.";
        const ogImage = publicOrigin + "/og-image/Agent.jpg";
        const currentUrl = publicOrigin + window.location.pathname + window.location.search;

        // Set Title
        document.title = title;

        // Helper to set or update meta tags
        const setMetaTag = (property, content, attr = 'property') => {
            let element = document.querySelector(`meta[${attr}="${property}"]`);
            if (!element) {
                element = document.createElement('meta');
                element.setAttribute(attr, property);
                document.head.appendChild(element);
            }
            element.setAttribute('content', content);
        };

        // Standard SEO
        setMetaTag('description', description, 'name');

        let canonical = document.querySelector('link[rel="canonical"]');
        if (!canonical) {
            canonical = document.createElement('link');
            canonical.setAttribute('rel', 'canonical');
            document.head.appendChild(canonical);
        }
        canonical.setAttribute('href', currentUrl);

        // Open Graph tags
        setMetaTag('og:title', title);
        setMetaTag('og:description', description);
        setMetaTag('og:image', ogImage);
        setMetaTag('og:image:secure_url', ogImage);
        setMetaTag('og:image:type', 'image/jpeg');
        setMetaTag('og:url', currentUrl);
        setMetaTag('og:type', 'website');
        setMetaTag('og:image:width', '1200');
        setMetaTag('og:image:height', '630');

        // WhatsApp / Schema.org
        setMetaTag('image', ogImage, 'itemprop');
        setMetaTag('thumbnailUrl', ogImage, 'itemprop');

        // Twitter tags
        setMetaTag('twitter:card', 'summary_large_image', 'name');
        setMetaTag('twitter:url', currentUrl, 'name');
        setMetaTag('twitter:title', title, 'name');
        setMetaTag('twitter:description', description, 'name');
        setMetaTag('twitter:image', ogImage, 'name');

        return () => {
            document.title = referralInfo?.agentName ? `Join ${referralInfo.agentName}` : "Join Agent Team";
        };
    }, [referralInfo, referralCode]);

    useEffect(() => {
        const fetchReferralDetails = async () => {
            if (!referralCode) {
                setError('Invalid team registration link.');
                setLoading(false);
                return;
            }

            try {
                const response = await agentStaffService.getTeamReferralDetails(referralCode);
                setReferralInfo(response?.data || null);
                setError('');
            } catch (err) {
                setError(err?.response?.data?.message || 'Invalid or expired team registration link.');
            } finally {
                setLoading(false);
            }
        };

        fetchReferralDetails();
    }, [referralCode]);

    const handleChange = (e) => {
        setFormData((prev) => ({
            ...prev,
            [e.target.name]: e.target.value
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (!formData.firstName.trim() || !formData.lastName.trim() || !formData.email.trim()) {
            toast.error('Please fill all required fields.');
            return;
        }

        if (formData.password.length < 8) {
            toast.error('Password must be at least 8 characters long.');
            return;
        }

        if (formData.password !== formData.confirmPassword) {
            toast.error('Passwords do not match.');
            return;
        }

        try {
            setSubmitting(true);
            await agentStaffService.registerTeamFromReferral({
                referralCode,
                firstName: formData.firstName,
                lastName: formData.lastName,
                email: formData.email,
                phone: formData.phone,
                password: formData.password
            });

            toast.success('Team account created successfully. Please login.');
            navigate('/login?role=AGENT');
        } catch (err) {
            toast.error(err?.response?.data?.message || 'Failed to create team account.');
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
                    <Loader2 className="w-10 h-10 text-blue-600 animate-spin mx-auto mb-4" />
                    <h2 className="text-xl font-bold text-gray-900 mb-2">Validating Link...</h2>
                    <p className="text-sm text-gray-500">Please wait while we verify your team invite link.</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
                    <div className="w-14 h-14 bg-red-100 text-red-500 rounded-full flex items-center justify-center mx-auto mb-5">
                        <AlertCircle className="w-7 h-7" />
                    </div>
                    <h2 className="text-xl font-bold text-gray-900 mb-2">Link Not Available</h2>
                    <p className="text-sm text-gray-500 mb-6">{error}</p>
                    <button
                        onClick={() => navigate('/login')}
                        className="w-full bg-gray-900 text-white font-semibold py-3 px-4 rounded-xl hover:bg-gray-800 transition-colors"
                    >
                        Go to Login
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
            <div className="sm:mx-auto sm:w-full sm:max-w-md">
                <div className="flex justify-center mb-5">
                    <div className="w-16 h-16 bg-blue-600 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-blue-200">
                        <Users size={30} />
                    </div>
                </div>
                <h2 className="text-center text-3xl font-extrabold text-gray-900">Join Agent Team</h2>
                <p className="mt-2 text-center text-sm text-gray-600">
                    You are joining <span className="font-semibold text-gray-900">{referralInfo?.agentName || 'Agent Team'}</span>
                </p>
            </div>

            <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
                <div className="bg-white py-8 px-4 shadow-xl shadow-gray-200/50 sm:rounded-2xl sm:px-10 border border-gray-100">
                    <form className="space-y-5" onSubmit={handleSubmit}>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-1">First Name</label>
                                <div className="relative rounded-xl shadow-sm">
                                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                        <User className="h-4 w-4 text-gray-400" />
                                    </div>
                                    <input
                                        type="text"
                                        name="firstName"
                                        required
                                        value={formData.firstName}
                                        onChange={handleChange}
                                        className="block w-full pl-10 pr-4 py-3 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                                        placeholder="First name"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-1">Last Name</label>
                                <div className="relative rounded-xl shadow-sm">
                                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                        <User className="h-4 w-4 text-gray-400" />
                                    </div>
                                    <input
                                        type="text"
                                        name="lastName"
                                        required
                                        value={formData.lastName}
                                        onChange={handleChange}
                                        className="block w-full pl-10 pr-4 py-3 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                                        placeholder="Last name"
                                    />
                                </div>
                            </div>
                        </div>
                        <div>
                             <label className="block text-sm font-semibold text-gray-700 mb-1">Phone Number <span className="text-gray-400 font-normal text-[11px]">(Optional)</span></label>
                             <div className="relative rounded-xl shadow-sm">
                                 <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                     <Phone className="h-4 w-4 text-gray-400" />
                                 </div>
                                 <input
                                     type="tel"
                                     name="phone"
                                     value={formData.phone}
                                     onChange={handleChange}
                                     className="block w-full pl-10 pr-4 py-3 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                                     placeholder="Enter mobile number"
                                 />
                             </div>
                         </div>

                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1">Email Address</label>
                            <div className="relative rounded-xl shadow-sm">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <Mail className="h-4 w-4 text-gray-400" />
                                </div>
                                <input
                                    type="email"
                                    name="email"
                                    required
                                    value={formData.email}
                                    onChange={handleChange}
                                    className="block w-full pl-10 pr-4 py-3 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                                    placeholder="you@example.com"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1">Create Password</label>
                            <div className="relative rounded-xl shadow-sm">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <Lock className="h-4 w-4 text-gray-400" />
                                </div>
                                <input
                                    type="password"
                                    name="password"
                                    required
                                    value={formData.password}
                                    onChange={handleChange}
                                    className="block w-full pl-10 pr-4 py-3 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                                    placeholder="At least 8 characters"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1">Confirm Password</label>
                            <div className="relative rounded-xl shadow-sm">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                    <Lock className="h-4 w-4 text-gray-400" />
                                </div>
                                <input
                                    type="password"
                                    name="confirmPassword"
                                    required
                                    value={formData.confirmPassword}
                                    onChange={handleChange}
                                    className="block w-full pl-10 pr-4 py-3 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none"
                                    placeholder="Re-enter password"
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={submitting}
                            className="w-full flex justify-center py-3.5 px-4 rounded-xl text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 transition-all disabled:opacity-70"
                        >
                            {submitting ? (
                                <span className="flex items-center gap-2">
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Creating Account...
                                </span>
                            ) : (
                                <span className="flex items-center gap-2">
                                    Create Team Account
                                    <ArrowRight className="w-4 h-4" />
                                </span>
                            )}
                        </button>
                    </form>
                </div>

                <p className="mt-6 text-center text-sm text-gray-600">
                    Already have an account?{' '}
                    <Link to="/login?role=AGENT" className="font-bold text-blue-600 hover:text-blue-500">
                        Sign in
                    </Link>
                </p>
            </div>
        </div>
    );
};

export default TeamRegistration;
