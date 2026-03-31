import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from 'react-router-dom';
import { User, UserCircle2, Home, ChevronLeft, Mail, Calendar, Shield, Building2, Edit2, Save, X, Loader2 } from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import userService from '../../services/userService';
import { useToast } from '../../components/ui/toast';

const DataField = ({ label, value, name, isEditing, onChange, type = "text", options = [] }) => {
    const content = isEditing ? (
        type === 'select' ? (
            <select
                name={name}
                value={value || ''}
                onChange={(e) => onChange(name, e.target.value)}
                className="w-full bg-white border border-blue-400 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-blue-500/20"
            >
                <option value="">Select {label}</option>
                {options.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
            </select>
        ) : (
            <input
                type={type}
                name={name}
                value={value || ''}
                onChange={(e) => onChange(name, e.target.value)}
                className="w-full bg-white border border-blue-400 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-blue-500/20"
                placeholder={type === 'password' ? 'Leave blank to keep unchanged' : ''}
            />
        )
    ) : (
        <div className={`bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-900 font-medium w-full flex items-center ${type === 'password' ? 'text-gray-400 italic' : ''}`}>
            {type === 'password' ? 'Hold to view / Hidden' : (value || <span className="text-gray-400 italic">N/A</span>)}
        </div>
    );

    return (
        <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">
                {label}
            </label>
            {content}
            {isEditing && type === 'password' && (
                <p className="text-[10px] text-gray-500 mt-1 ml-1">Leave blank unless changing</p>
            )}
        </div>
    );
};

const AdminDetailView = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const { success, error: showError } = useToast();
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    // Inline edit state
    const [isEditing, setIsEditing] = useState(false);
    const [editData, setEditData] = useState(null);
    const [saveLoading, setSaveLoading] = useState(false);

    const fetchAdminDetails = async () => {
        try {
            setLoading(true);
            const data = await userService.getUserById(id);
            setUser(data.user || data);
            setEditData(data.user || data);
        } catch (err) {
            console.error("Failed to load admin profile:", err);
            setError(err.response?.data?.message || 'Failed to load profile');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (id) {
            fetchAdminDetails();
        }
    }, [id]);

    const handleEditToggle = () => {
        if (!isEditing) {
            // Enter edit mode, reset temp data to original
            setEditData({ ...user, password: '' });
        }
        setIsEditing(!isEditing);
    };

    const handleEditChange = (name, value) => {
        setEditData(prev => ({
            ...prev,
            [name]: value
        }));
    };

    const handleSave = async () => {
        try {
            setSaveLoading(true);
            const updatePayload = {
                name: editData.name,
                email: editData.email,
                phone: editData.phone,
                status: editData.status
            };
            if (editData.password && editData.password.trim() !== '') {
                if (editData.password.length < 6) {
                    showError("Password must be at least 6 characters.");
                    setSaveLoading(false);
                    return;
                }
                updatePayload.password = editData.password;
            }

            const res = await userService.updateUser(user._id, updatePayload);
            setUser(prev => ({ ...prev, ...updatePayload }));
            success("Admin profile updated successfully!");
            setIsEditing(false);
        } catch (err) {
            showError(err.response?.data?.message || "Failed to update admin profile");
        } finally {
            setSaveLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="flex justify-center items-center min-h-[400px]">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
            </div>
        );
    }

    if (error || !user) {
        return (
            <div className="p-6 max-w-5xl mx-auto">
                <div className="bg-red-50 border border-red-200 rounded-xl p-6 text-center">
                    <h3 className="text-red-800 font-bold mb-2">Error Loading Profile</h3>
                    <p className="text-red-600 text-sm mb-4">{error || "Admin not found."}</p>
                    <button onClick={() => navigate(-1)} className="px-4 py-2 bg-red-100 text-red-700 font-bold rounded-lg hover:bg-red-200">
                        Go Back
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-5xl mx-auto space-y-6 p-4 md:p-6">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Admins', link: '/admins' },
                    { label: user?.name || 'Admin Details' }
                ]}
            />

            <div className="flex flex-col lg:flex-row gap-6">
                {/* Profile Sidebar */}
                <div className="lg:w-1/3">
                    <div className="bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden sticky top-24">
                        <div className="h-24 bg-gradient-to-r from-purple-700 to-purple-900"></div>
                        <div className="px-6 pb-8">
                            <div className="relative flex justify-center -mt-12 mb-4">
                                <div className="p-1 bg-white rounded-full shadow-lg">
                                    <div className="bg-purple-50 rounded-full p-2">
                                        <UserCircle2 className="w-20 h-20 text-purple-600" />
                                    </div>
                                </div>
                            </div>
                            <div className="text-center">
                                <h2 className="text-xl font-bold text-gray-900">
                                    {user?.name || 'Admin User'}
                                </h2>
                                <p className="text-gray-500 text-sm overflow-hidden text-ellipsis whitespace-nowrap">{user?.email}</p>
                                <div className="mt-4 inline-flex items-center px-3 py-1 bg-purple-50 text-purple-700 text-xs font-medium rounded-full">
                                    {user?.role === 'SUPER_ADMIN' ? (
                                        <>
                                            <Shield className="w-3 h-3 mr-1" />
                                            Super Administrator
                                        </>
                                    ) : (
                                        <>
                                            <Building2 className="w-3 h-3 mr-1" />
                                            Administrator
                                        </>
                                    )}
                                </div>
                                {user?.uniqueId && (
                                    <div className="mt-2 text-xs font-mono font-bold text-gray-400">
                                        ID: {user.uniqueId}
                                    </div>
                                )}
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
                                        <User className="w-3.5 h-3.5" /> Role
                                    </span>
                                    <span className="text-gray-900 font-medium">{user?.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin'}</span>
                                </div>
                                <div className="flex justify-between items-center text-sm">
                                    <span className="text-gray-500 flex items-center gap-2">
                                        <Calendar className="w-3.5 h-3.5" /> Status
                                    </span>
                                    <span className={`font-bold flex items-center gap-1 ${user?.status === 'active' ? 'text-green-600' : 'text-red-500'}`}>
                                        <div className={`w-2 h-2 rounded-full ${user?.status === 'active' ? 'bg-green-500' : 'bg-red-500'}`}></div>
                                        {user?.status === 'active' ? 'Active' : 'Inactive'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Main Content */}
                <div className="lg:w-2/3 space-y-6">
                    {/* Account Information */}
                    <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
                        <div className="bg-gray-50 px-4 sm:px-8 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
                            <h3 className="text-base sm:text-lg font-bold text-gray-900 flex items-center gap-2">
                                <User className="text-purple-600 w-5 h-5" /> Account Information
                            </h3>
                            {!isEditing ? (
                                <button
                                    onClick={handleEditToggle}
                                    className="w-full sm:w-auto justify-center sm:justify-start flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-bold hover:bg-gray-50 hover:text-blue-600 transition-all shadow-sm"
                                >
                                    <Edit2 className="w-4 h-4" /> Edit Profile
                                </button>
                            ) : (
                                <div className="w-full sm:w-auto flex flex-col sm:flex-row gap-2">
                                    <button
                                        onClick={handleEditToggle}
                                        disabled={saveLoading}
                                        className="w-full sm:w-auto justify-center sm:justify-start flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-bold hover:bg-gray-50 transition-all shadow-sm disabled:opacity-50"
                                    >
                                        <X className="w-4 h-4" /> Cancel
                                    </button>
                                    <button
                                        onClick={handleSave}
                                        disabled={saveLoading}
                                        className="w-full sm:w-auto justify-center sm:justify-start flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700 transition-all shadow-md disabled:opacity-50"
                                    >
                                        {saveLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                        Save Changes
                                    </button>
                                </div>
                            )}
                        </div>
                        <div className="p-4 sm:p-8">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <DataField
                                    label="Full Name"
                                    name="name"
                                    value={isEditing ? editData?.name : user?.name}
                                    isEditing={isEditing}
                                    onChange={handleEditChange}
                                />
                                <DataField
                                    label="Email Address"
                                    name="email"
                                    value={isEditing ? editData?.email : user?.email}
                                    isEditing={isEditing}
                                    onChange={handleEditChange}
                                    type="email"
                                />
                                <DataField
                                    label="Phone Number"
                                    name="phone"
                                    value={isEditing ? editData?.phone : user?.phone}
                                    isEditing={isEditing}
                                    onChange={handleEditChange}
                                />
                                {isEditing && (
                                    <DataField
                                        label="Reset Password"
                                        name="password"
                                        value={editData?.password}
                                        isEditing={isEditing}
                                        onChange={handleEditChange}
                                        type="password"
                                    />
                                )}
                                <DataField
                                    label="Account Status"
                                    name="status"
                                    value={isEditing ? editData?.status : (user?.status === 'active' ? 'Active' : 'Inactive')}
                                    isEditing={isEditing}
                                    onChange={handleEditChange}
                                    type={isEditing ? "select" : "text"}
                                    options={[
                                        { value: 'active', label: 'Active' },
                                        { value: 'inactive', label: 'Inactive' }
                                    ]}
                                />
                                {!isEditing && (
                                    <>
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">Role</label>
                                            <div className="bg-purple-50 border border-purple-200 rounded-xl px-4 py-3 text-purple-900 font-bold">
                                                {user?.role === 'SUPER_ADMIN' ? 'Super Administrator' : 'Administrator'}
                                            </div>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">System ID</label>
                                            <div className="bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-gray-900 font-mono text-sm">
                                                {user?.uniqueId || user?._id || 'N/A'}
                                            </div>
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Permissions & Access Info */}
                    <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
                        <div className="bg-gray-50 px-8 py-4 border-b border-gray-100">
                            <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                                <Shield className="text-purple-600 w-5 h-5" /> Permissions Overview
                            </h3>
                        </div>
                        <div className="p-8">
                            <div className="space-y-4">
                                {user?.role === 'SUPER_ADMIN' ? (
                                    <>
                                        <div className="flex items-center justify-between p-4 bg-purple-50 border border-purple-100 rounded-xl">
                                            <span className="text-sm font-semibold text-gray-700">Full System Access</span>
                                            <span className="text-xs bg-purple-600 text-white px-3 py-1 rounded-full font-bold shadow-sm">GRANTED</span>
                                        </div>
                                        <div className="flex items-center justify-between p-4 bg-purple-50 border border-purple-100 rounded-xl">
                                            <span className="text-sm font-semibold text-gray-700">User Management</span>
                                            <span className="text-xs bg-purple-600 text-white px-3 py-1 rounded-full font-bold shadow-sm">GRANTED</span>
                                        </div>
                                    </>
                                ) : (
                                    <>
                                        <div className="flex items-center justify-between p-4 bg-blue-50 border border-blue-100 rounded-xl">
                                            <span className="text-sm font-semibold text-gray-700">Student & Agent Management</span>
                                            <span className="text-xs bg-blue-600 text-white px-3 py-1 rounded-full font-bold shadow-sm">GRANTED</span>
                                        </div>
                                        <div className="flex items-center justify-between p-4 bg-gray-50 border border-gray-200 rounded-xl">
                                            <span className="text-sm font-semibold text-gray-400">System Core Settings</span>
                                            <span className="text-xs bg-gray-400 text-white px-3 py-1 rounded-full font-bold shadow-sm">RESTRICTED</span>
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default AdminDetailView;
