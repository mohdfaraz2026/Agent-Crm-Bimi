import React, { useState, useEffect } from 'react';
import { 
    Dialog, 
    DialogContent, 
    DialogHeader, 
    DialogTitle, 
    DialogDescription,
    DialogFooter,
    DialogClose
} from '../ui/dialog';
import { FiCheck, FiMail, FiPhone, FiFileText, FiClock, FiEdit2, FiX } from 'react-icons/fi';
import { Loader2, Shield } from 'lucide-react';
import { documentService } from '../../services/documentService';
import apiClient from '../../services/apiClient';
import { useToast } from '../ui/toast';

const IssueAuthorizationModal = ({ agent, isOpen, onClose, onSuccess }) => {
    const [template, setTemplate] = useState(null);
    const [loading, setLoading] = useState(false);
    const [fetchingData, setFetchingData] = useState(true);
    const [formData, setFormData] = useState({
        date: new Date().toISOString().split('T')[0],
        refNoValue: "",
        issueDocument: true,
        sendInMail: true // Default to true as per best practice
    });

    const toast = useToast();

    useEffect(() => {
        if (isOpen && agent) {
            fetchInitialData();
        }
    }, [isOpen, agent]);

    const fetchInitialData = async () => {
        try {
            setFetchingData(true);
            
            // 1. Fetch "Authorization Letter" Template
            const templatesRes = await apiClient.get('/document-templates');
            let foundTemplate = null;
            if (templatesRes.data.success) {
                foundTemplate = templatesRes.data.data.find(t =>
                    t.templateName.toLowerCase().includes('authorization letter')
                );
                if (foundTemplate) {
                    setTemplate(foundTemplate);
                    // 2. Fetch the next reference number based on the template
                    await fetchNextRefNo(foundTemplate._id);
                }
            }
        } catch (error) {
            console.error('Failed to load initial data:', error);
            toast.error('Failed to load issuance template');
        } finally {
            setFetchingData(false);
        }
    };

    const fetchNextRefNo = async (templateId) => {
        try {
            const res = await apiClient.get(`/authorization-letters/next-ref-no?templateId=${templateId}`);
            if (res.data.success && res.data.nextRef) {
                setFormData(prev => ({ ...prev, refNoValue: res.data.nextRef }));
            }
        } catch (err) {
            console.error('Failed to fetch next reference number', err);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!agent || !template) return;

        try {
            setLoading(true);
            const res = await documentService.issueDocument({
                ...formData,
                agentId: agent._id,
                templateId: template._id
            });

            if (res.success) {
                toast.success("Authorization Letter generated successfully!");
                if (onSuccess) onSuccess();
                onClose();
            }
        } catch (error) {
            console.error('Issuance failed:', error);
            toast.error(error.message || "Failed to process document");
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="w-[95vw] sm:max-w-2xl sm:rounded-2xl border-none p-0 overflow-hidden">
                <div className="px-4 sm:px-6 py-5 border-b border-gray-100 relative">
                    <button 
                        onClick={onClose}
                        className="absolute right-4 top-5 p-1.5 text-gray-400 hover:bg-gray-100 rounded-full transition-colors"
                    >
                        <FiX className="w-5 h-5" />
                    </button>
                    <DialogHeader className="text-left space-y-1">
                        <DialogTitle className="text-2xl font-bold text-gray-900">
                            Issuance Details
                        </DialogTitle>
                        <DialogDescription className="text-gray-500 font-medium text-sm">
                            Review agent details and customize the document.
                        </DialogDescription>
                    </DialogHeader>
                </div>

                <div className="p-6">
                    {fetchingData ? (
                        <div className="py-20 flex flex-col items-center justify-center gap-4">
                            <Loader2 className="w-10 h-10 text-blue-600 animate-spin" />
                            <p className="text-gray-500 font-bold tracking-wide">Syncing template data...</p>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} className="space-y-6">
                            <div className="bg-gray-50/30 border border-gray-100 rounded-xl p-6">
                                <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">SELECTED AGENT:</div>
                                <div className="space-y-1.5">
                                    <div className="text-2xl font-bold text-gray-900 leading-tight">{agent?.firstName} {agent?.lastName}</div>
                                    {agent?.companyName && (
                                        <div className="text-sm font-bold text-blue-600 uppercase tracking-tight flex items-center gap-2">
                                            <div className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                                            {agent.companyName}
                                        </div>
                                    )}
                                    <div className="flex flex-col gap-2 text-sm text-gray-600 mt-4">
                                        {agent?.email && (
                                            <div className="flex items-center gap-3">
                                                <FiMail className="w-4 h-4 text-gray-400" />
                                                {agent.email}
                                            </div>
                                        )}
                                        {agent?.phone && (
                                            <div className="flex items-center gap-3">
                                                <FiPhone className="w-4 h-4 text-gray-400" />
                                                {agent.countryCode} {agent.phone}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-sm font-bold text-gray-600">Reference Number <span className="text-red-500">*</span></label>
                                    <input
                                        type="text"
                                        placeholder="e.g. BIMI19-TS-107"
                                        className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/10 text-sm font-medium transition-all"
                                        required
                                        value={formData.refNoValue}
                                        onChange={(e) => setFormData({ ...formData, refNoValue: e.target.value })}
                                    />
                                </div>

                                <div className="space-y-2">
                                    <label className="text-sm font-bold text-gray-600">Effective Date <span className="text-red-500">*</span></label>
                                    <input
                                        type="date"
                                        className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/10 text-sm font-medium transition-all"
                                        required
                                        value={formData.date}
                                        onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="space-y-5 border-t border-gray-100 pt-6">
                                <label className="flex items-start gap-4 cursor-pointer group">
                                    <div className="relative mt-1">
                                        <input
                                            type="checkbox"
                                            className="w-5 h-5 border-gray-300 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                                            checked={formData.issueDocument}
                                            onChange={(e) => setFormData({ ...formData, issueDocument: e.target.checked })}
                                        />
                                    </div>
                                    <div className="flex-1">
                                        <div className="text-sm font-bold text-gray-900">Generate PDF Document</div>
                                        <div className="text-xs text-gray-500 mt-1">Creates a formal authorization letter based on the selected template.</div>
                                    </div>
                                </label>

                                <label className="flex items-start gap-4 cursor-pointer group">
                                    <div className="relative mt-1">
                                        <input
                                            type="checkbox"
                                            className="w-5 h-5 border-gray-300 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                                            checked={formData.sendInMail}
                                            onChange={(e) => setFormData({ ...formData, sendInMail: e.target.checked })}
                                        />
                                    </div>
                                    <div className="flex-1">
                                        <div className="text-sm font-bold text-gray-900">Send to Agent via Email</div>
                                        <div className="text-xs text-gray-500 mt-1">Automatically emails the generated PDF to the agent's primary email.</div>
                                    </div>
                                </label>
                            </div>

                            <div className="pt-4 flex items-center gap-4">
                                <button
                                    type="submit"
                                    disabled={loading || !template}
                                    className="px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-sm font-bold shadow-lg shadow-blue-100 transition-all active:scale-95 flex items-center justify-center gap-2"
                                >
                                    {loading ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <FiCheck className="w-4 h-4" />
                                    )}
                                    {loading ? 'Processing...' : 'Save & Process Document'}
                                </button>
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="px-6 py-3 rounded-xl text-sm font-bold text-gray-500 hover:bg-gray-100 transition-colors"
                                >
                                    Cancel
                                </button>
                            </div>
                            {!template && (
                                <p className="text-[10px] font-black text-red-500 uppercase tracking-widest text-center">
                                    Template Error: Authorization Letter template not found in settings.
                                </p>
                            )}
                        </form>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
};

export default IssueAuthorizationModal;
