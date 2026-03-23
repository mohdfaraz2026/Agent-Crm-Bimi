import React, { useState, useEffect } from 'react';
import { useToast } from '../../components/ui/toast';
import { agentStaffService } from '../../services/agentStaffService';
import authService from '../../services/authService';
import PageHeader from '../../components/layout/PageHeader';
import AddAgentStaffModal from './components/AddAgentStaffModal';
import { useDispatch, useSelector } from 'react-redux';
import { updateProfile } from '../../store/slices/authSlice';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '../../components/ui/alert-dialog';
import { Users, Plus, Mail, CheckCircle2, XCircle, Trash2, ShieldCheck, Loader2, Lock, Unlock, Edit, Copy } from 'lucide-react';
import { format } from 'date-fns';

const AgentStaffList = () => {
    const toast = useToast();
    const dispatch = useDispatch();
    const user = useSelector((state) => state.auth.user);
    const [staffList, setStaffList] = useState([]);
    const [loading, setLoading] = useState(true);
    const [copyingTeamLink, setCopyingTeamLink] = useState(false);
    const [showAddOptions, setShowAddOptions] = useState(false);
    const [showLinkDialog, setShowLinkDialog] = useState(false);
    const [generatedLink, setGeneratedLink] = useState('');
    const [linkCopied, setLinkCopied] = useState(false);

    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [editStaff, setEditStaff] = useState(null);
    const [deleteConfirm, setDeleteConfirm] = useState(null);
    const [statusConfirm, setStatusConfirm] = useState(null);

    const fetchStaff = async () => {
        try {
            setLoading(true);
            const res = await agentStaffService.getStaffList();
            setStaffList(res.data || []);
        } catch (error) {
            console.error('Failed to fetch team members:', error);
            toast.error('Failed to fetch team members.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchStaff();
    }, []);

    const handleEdit = (staff) => {
        setEditStaff(staff);
        setIsAddModalOpen(true);
    };

    const handleAdd = () => {
        setEditStaff(null);
        setIsAddModalOpen(true);
    };

    const handleToggleStatus = async () => {
        if (!statusConfirm) return;
        try {
            await agentStaffService.toggleStaffStatus(statusConfirm._id);
            toast.success(`Team member status updated successfully.`);
            setStatusConfirm(null);
            fetchStaff();
        } catch (error) {
            toast.error(error?.response?.data?.message || 'Failed to update status.');
        }
    };

    const handleDelete = async () => {
        if (!deleteConfirm) return;
        try {
            await agentStaffService.deleteStaff(deleteConfirm._id);
            toast.success('Team member removed successfully.');
            setDeleteConfirm(null);
            fetchStaff();
        } catch (error) {
            toast.error(error?.response?.data?.message || 'Failed to remove team member.');
        }
    };

    const resolveAgentReferralCode = async () => {
        if (user?.uniqueId) return user.uniqueId;

        try {
            const refreshed = await authService.getCurrentUser();
            const refreshedUser = refreshed?.user || refreshed;
            const refreshedUniqueId = refreshedUser?.uniqueId;

            if (refreshedUniqueId) {
                dispatch(updateProfile(refreshedUser));
                return refreshedUniqueId;
            }
        } catch (error) {
            console.error('Failed to refresh user profile for team link:', error);
        }

        return null;
    };

    const handleShareLink = async () => {
        setCopyingTeamLink(true);
        try {
            const referralCode = await resolveAgentReferralCode();

            if (!referralCode) {
                toast.error('Account uniqueId not found. Please log out and log back in.');
                return;
            }

            const teamLink = `${window.location.origin}/team-registration?ref=${referralCode}`;
            setGeneratedLink(teamLink);
            setShowAddOptions(false);
            setShowLinkDialog(true);
            setLinkCopied(false);
        } catch (error) {
            console.error('Failed to generate team link:', error);
            toast.error('Failed to generate share link. Please try again.');
        } finally {
            setCopyingTeamLink(false);
        }
    };

    const handleCreateManually = () => {
        setShowAddOptions(false);
        handleAdd();
    };

    const handleCopyLink = async () => {
        if (!generatedLink) {
            toast.error('No team registration link found to copy');
            return;
        }

        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(generatedLink);
            } else {
                throw new Error('Clipboard API unavailable');
            }
            setLinkCopied(true);
            toast.success('Team registration link copied!');
            setShowLinkDialog(false);
            setTimeout(() => setLinkCopied(false), 2000);
        } catch (error) {
            console.error('Failed to copy team link:', error);
            window.prompt('Copy this team registration link:', generatedLink);
            toast.info('Clipboard blocked on this device. Copy the link manually.');
        }
    };

    return (
        <div className="p-6 max-w-7xl mx-auto">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'My Team' },
                ]}
            />

            {/* Header Section */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                        <Users className="text-blue-600" size={26} />
                        Team Management
                    </h1>
                    <p className="text-gray-500 mt-1 text-sm font-medium">Manage your agency team members and their access.</p>
                </div>

                <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                    <button
                        onClick={() => setShowAddOptions(true)}
                        className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl transition-all shadow-lg shadow-blue-200"
                    >
                        <Plus size={18} />
                        Add Team Member
                    </button>
                </div>
            </div>

            {/* Table Section */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                {loading ? (
                    <div className="flex flex-col items-center justify-center p-16">
                        <Loader2 className="animate-spin text-blue-500 mb-4" size={32} />
                        <p className="text-gray-500 font-medium">Loading team members...</p>
                    </div>
                ) : staffList.length > 0 ? (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-gray-50/50 border-b border-gray-100">
                                    <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Team Member</th>
                                    <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Contact</th>
                                    <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider text-center">Students Added</th>
                                    <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider text-center">Status</th>
                                    <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider text-center">Permission</th>
                                    <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                {staffList.map((staff) => {
                                    const isAccepted = !!staff.acceptedAt;
                                    const isActive = staff.status === 'active';

                                    return (
                                        <tr key={staff._id} className="hover:bg-gray-50/50 transition-colors">
                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center font-bold border border-blue-100 shrink-0">
                                                        {staff.firstName?.charAt(0)}{staff.lastName?.charAt(0)}
                                                    </div>
                                                    <div>
                                                        <p className="font-bold text-gray-900">{staff.firstName} {staff.lastName}</p>
                                                        <span className="text-xs font-medium text-gray-500">
                                                            Joined {isAccepted ? format(new Date(staff.acceptedAt), 'MMM d, yyyy') : 'Pending'}
                                                        </span>
                                                    </div>
                                                </div>
                                            </td>

                                            <td className="px-6 py-4">
                                                <div className="flex items-center gap-1.5 text-sm text-gray-600">
                                                    <Mail size={14} className="text-gray-400" />
                                                    {staff.email}
                                                </div>
                                            </td>

                                            <td className="px-6 py-4 text-center">
                                                <div className="inline-flex items-center justify-center min-w-[32px] h-8 px-3 rounded-full bg-indigo-50 text-indigo-700 font-bold border border-indigo-100 text-sm">
                                                    {staff.totalStudentsAdded || 0}
                                                </div>
                                            </td>

                                            <td className="px-6 py-4 text-center">
                                                {!isAccepted ? (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-full">
                                                        <Loader2 size={12} className="animate-spin" />
                                                        Pending Invite
                                                    </span>
                                                ) : (
                                                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-full border ${isActive ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : 'text-gray-600 bg-gray-100 border-gray-200'
                                                        }`}>
                                                        {isActive ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                                                        {isActive ? 'Active' : 'Inactive'}
                                                    </span>
                                                )}
                                            </td>

                                            <td className="px-6 py-4 text-center">
                                                {isAccepted ? (
                                                    <button
                                                        onClick={() => setStatusConfirm(staff)}
                                                        className={`cursor-pointer p-2 rounded-lg transition-all border ${!isActive
                                                            ? 'bg-red-50 text-red-600 border-red-100 ring-offset-2 focus:ring-2 focus:ring-red-200'
                                                            : 'bg-green-50 text-green-600 border-green-100 ring-offset-2 focus:ring-2 focus:ring-green-200'
                                                            }`}
                                                        title={!isActive ? 'Activate Account' : 'Deactivate Account'}
                                                    >
                                                        {!isActive ? <Lock size={16} /> : <Unlock size={16} />}
                                                    </button>
                                                ) : (
                                                    <span className="text-xs text-gray-400 italic">—</span>
                                                )}
                                            </td>

                                            <td className="px-6 py-4 text-right">
                                                <div className="flex items-center justify-end gap-2">
                                                    <button
                                                        onClick={() => handleEdit(staff)}
                                                        className="p-2 text-blue-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all"
                                                        title="Edit Team Member"
                                                    >
                                                        <Edit size={18} />
                                                    </button>
                                                    <button
                                                        onClick={() => setDeleteConfirm(staff)}
                                                        className="p-2 text-red-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                                                        title="Remove Team Member"
                                                    >
                                                        <Trash2 size={18} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="text-center p-16">
                        <div className="w-16 h-16 bg-blue-50 text-blue-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
                            <Users size={32} />
                        </div>
                        <h3 className="text-lg font-bold text-gray-900 mb-2">No Team Members Yet</h3>
                        <p className="text-gray-500 max-w-sm mx-auto mb-6">Build your team by inviting colleagues to help manage student applications.</p>
                        <button
                            onClick={() => setShowAddOptions(true)}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold rounded-lg transition-all"
                        >
                            <Plus size={18} />
                            Invite Your First Team Member
                        </button>
                    </div>
                )}
            </div>

            <AddAgentStaffModal
                isOpen={isAddModalOpen}
                editStaff={editStaff}
                onClose={() => {
                    setIsAddModalOpen(false);
                    setEditStaff(null);
                }}
                onSuccess={fetchStaff}
            />

            {/* Add Team Member Dialog */}
            <AlertDialog open={showAddOptions} onOpenChange={setShowAddOptions}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Add Team Member</AlertDialogTitle>
                        <AlertDialogDescription>
                            Choose how you would like to add a new team member.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleShareLink}
                            className="bg-indigo-600 hover:bg-indigo-700"
                        >
                            {copyingTeamLink ? 'Generating...' : 'Share Link'}
                        </AlertDialogAction>
                        <AlertDialogAction
                            onClick={handleCreateManually}
                            className="bg-green-600 hover:bg-green-700 cursor-pointer"
                        >
                            Invite Manually
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Share Link Dialog */}
            <AlertDialog open={showLinkDialog} onOpenChange={setShowLinkDialog}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Team Registration Link</AlertDialogTitle>
                        <AlertDialogDescription>
                            Share this link with team members to register directly under your account.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <div className="my-4 p-4 bg-gray-100 rounded-lg border border-gray-300">
                        <textarea
                            readOnly
                            value={generatedLink}
                            onFocus={(e) => e.target.select()}
                            onClick={(e) => e.target.select()}
                            className="w-full text-sm text-gray-700 font-mono bg-transparent resize-none outline-none min-h-[72px]"
                        />
                    </div>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => setShowLinkDialog(false)}>Close</AlertDialogCancel>
                        <button
                            type="button"
                            onClick={handleCopyLink}
                            className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 transition-colors"
                        >
                            <Copy size={18} />
                            {linkCopied ? 'Copied!' : 'Copy Link'}
                        </button>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Delete Confirmation */}
            <AlertDialog open={!!deleteConfirm} onOpenChange={() => setDeleteConfirm(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-red-600 flex items-center gap-2">
                            <Trash2 size={20} />
                            Remove Team Member
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to remove <strong>{deleteConfirm?.firstName} {deleteConfirm?.lastName}</strong>?
                            They will no longer be able to log in or access your agency portal. Any students they added will remain safely in your account.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700 text-white">
                            Yes, Remove
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Status Toggle Confirmation */}
            <AlertDialog open={!!statusConfirm} onOpenChange={() => setStatusConfirm(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Change Account Access</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to {statusConfirm?.status === 'active' ? 'deactivate' : 'activate'} the account for <strong>{statusConfirm?.firstName} {statusConfirm?.lastName}</strong>?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleToggleStatus} className="bg-blue-600 hover:bg-blue-700 text-white">
                            Confirm Change
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default AgentStaffList;
