import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Loader2, Save, ChevronLeft, Eye, EyeOff } from 'lucide-react';
import counsellorService from '../../services/counsellorService';
import apiClient from '../../services/apiClient';
import { useToast } from '../../components/ui/toast';
import PageHeader from '../../components/layout/PageHeader';

const AdminCreateCounsellor = () => {
    const navigate = useNavigate();
    const toast = useToast();
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [formData, setFormData] = useState({
        fullName: '',
        email: '',
        countryCode: '+91',
        phone: '',
        password: '',
        designation: '',
        companyName: '',
        approvalStatus: 'approved' // Admins create approved counsellors by default
    });
    const [countries, setCountries] = useState([]);

    useEffect(() => {
        const fetchCountries = async () => {
            try {
                const response = await apiClient.get('/countries');
                if (response.data?.success) setCountries(response.data.data);
            } catch (error) {
                console.error("Failed to fetch countries:", error);
            }
        };
        fetchCountries();
    }, []);

    const handleChange = (e) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            await counsellorService.createCounsellor(formData);
            toast.success('Counsellor created successfully');
            navigate('/counsellors');
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to create counsellor');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="p-4 sm:p-6 w-full space-y-6 pb-20">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Counsellors List', link: '/counsellors' },
                    { label: 'Add New Counsellor' }
                ]}
            />

            <div className="flex justify-between items-center mb-6">
                <div className="flex items-center gap-4">
                    <button onClick={() => navigate('/counsellors')} className="p-2 hover:bg-gray-100 rounded-full transition-colors shrink-0">
                        <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6 text-gray-600" />
                    </button>
                    <h1 className="text-xl sm:text-2xl font-bold text-gray-800">Add New Counsellor</h1>
                </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-8">
                {/* Personal Information */}
                <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
                    <div className="px-4 sm:px-6 py-4 border-b border-gray-100 bg-gray-50/50">
                        <h3 className="text-base sm:text-lg font-bold text-gray-900 flex items-center gap-2">
                            <User className="text-violet-600 w-5 h-5 shrink-0" />
                            Personal Information
                        </h3>
                    </div>
                    <div className="p-4 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest ml-1">Full Name *</label>
                            <input type="text" name="fullName" value={formData.fullName} onChange={handleChange} required className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500" placeholder="e.g. John Doe" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest ml-1">Email *</label>
                            <input type="email" name="email" value={formData.email} onChange={handleChange} required className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest ml-1">Phone *</label>
                            <div className="flex gap-2">
                                <select 
                                    name="countryCode" 
                                    value={formData.countryCode} 
                                    onChange={handleChange}
                                    className="w-28 bg-white border border-gray-200 rounded-xl px-3 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 cursor-pointer"
                                >
                                    {countries.length > 0 ? (
                                        countries.map((c, i) => (
                                            <option key={`${c.code}-${i}`} value={`+${c.phone[0]}`}>
                                                +{c.phone[0]} ({c.code})
                                            </option>
                                        ))
                                    ) : (
                                        <option value="+91">+91 (IN)</option>
                                    )}
                                </select>
                                <input 
                                    type="text" 
                                    name="phone" 
                                    value={formData.phone} 
                                    onChange={handleChange} 
                                    required 
                                    className="flex-1 bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500" 
                                />
                            </div>
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest ml-1">Initial Password *</label>
                            <div className="relative">
                                <input
                                    type={showPassword ? "text" : "password"}
                                    name="password"
                                    value={formData.password}
                                    onChange={handleChange}
                                    required
                                    className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 pr-11 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((prev) => !prev)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 transition"
                                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                                >
                                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                                </button>
                            </div>
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest ml-1">Designation</label>
                            <input type="text" name="designation" value={formData.designation} onChange={handleChange} className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest ml-1">Branch *</label>
                            <input type="text" name="companyName" value={formData.companyName} onChange={handleChange} required className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500" />
                        </div>
                    </div>
                </div>

                <div className="flex flex-col-reverse sm:flex-row gap-3">
                    <button type="button" onClick={() => navigate('/counsellors')} className="w-full sm:flex-1 py-3 sm:py-4 bg-white border-2 border-gray-100 text-gray-600 rounded-2xl font-bold hover:bg-gray-50 transition-all">Cancel</button>
                    <button type="submit" disabled={loading} className="w-full sm:flex-2 py-3 sm:py-4 bg-violet-600 text-white rounded-2xl font-bold hover:bg-violet-700 shadow-lg shadow-violet-100 transition-all flex items-center justify-center gap-2 disabled:opacity-60">
                        {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                        Create Counsellor Account
                    </button>
                </div>
            </form>
        </div>
    );
};

export default AdminCreateCounsellor;
