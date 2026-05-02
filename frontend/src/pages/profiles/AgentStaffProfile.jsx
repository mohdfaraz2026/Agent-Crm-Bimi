import React, { useState, useEffect } from "react";
import { useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { User, UserCircle2, Home, Mail, Calendar, Shield, Building, Phone, MapPin, Edit2, Save, X, Users } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import apiClient from '../../services/apiClient';
import agentService from '../../services/agentService';
import { agentStaffService } from '../../services/agentStaffService';
import { updateProfile } from '../../store/slices/authSlice';
import { useToast } from '../../components/ui/toast';

const AgentStaffProfile = () => {
    const navigate = useNavigate();
    const dispatch = useDispatch();
    const toast = useToast();
    const { user } = useSelector((state) => state.auth);
    const [parentAgent, setParentAgent] = useState(null);
    const [loading, setLoading] = useState(true);
    
    // Edit state
    const [isEditing, setIsEditing] = useState(false);
    const [editData, setEditData] = useState({
        firstName: '',
        lastName: '',
        phone: ''
    });

    useEffect(() => {
        if (user) {
            setEditData({
                firstName: user.firstName || user.name?.split(' ')[0] || '',
                lastName: user.lastName || user.name?.split(' ').slice(1).join(' ') || '',
                phone: user.phone || user.contactNumber || ''
            });
        }
    }, [user]);

    useEffect(() => {
        const fetchParentAgent = async () => {
            try {
                setLoading(true);
                const agentId = user?.agent_id || user?.agentId || user?.agent;
                if (agentId) {
                    const response = await agentService.getAgentById(agentId);
                    const data = response?.agent || response?.data?.agent || response?.data || response;
                    setParentAgent(data);
                }
            } catch (err) {
                console.error("Error fetching parent agent details:", err);
            } finally {
                setLoading(false);
            }
        };

        fetchParentAgent();
    }, [user?.agent_id, user?.agentId, user?.agent]);

    const handleSaveProfile = async () => {
        try {
            const updated = await agentStaffService.updateProfile({
                firstName: editData.firstName,
                lastName: editData.lastName,
                phone: editData.phone
            });
            const data = updated?.data || updated;
            dispatch(updateProfile(data));
            setIsEditing(false);
            toast.success("Profile updated successfully!");
        } catch (err) {
            console.error("Profile update failed:", err);
            toast.error(err.response?.data?.message || "Failed to update profile");
        }
    };

    if (loading && !parentAgent) {
        return (
            <div className="flex justify-center items-center min-h-[60vh]">
                <div className="flex flex-col items-center gap-4">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
                    <p className="text-gray-500 font-medium">Loading profile data...</p>
                </div>
            </div>
        );
    }

    const rm = user?.relationalManager || parentAgent?.relationalManager;

    return (
        <div className="max-w-5xl mx-auto space-y-6">
            {/* Header Section */}
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Profile' }
                ]}
            />

            {/* Relationship Manager Section */}
            {rm && (
                <div className="mb-8 border border-gray-100 bg-white shadow-sm overflow-hidden rounded-2xl">
                    <div className="flex flex-col md:flex-row items-stretch md:items-center">
                        {/* Left Decorator */}
                        <div className="hidden md:block w-1.5 bg-blue-600 self-stretch" />
                        
                        <div className="flex-1 p-5 md:p-6">
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-5">
                                <div className="flex items-center gap-4 md:gap-5">
                                    {/* Avatar with Initials */}
                                    <div className="h-12 w-12 md:h-14 md:w-14 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center text-white font-bold text-lg md:text-xl shadow-lg shadow-blue-200 shrink-0 border-2 border-white">
                                        {(rm.fullName || rm.firstName || 'RM').split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                                    </div>
                                    
                                    <div className="space-y-1">
                                        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full text-[10px] font-black uppercase tracking-widest border border-blue-100">
                                            <Users size={10} />
                                            Relationship Manager
                                        </div>
                                        <h3 className="text-lg md:text-xl font-extrabold text-gray-900 tracking-tight">
                                            {rm.fullName || `${rm.firstName} ${rm.lastName || ''}`}
                                        </h3>
                                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs md:text-sm text-gray-500 font-semibold tracking-tight">
                                            <span>{rm.designation}</span>
                                            <span className="hidden sm:block w-1 h-1 bg-gray-300 rounded-full" />
                                            <span className="text-blue-600 font-bold">{rm.companyName}</span>
                                        </div>
                                    </div>
                                </div>
                                
                                <div className="flex flex-col sm:flex-row items-stretch lg:items-center gap-3 w-full lg:w-auto">
                                    <a 
                                        href={`mailto:${rm.email}`}
                                        className="flex items-center justify-center gap-2 px-5 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 hover:border-gray-300 transition-all text-sm font-bold shadow-sm group/mail w-full lg:w-auto"
                                    >
                                        <Mail size={16} className="text-gray-400 group-hover/mail:text-blue-600 transition-colors" />
                                        <span>Email</span>
                                    </a>
                                    <a 
                                        href={`tel:${rm.countryCode || ''}${rm.phone}`}
                                        className="flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-all text-sm font-black shadow-lg shadow-blue-200 group/phone w-full lg:w-auto"
                                    >
                                        <Phone size={16} className="text-blue-100 group-hover/phone:scale-110 transition-transform" />
                                        <span>Call {rm.countryCode || ''} {rm.phone}</span>
                                    </a>
                                </div>
                            </div>

                            <div className="pt-4 border-t border-gray-50">
                                <p className="text-[15px] text-gray-500 font-medium leading-relaxed">
                                    Your Relationship Manager is here to assist you. Feel free to connect directly for any queries, support, or guidance.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <div className="flex flex-col lg:flex-row gap-6">
                {/* Profile Sidebar */}
                <div className="lg:w-1/3">
                    <div className="bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden sticky top-24">
                        <div className="h-24 bg-gradient-to-br from-blue-600 to-indigo-700"></div>
                        <div className="px-6 pb-8">
                            <div className="relative flex justify-center -mt-12 mb-4">
                                <div className="p-1 bg-white rounded-full shadow-lg">
                                    <div className="bg-blue-50 rounded-full p-2">
                                        <UserCircle2 className="w-20 h-20 text-blue-600" />
                                    </div>
                                </div>
                            </div>
                            <div className="text-center">
                                <h2 className="text-xl font-bold text-gray-900">
                                    {user?.name || user?.firstName ? `${user?.firstName || ''} ${user?.lastName || ''}`.trim() : 'Agent Staff'}
                                </h2>
                                <p className="text-gray-500 text-sm overflow-hidden text-ellipsis whitespace-nowrap">{user?.email}</p>
                            </div>

                            <div className="mt-8 space-y-4">
                                <div className="flex justify-between items-center text-sm border-b border-gray-50 pb-3">
                                    <span className="text-gray-500 flex items-center gap-2">
                                        <Mail className="w-3.5 h-3.5" /> Email
                                    </span>
                                    <span className="text-gray-900 font-medium text-xs truncate max-w-[150px]">{user?.email || 'N/A'}</span>
                                </div>
                                <div className="flex justify-between items-center text-sm border-b border-gray-50 pb-3">
                                    <span className="text-gray-500 flex items-center gap-2">
                                        <Phone className="w-3.5 h-3.5" /> Phone
                                    </span>
                                    <span className="text-gray-900 font-medium text-xs font-mono">{user?.phone || user?.contactNumber || 'N/A'}</span>
                                </div>
                                <div className="flex justify-between items-center text-sm">
                                    <span className="text-gray-500 flex items-center gap-2">
                                        <Calendar className="w-3.5 h-3.5" /> Status
                                    </span>
                                    <span className="text-green-600 font-bold flex items-center gap-1">
                                        <div className="w-2 h-2 rounded-full bg-green-500"></div>
                                        Active
                                    </span>
                                </div>
                            </div>

                            <div className="mt-8">
                                <button
                                    onClick={() => navigate('/dashboard')}
                                    className="w-full flex items-center justify-center gap-2 px-4 py-3 border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors text-sm font-semibold"
                                >
                                    <Home className="w-4 h-4" /> Back to Dashboard
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Main Content */}
                <div className="lg:w-2/3 space-y-6">
                    {/* Account Information */}
                    <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
                        <div className="bg-gray-50 px-8 py-4 border-b border-gray-100 flex items-center justify-between">
                            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                                <User className="text-blue-600 w-5 h-5" /> Account Information
                            </h3>
                            <div>
                                {isEditing ? (
                                    <div className="flex items-center gap-2">
                                        <button
                                            onClick={handleSaveProfile}
                                            className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-xs font-bold transition duration-200"
                                        >
                                            <Save className="w-3.5 h-3.5" /> Save
                                        </button>
                                        <button
                                            onClick={() => setIsEditing(false)}
                                            className="flex items-center gap-1 px-3 py-1.5 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 text-xs font-bold transition duration-200"
                                        >
                                            <X className="w-3.5 h-3.5" /> Cancel
                                        </button>
                                    </div>
                                ) : (
                                    <button
                                        onClick={() => setIsEditing(true)}
                                        className="flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 text-xs font-bold transition duration-200"
                                    >
                                        <Edit2 className="w-3.5 h-3.5" /> Edit Profile
                                    </button>
                                )}
                            </div>
                        </div>
                        <div className="p-8">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div>
                                    <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">First Name</label>
                                    {isEditing ? (
                                        <input
                                            type="text"
                                            value={editData.firstName}
                                            onChange={(e) => setEditData({ ...editData, firstName: e.target.value })}
                                            className="w-full bg-white border border-gray-300 rounded-xl px-4 py-3 text-gray-900 font-medium focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none"
                                        />
                                    ) : (
                                        <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 font-medium">
                                            {user?.firstName || user?.name?.split(' ')[0] || 'N/A'}
                                        </div>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">Last Name</label>
                                    {isEditing ? (
                                        <input
                                            type="text"
                                            value={editData.lastName}
                                            onChange={(e) => setEditData({ ...editData, lastName: e.target.value })}
                                            className="w-full bg-white border border-gray-300 rounded-xl px-4 py-3 text-gray-900 font-medium focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none"
                                        />
                                    ) : (
                                        <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 font-medium">
                                            {user?.lastName || user?.name?.split(' ').slice(1).join(' ') || 'N/A'}
                                        </div>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">Email Address</label>
                                    <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 font-medium opacity-70">
                                        {user?.email || 'N/A'}
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">Phone Number</label>
                                    {isEditing ? (
                                        <input
                                            type="text"
                                            value={editData.phone}
                                            onChange={(e) => setEditData({ ...editData, phone: e.target.value })}
                                            className="w-full bg-white border border-gray-300 rounded-xl px-4 py-3 text-gray-900 font-medium focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none"
                                        />
                                    ) : (
                                        <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 font-medium font-mono">
                                            {user?.phone || user?.contactNumber || 'N/A'}
                                        </div>
                                    )}
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">System ID</label>
                                    <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 font-mono text-sm opacity-70">
                                        {user?.uniqueId || user?._id || user?.id || 'N/A'}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Parent Agent Details */}
                    {parentAgent && (
                        <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
                            <div className="bg-gray-50 px-8 py-4 border-b border-gray-100">
                                <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                                    <Building className="text-blue-600 w-5 h-5" /> Parent Agent Details
                                </h3>
                            </div>
                            <div className="p-8">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div>
                                        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">Agent ID</label>
                                        <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 font-mono text-sm">
                                            {parentAgent?.uniqueId || parentAgent?.agentCode || 'N/A'}
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">Agent Name</label>
                                        <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 font-medium">
                                            {parentAgent?.firstName ? `${parentAgent.firstName} ${parentAgent.lastName || ''}`.trim() : 'N/A'}
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">Company Name</label>
                                        <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 font-medium">
                                            {parentAgent?.companyName || 'N/A'}
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">Email Address</label>
                                        <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 font-medium">
                                            {parentAgent?.email || 'N/A'}
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">Phone Number</label>
                                        <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 font-medium">
                                            {parentAgent?.phone ? `${parentAgent.countryCode || '+91'} ${parentAgent.phone}` : 'N/A'}
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">Location</label>
                                        <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 font-medium flex items-center gap-1">
                                            <MapPin className="w-4 h-4 text-gray-400" />
                                            {[parentAgent?.city, parentAgent?.state, parentAgent?.country].filter(Boolean).join(', ') || 'N/A'}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default AgentStaffProfile;
