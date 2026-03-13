import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Building, Mail, Phone, Globe, MapPin, Loader2, Save, X, ChevronLeft } from 'lucide-react';
import counsellorService from '../../services/counsellorService';
import { useToast } from '../../components/ui/toast';
import PageHeader from '../../components/layout/PageHeader';

const AdminCreateCounsellor = () => {
    const navigate = useNavigate();
    const toast = useToast();
    const [loading, setLoading] = useState(false);
    const [formData, setFormData] = useState({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        password: '',
        designation: '',
        companyName: '',
        companyType: '',
        address: '',
        city: '',
        state: '',
        country: 'India',
        establishedYear: '',
        website: '',
        approvalStatus: 'approved' // Admins create approved counsellors by default
    });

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
        <div className="p-6 max-w-5xl mx-auto space-y-6 pb-20">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Counsellors List', link: '/counsellors' },
                    { label: 'Add New Counsellor' }
                ]}
            />

            <div className="flex justify-between items-center mb-6">
                <div className="flex items-center gap-4">
                    <button onClick={() => navigate('/counsellors')} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                        <ChevronLeft className="w-6 h-6 text-gray-600" />
                    </button>
                    <h1 className="text-2xl font-bold text-gray-800">Add New Counsellor</h1>
                </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-8">
                {/* Personal Information */}
                <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
                    <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50">
                        <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                            <User className="text-violet-600 w-5 h-5" />
                            Personal Information
                        </h3>
                    </div>
                    <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest ml-1">First Name *</label>
                            <input type="text" name="firstName" value={formData.firstName} onChange={handleChange} required className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest ml-1">Last Name *</label>
                            <input type="text" name="lastName" value={formData.lastName} onChange={handleChange} required className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500" />
                        </div>
                        <div className="space-y-1 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500">
                            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest ml-1">Email *</label>
                            <input type="email" name="email" value={formData.email} onChange={handleChange} required className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest ml-1">Phone *</label>
                            <input type="text" name="phone" value={formData.phone} onChange={handleChange} required className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest ml-1">Initial Password *</label>
                            <input type="password" name="password" value={formData.password} onChange={handleChange} required className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest ml-1">Job Designation</label>
                            <input type="text" name="designation" value={formData.designation} onChange={handleChange} className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500" />
                        </div>
                    </div>
                </div>

                {/* Professional Information */}
                <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden">
                    <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/50">
                        <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                            <Building className="text-violet-600 w-5 h-5" />
                            Professional Information
                        </h3>
                    </div>
                    <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="md:col-span-2 space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest ml-1">Company/Organization Name *</label>
                            <input type="text" name="companyName" value={formData.companyName} onChange={handleChange} required className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest ml-1">Business Type</label>
                            <select name="companyType" value={formData.companyType} onChange={handleChange} className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500">
                                <option value="">Select Type</option>
                                {['Private Limited', 'Public Limited', 'Partnership', 'Proprietorship', 'LLP', 'NGO / Trust'].map(opt => <option key={opt} value={opt}>{opt}</option>)}
                            </select>
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest ml-1">Website</label>
                            <input type="url" name="website" value={formData.website} onChange={handleChange} className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500" />
                        </div>
                        <div className="md:col-span-2 space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest ml-1">Full Address</label>
                            <textarea name="address" value={formData.address} onChange={handleChange} rows={3} className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500 resize-none" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest ml-1">City</label>
                            <input type="text" name="city" value={formData.city} onChange={handleChange} className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-gray-500 uppercase tracking-widest ml-1">Country</label>
                            <select name="country" value={formData.country} onChange={handleChange} className="w-full bg-white border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500">
                                {['India', 'USA', 'UK', 'Canada', 'Australia'].map(opt => <option key={opt} value={opt}>{opt}</option>)}
                            </select>
                        </div>
                    </div>
                </div>

                <div className="flex gap-4">
                    <button type="button" onClick={() => navigate('/counsellors')} className="flex-1 py-4 bg-white border-2 border-gray-100 text-gray-600 rounded-2xl font-bold hover:bg-gray-50 transition-all">Cancel</button>
                    <button type="submit" disabled={loading} className="flex-[2] py-4 bg-violet-600 text-white rounded-2xl font-bold hover:bg-violet-700 shadow-lg shadow-violet-100 transition-all flex items-center justify-center gap-2 text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500">
                        {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                        Create Counsellor Account
                    </button>
                </div>
            </form>
        </div>
    );
};

export default AdminCreateCounsellor;
