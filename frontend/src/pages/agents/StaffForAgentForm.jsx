import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { ArrowLeft, Save, Loader2, User, Building, Mail, Lock, ShieldCheck, UserPlus, Eye, EyeOff, Phone } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import SearchableSelect from '../../components/ui/SearchableSelect';
import { useToast } from '../../components/ui/toast';
import agentService from '../../services/agentService';
import { agentStaffService } from '../../services/agentStaffService';
import { ROLES } from '../../utils/constants';

const StaffForAgentForm = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const toast = useToast();
    const { user } = useSelector((state) => state.auth);

    const selectedAgentFromState = location.state?.selectedAgent;

    // State
    const [agentsList, setAgentsList] = useState([]);
    const [loadingAgents, setLoadingAgents] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formData, setFormData] = useState({
        agent_id: selectedAgentFromState?.id || '',
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        password: ''
    });
    const [errors, setErrors] = useState({});
    const [showPassword, setShowPassword] = useState(false);
    const [sendNotification, setSendNotification] = useState(true);

    // Fetch Agents list for dropdown
    useEffect(() => {
        const fetchAgents = async () => {
            setLoadingAgents(true);
            try {
                const params = { limit: 5000, status: 'approved' };
                if (user?.role === ROLES.COUNSELLOR) {
                    params.ignoreAssignment = true;
                }
                const resp = await agentService.getAgents(params);
                const formatted = (resp.data || []).map(a => ({
                    label: `${a.firstName} ${a.lastName} (${a.companyName || 'N/A'}) - ${a.uniqueId}`,
                    value: a._id || a.id
                }));
                setAgentsList(formatted);
            } catch (err) {
                console.error('Failed to fetch agents', err);
                toast.error('Failed to load agents list');
            } finally {
                setLoadingAgents(false);
            }
        };

        if (user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN || user?.role === ROLES.COUNSELLOR) {
            fetchAgents();
        }
    }, [user?.role, toast]);

    const validate = () => {
        const newErrors = {};
        if (!formData.agent_id) newErrors.agent_id = 'Please select an agent';
        if (!formData.firstName.trim()) newErrors.firstName = 'First name is required';
        if (!formData.email.trim()) {
            newErrors.email = 'Email is required';
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
            newErrors.email = 'Invalid email format';
        }
        if (!formData.password) {
            newErrors.password = 'Password is required';
        } else if (formData.password.length < 8) {
            newErrors.password = 'Password must be at least 8 characters';
        }
        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        
        if (!validate()) {
            toast.error('Please fix the errors in the form');
            return;
        }

        setIsSubmitting(true);
        try {
            const response = await agentStaffService.createStaffForAgent({
                ...formData,
                sendEmail: sendNotification
            });
            if (response.success) {
                toast.success('Staff member registered successfully!');
                navigate('/agents');
            } else {
                toast.error(response.message || 'Failed to register staff');
            }
        } catch (error) {
            console.error('Submit error:', error);
            toast.error(error.response?.data?.message || 'Server error occurred');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
        if (errors[name]) {
            setErrors(prev => ({ ...prev, [name]: null }));
        }
    };

    return (
        <div className="min-h-screen bg-gray-50/50 pb-12">
            <PageHeader 
                title="Staff for Agent" 
                subtitle="Register a new team member directly for a selected recruitment partner."
                icon={UserPlus}
            />

            <div className="max-w-4xl mx-auto px-4 mt-8">
                {/* Back Button */}
                <button 
                    onClick={() => navigate(-1)}
                    className="flex items-center gap-2 text-gray-500 hover:text-blue-600 transition-colors mb-6 group"
                >
                    <ArrowLeft size={18} className="group-hover:-translate-x-1 transition-transform" />
                    <span className="text-sm font-medium">Back to List</span>
                </button>

                <form onSubmit={handleSubmit} className="space-y-6">
                    {/* Agent Selection Card */}
                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100">
                        <div className="p-6 border-b border-gray-50 bg-gray-50/30">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                                    <Building size={20} />
                                </div>
                                <div>
                                    <h2 className="text-lg font-bold text-gray-900">Select Recruitment Partner</h2>
                                    <p className="text-sm text-gray-500 text-sm">Choose the agent this staff member belongs to.</p>
                                </div>
                            </div>
                        </div>
                        <div className="p-6">
                            <SearchableSelect
                                options={agentsList}
                                value={formData.agent_id}
                                onChange={(val) => {
                                    setFormData(prev => ({ ...prev, agent_id: val }));
                                    setErrors(prev => ({ ...prev, agent_id: null }));
                                }}
                                placeholder="Search agent by name or ID..."
                                label="Search Agent"
                                loading={loadingAgents}
                                error={errors.agent_id}
                            />
                        </div>
                    </div>

                    {/* Staff Details Card */}
                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                        <div className="p-6 border-b border-gray-50 bg-gray-50/30">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                                    <User size={20} />
                                </div>
                                <div>
                                    <h2 className="text-lg font-bold text-gray-900">Staff Personal Details</h2>
                                    <p className="text-sm text-gray-500">Provide the personal information and login credentials.</p>
                                </div>
                            </div>
                        </div>
                        <div className="p-6">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* First Name */}
                                <div className="space-y-2">
                                    <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                                        First Name <span className="text-red-500">*</span>
                                    </label>
                                    <div className="relative group">
                                        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-500 transition-colors">
                                            <User size={18} />
                                        </div>
                                        <input
                                            type="text"
                                            name="firstName"
                                            value={formData.firstName}
                                            onChange={handleChange}
                                            placeholder="Enter first name"
                                            className={`w-full pl-10 pr-4 py-2.5 bg-gray-50 border ${errors.firstName ? 'border-red-300 focus:ring-red-200' : 'border-gray-200 focus:ring-blue-200'} rounded-xl focus:outline-none focus:ring-4 transition-all text-sm`}
                                        />
                                    </div>
                                    {errors.firstName && <p className="text-xs text-red-500 font-medium">{errors.firstName}</p>}
                                </div>

                                {/* Last Name */}
                                <div className="space-y-2">
                                    <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                                        Last Name
                                    </label>
                                    <div className="relative group">
                                        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-500 transition-colors">
                                            <User size={18} />
                                        </div>
                                        <input
                                            type="text"
                                            name="lastName"
                                            value={formData.lastName}
                                            onChange={handleChange}
                                            placeholder="Enter last name"
                                            className={`w-full pl-10 pr-4 py-2.5 bg-gray-50 border ${errors.lastName ? 'border-red-300 focus:ring-red-200' : 'border-gray-200 focus:ring-blue-200'} rounded-xl focus:outline-none focus:ring-4 transition-all text-sm`}
                                        />
                                    </div>
                                    {errors.lastName && <p className="text-xs text-red-500 font-medium">{errors.lastName}</p>}
                                </div>
 
                                 {/* Phone Number */}
                                 <div className="space-y-2">
                                     <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                                         Phone Number <span className="text-gray-400 font-normal">(Optional)</span>
                                     </label>
                                     <div className="relative group">
                                         <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-500 transition-colors">
                                             <Phone size={18} />
                                         </div>
                                         <input
                                             type="tel"
                                             name="phone"
                                             value={formData.phone}
                                             onChange={handleChange}
                                             placeholder="Enter mobile number"
                                             className={`w-full pl-10 pr-4 py-2.5 bg-gray-50 border ${errors.phone ? 'border-red-300 focus:ring-red-200' : 'border-gray-200 focus:ring-blue-200'} rounded-xl focus:outline-none focus:ring-4 transition-all text-sm`}
                                         />
                                     </div>
                                     {errors.phone && <p className="text-xs text-red-500 font-medium">{errors.phone}</p>}
                                 </div>

                                {/* Email */}
                                <div className="space-y-2">
                                    <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                                        Email Address <span className="text-red-500">*</span>
                                    </label>
                                    <div className="relative group">
                                        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-500 transition-colors">
                                            <Mail size={18} />
                                        </div>
                                        <input
                                            type="email"
                                            name="email"
                                            value={formData.email}
                                            onChange={handleChange}
                                            placeholder="staff@example.com"
                                            className={`w-full pl-10 pr-4 py-2.5 bg-gray-50 border ${errors.email ? 'border-red-300 focus:ring-red-200' : 'border-gray-200 focus:ring-blue-200'} rounded-xl focus:outline-none focus:ring-4 transition-all text-sm`}
                                        />
                                    </div>
                                    {errors.email && <p className="text-xs text-red-500 font-medium">{errors.email}</p>}
                                </div>

                                {/* Password */}
                                <div className="space-y-2">
                                    <label className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                                        Login Password <span className="text-red-500">*</span>
                                    </label>
                                    <div className="relative group">
                                        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-500 transition-colors">
                                            <Lock size={18} />
                                        </div>
                                        <input
                                            type={showPassword ? "text" : "password"}
                                            name="password"
                                            value={formData.password}
                                            onChange={handleChange}
                                            placeholder="Min 8 characters"
                                            className={`w-full pl-10 pr-12 py-2.5 bg-gray-50 border ${errors.password ? 'border-red-300 focus:ring-red-200' : 'border-gray-200 focus:ring-blue-200'} rounded-xl focus:outline-none focus:ring-4 transition-all text-sm`}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword(!showPassword)}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 focus:outline-none p-1 rounded-lg hover:bg-gray-100 transition-all"
                                        >
                                            {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                        </button>
                                    </div>
                                    {errors.password && <p className="text-xs text-red-500 font-medium">{errors.password}</p>}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Notification Switch */}
                    <div className="bg-indigo-50 border border-indigo-100 rounded-2xl p-6 flex flex-col md:flex-row items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-white rounded-xl shadow-sm flex items-center justify-center text-indigo-600">
                                <Mail size={24} />
                            </div>
                            <div>
                                <h4 className="text-base font-bold text-gray-900 leading-tight">Registration Notifications</h4>
                                <p className="text-xs text-gray-500 mt-1">Send welcome email to staff and registration alert to agent</p>
                            </div>
                        </div>
                        
                        <label className="relative inline-flex items-center cursor-pointer group">
                            <input 
                                type="checkbox" 
                                className="sr-only peer"
                                checked={sendNotification}
                                onChange={(e) => setSendNotification(e.target.checked)}
                            />
                            <div className="w-14 h-7 bg-gray-300 peer-focus:outline-none ring-0 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-indigo-600 shadow-inner group-hover:after:scale-110 transition-all"></div>
                            <span className="ml-3 text-sm font-bold text-indigo-900 min-w-[60px] uppercase tracking-wider">
                                {sendNotification ? 'Enabled' : 'Disabled'}
                            </span>
                        </label>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center justify-end gap-4 pt-4">
                        <button
                            type="button"
                            onClick={() => navigate('/agents')}
                            className="px-6 py-2.5 text-sm font-bold text-gray-600 hover:text-gray-800 transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="bg-blue-600 hover:bg-blue-700 text-white px-10 py-3 rounded-xl font-bold transition-all shadow-lg shadow-blue-200 flex items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                        >
                            {isSubmitting ? (
                                <Loader2 className="animate-spin" size={20} />
                            ) : (
                                <Save size={20} />
                            )}
                            Register Staff Member
                        </button>
                    </div>
                </form>

                {/* Info Note */}
                <div className="mt-8 p-4 bg-emerald-50 border border-emerald-100 rounded-xl flex items-start gap-3">
                    <div className="p-1.5 bg-emerald-100 text-emerald-600 rounded-lg shrink-0 mt-0.5">
                        <ShieldCheck size={18} />
                    </div>
                    <div>
                        <h4 className="text-sm font-bold text-emerald-900">Direct Registration Benefits</h4>
                        <p className="text-[13px] text-emerald-700 leading-relaxed mt-0.5">
                            This staff member will be activated immediately. They can log in with the email and password you set. A welcome email will be sent to their address automatically.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default StaffForAgentForm;
