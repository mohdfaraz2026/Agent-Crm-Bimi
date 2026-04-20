import React, { useState, useEffect } from 'react';
import { useToast } from '../../../components/ui/toast';
import { agentStaffService } from '../../../services/agentStaffService';
import { Dialog, DialogContent } from '../../../components/ui/dialog';
import { Mail, User, X, Lock, KeyRound, Phone } from 'lucide-react';

const AddAgentStaffModal = ({ isOpen, onClose, onSuccess, editStaff }) => {
    const toast = useToast();
    const [loading, setLoading] = useState(false);
    const [formData, setFormData] = useState({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        password: '',
    });

    useEffect(() => {
        if (editStaff) {
            setFormData({
                firstName: editStaff.firstName || '',
                lastName: editStaff.lastName || '',
                email: editStaff.email || '',
                phone: editStaff.phone || '',
                password: '', // Password stays empty unless changing
            });
        } else {
            setFormData({
                firstName: '',
                lastName: '',
                email: '',
                phone: '',
                password: '',
            });
        }
    }, [editStaff, isOpen]);

    const handleChange = (e) => {
        setFormData((prev) => ({
            ...prev,
            [e.target.name]: e.target.value,
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);

        try {
            if (editStaff) {
                // Remove password from payload if it's empty
                const updateData = { ...formData };
                if (!updateData.password) delete updateData.password;

                await agentStaffService.updateStaff(editStaff._id, updateData);
                toast.success('Team member updated successfully!');
            } else {
                await agentStaffService.inviteStaff(formData);
                toast.success('Team invitation sent successfully!');
            }

            // Reset form
            setFormData({
                firstName: '',
                lastName: '',
                email: '',
                phone: '',
                password: '',
            });

            // Notify parent to refresh
            if (onSuccess) onSuccess();

            onClose();
        } catch (error) {
            toast.error(error?.response?.data?.message || `Failed to ${editStaff ? 'update' : 'invite'} team member.`);
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-[500px] bg-white p-0 overflow-hidden border-0 shadow-2xl rounded-2xl">
                {/* Clean Header */}
                <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between bg-white">
                    <div>
                        <h2 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
                            {editStaff ? 'Edit Team Member' : 'Invite Team Member'}
                        </h2>
                        <p className="text-sm text-gray-500 mt-1">
                            {editStaff
                                ? "Update details or change password below."
                                : "Send an invitation to join your agency."
                            }
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-50 rounded-full transition-colors self-start -mt-1 -mr-2"
                    >
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6">
                    <div className="space-y-5">
                        <div className="grid grid-cols-2 gap-5">
                            <div className="space-y-1.5">
                                <label className="text-sm font-medium text-gray-700">First Name</label>
                                <input
                                    type="text"
                                    name="firstName"
                                    value={formData.firstName}
                                    onChange={handleChange}
                                    required
                                    placeholder="e.g. John"
                                    className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-lg focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all text-sm outline-none placeholder:text-gray-400"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-sm font-medium text-gray-700">Last Name</label>
                                <input
                                    type="text"
                                    name="lastName"
                                    value={formData.lastName}
                                    onChange={handleChange}
                                    required
                                    placeholder="e.g. Doe"
                                    className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-lg focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all text-sm outline-none placeholder:text-gray-400"
                                />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-sm font-medium text-gray-700">Phone Number <span className="text-gray-400 font-normal text-[11px]">(Optional)</span></label>
                            <div className="relative">
                                <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                                <input
                                    type="tel"
                                    name="phone"
                                    value={formData.phone}
                                    onChange={handleChange}
                                    placeholder="Enter mobile number"
                                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-lg focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all text-sm outline-none placeholder:text-gray-400"
                                />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-sm font-medium text-gray-700">Email Address</label>
                            <div className="relative">
                                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                                <input
                                    type="email"
                                    name="email"
                                    value={formData.email}
                                    onChange={handleChange}
                                    required
                                    disabled={!!editStaff}
                                    placeholder="team.member@example.com"
                                    className={`w-full pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-lg focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all text-sm outline-none placeholder:text-gray-400 ${editStaff ? 'bg-gray-50/50 text-gray-500 cursor-not-allowed' : ''}`}
                                />
                            </div>
                        </div>

                        {editStaff && (
                            <div className="pt-5 mt-5 border-t border-gray-100">
                                <div className="space-y-1.5">
                                    <label className="text-sm font-medium text-gray-700 flex items-center gap-2">
                                        <KeyRound size={14} className="text-gray-400" /> New Password (Optional)
                                    </label>
                                    <input
                                        type="password"
                                        name="password"
                                        value={formData.password}
                                        onChange={handleChange}
                                        placeholder="Leave blank to keep current password"
                                        className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-lg focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all text-sm outline-none placeholder:text-gray-400"
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="mt-8 pt-5 border-t border-gray-100 flex items-center justify-end gap-3">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={loading}
                            className={`px-6 py-2.5 text-sm font-medium text-white rounded-lg transition-all shadow-sm flex items-center gap-2 disabled:opacity-70 ${editStaff ? 'bg-gray-900 hover:bg-black shadow-gray-900/10' : 'bg-blue-600 hover:bg-blue-700 shadow-blue-600/20'}`}
                        >
                            {loading && (
                                <span className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                            )}
                            {loading ? (editStaff ? 'Saving...' : 'Sending...') : (editStaff ? 'Save Changes' : 'Send Invite')}
                        </button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
};

export default AddAgentStaffModal;
