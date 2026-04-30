import React, { useState, useEffect } from 'react';
import { 
    Dialog, 
    DialogContent, 
    DialogHeader, 
    DialogTitle, 
    DialogDescription
} from '../ui/dialog';
import { FiCheck, FiMail, FiPhone, FiFileText, FiClock, FiEdit2, FiX, FiBriefcase } from 'react-icons/fi';
import { Loader2, Shield, User, Globe, GraduationCap } from 'lucide-react';
import { documentService } from '../../services/documentService';
import { applicationService } from '../../services/applicationService';
import apiClient from '../../services/apiClient';
import { useToast } from '../ui/toast';

const IssueAdmissionModal = ({ student, isOpen, onClose, onSuccess, initialApplicationId }) => {
    const [template, setTemplate] = useState(null);
    const [applications, setApplications] = useState([]);
    const [loading, setLoading] = useState(false);
    const [fetchingData, setFetchingData] = useState(true);
    const [formData, setFormData] = useState({
        date: new Date().toISOString().split('T')[0],
        hexNo: "",
        applicationId: "",
        issueDocument: true,
        sendInMail: true
    });
    const [isDuplicate, setIsDuplicate] = useState(false);

    const toast = useToast();

    const handleApplicationChange = (appId) => {
        setFormData({ ...formData, applicationId: appId });
        
        // Check if selected application already has an admission letter
        const selectedApp = applications.find(app => app._id === appId);
        if (selectedApp && selectedApp.admissionLetter && selectedApp.admissionLetter.length > 0) {
            setIsDuplicate(true);
        } else {
            setIsDuplicate(false);
        }
    };

    useEffect(() => {
        if (isOpen && student) {
            fetchInitialData();
        }
    }, [isOpen, student]);

    const fetchInitialData = async () => {
        try {
            setFetchingData(true);
            
            // 1. Fetch "Admission Letter" Template
            const templatesRes = await apiClient.get('/document-templates');
            if (templatesRes.data.success) {
                const foundTemplate = templatesRes.data.data.find(t =>
                    t.templateName.toLowerCase().includes('admission letter') || 
                    t.templateName.toLowerCase().includes('addmission letter')
                );
                
                if (foundTemplate) {
                    setTemplate(foundTemplate);
                    await fetchNextRefNo(foundTemplate._id);
                }
            }

            // 2. Fetch Student Applications
            const studentId = student._id || student.id;
            const appsRes = await applicationService.getStudentApplications(studentId);
            if (appsRes.success) {
                const apps = appsRes.data?.applications || appsRes.data || [];
                const appsArray = Array.isArray(apps) ? apps : [];
                setApplications(appsArray);
                // Handle pre-selection or auto-selection
                if (initialApplicationId) {
                    const selectedApp = appsArray.find(a => a._id === initialApplicationId);
                    setFormData(prev => ({ ...prev, applicationId: initialApplicationId }));
                    if (selectedApp && selectedApp.admissionLetter && selectedApp.admissionLetter.length > 0) {
                        setIsDuplicate(true);
                    }
                } else if (appsArray.length === 1) {
                    // If only one application, auto-select it
                    const singleApp = appsArray[0];
                    setFormData(prev => ({ ...prev, applicationId: singleApp._id }));
                    if (singleApp.admissionLetter && singleApp.admissionLetter.length > 0) {
                        setIsDuplicate(true);
                    }
                }
            }
        } catch (error) {
            console.error('Failed to load initial data:', error);
            toast.error('Failed to load issuance data');
        } finally {
            setFetchingData(false);
        }
    };

    const fetchNextRefNo = async (templateId) => {
        try {
            const res = await apiClient.get(`/admission-letters/next-ref-no?templateId=${templateId}`);
            if (res.data.success && res.data.nextRef) {
                setFormData(prev => ({ ...prev, hexNo: res.data.nextRef }));
            }
        } catch (err) {
            console.error('Failed to fetch next reference number', err);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!student || !template) return;

        try {
            setLoading(true);
            const payload = {
                ...formData,
                studentId: student._id || student.id,
                templateId: template._id
            };

            if (!payload.studentId || !payload.templateId || !payload.hexNo || !payload.date) {
                toast.error("Missing required information for issuance");
                return;
            }

            const res = await documentService.issueAdmissionLetter(payload);

            if (res.success) {
                toast.success("Admission Letter generated successfully!");
                if (onSuccess) onSuccess();
                onClose();
            }
        } catch (error) {
            console.error('Issuance failed:', error);
            toast.error(error.message || error.error || "Failed to process document");
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent 
                className="w-[95vw] sm:max-w-2xl sm:rounded-2xl border-none p-0 overflow-hidden bg-white shadow-2xl"
                aria-describedby="issuance-details-description"
            >
                {/* Accessibility Description */}
                <div id="issuance-details-description" className="sr-only">
                    Fill in the issuance details for the student's admission letter.
                </div>

                {/* Header */}
                <div className="px-6 py-5 border-b border-gray-100 flex items-center gap-3">
                    <FiFileText className="w-5 h-5 text-gray-400" />
                    <DialogHeader className="text-left space-y-0.5">
                        <DialogTitle className="text-xl font-bold text-gray-900 leading-none">
                            Issuance Details
                        </DialogTitle>
                        <DialogDescription className="sr-only">
                            Provide reference number and issue date.
                        </DialogDescription>
                    </DialogHeader>
                    <button 
                        onClick={onClose}
                        className="ml-auto p-1.5 text-gray-400 hover:bg-gray-100 rounded-full transition-colors"
                    >
                        <FiX className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-6">
                    {fetchingData ? (
                        <div className="py-20 flex flex-col items-center justify-center gap-4">
                            <Loader2 className="w-10 h-10 text-blue-600 animate-spin" />
                            <p className="text-gray-500 font-bold tracking-wide">Syncing template data...</p>
                        </div>
                    ) : (
                        <form onSubmit={handleSubmit} className="space-y-8">
                            {/* Selected Student Box */}
                            <div className="bg-gray-50/50 border border-gray-100 rounded-lg p-5">
                                <div className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-2">SELECTED STUDENT:</div>
                                <div className="space-y-1">
                                    <div className="text-xl font-bold text-gray-900 tracking-tight">
                                        {student?.firstName} {student?.lastName}
                                    </div>
                                    {student?.email && (
                                        <div className="flex items-center gap-2 text-sm text-gray-500">
                                            <FiMail className="w-3.5 h-3.5" />
                                            {student.email}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Application Selection (Multi-application support) */}
                            <div className="space-y-2">
                                <label className="text-[13px] font-bold text-gray-700">Link to Application <span className="text-red-500">*</span></label>
                                <div className="relative group shadow-sm">
                                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-500 transition-colors pointer-events-none">
                                        <GraduationCap className="w-4 h-4" />
                                    </div>
                                    <select
                                        className={`w-full pl-11 pr-4 py-2.5 bg-white border ${isDuplicate ? 'border-red-500 focus:ring-red-500/5 focus:border-red-500' : 'border-gray-200 focus:ring-blue-500/5 focus:border-blue-500'} rounded-lg focus:outline-none text-[13px] font-bold text-gray-700 shadow-sm transition-all appearance-none`}
                                        required
                                        value={formData.applicationId}
                                        onChange={(e) => handleApplicationChange(e.target.value)}
                                    >
                                        <option value="">Select Application...</option>
                                        {applications.map(app => (
                                            <option key={app._id} value={app._id}>
                                                {app.programSnapshot?.universityName} - {app.programSnapshot?.programName} ({app.applicationNo})
                                            </option>
                                        ))}
                                    </select>
                                    <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-gray-400">
                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                                    </div>
                                </div>
                                {isDuplicate && (
                                    <p className="text-[11px] font-bold text-red-600 bg-red-50 p-2 rounded border border-red-100 flex items-center gap-2">
                                        <Shield className="w-3.5 h-3.5" />
                                        Already issued for this application
                                    </p>
                                )}
                                {applications.length === 0 && (
                                    <p className="text-[11px] font-medium text-amber-600 bg-amber-50 p-2 rounded border border-amber-100">
                                        Warning: This student has no active applications. Letter will be issued at profile level only.
                                    </p>
                                )}
                            </div>

                            {/* Reference & Date Grid */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                <div className="space-y-2">
                                    <label className="text-[13px] font-bold text-gray-700">Reference Number <span className="text-red-500">*</span></label>
                                    <div className="flex items-stretch shadow-sm rounded-lg overflow-hidden border border-gray-200 focus-within:ring-4 focus-within:ring-blue-500/5 focus-within:border-blue-500 transition-all">
                                        <div className="bg-gray-50 px-4 flex items-center border-r border-gray-200 text-[13px] font-bold text-gray-500 whitespace-nowrap">
                                            Ref. No.
                                        </div>
                                        <div className="flex-1 flex items-center bg-white px-3">
                                            <span className="text-gray-400 mr-2">#</span>
                                            <input
                                                type="text"
                                                placeholder="BIMI19-TS-103"
                                                className="w-full py-2.5 focus:outline-none text-[14px] font-bold text-gray-900"
                                                required
                                                value={formData.hexNo}
                                                onChange={(e) => setFormData({ ...formData, hexNo: e.target.value })}
                                            />
                                        </div>
                                    </div>
                                    <p className="text-[11px] font-medium text-gray-400 italic">Label and number are fetched from template and sequential logic.</p>
                                </div>

                                <div className="space-y-2">
                                    <label className="text-[13px] font-bold text-gray-700">Issue Date <span className="text-red-500">*</span></label>
                                    <div className="relative group shadow-sm">
                                        <div className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-500 transition-colors pointer-events-none">
                                            <FiClock className="w-4 h-4" />
                                        </div>
                                        <input
                                            type="date"
                                            className="w-full pl-11 pr-4 py-2.5 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-4 focus:ring-blue-500/5 focus:border-blue-500 text-[13px] font-bold text-gray-700 shadow-sm transition-all"
                                            required
                                            value={formData.date}
                                            onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Checkbox Actions */}
                            <div className="space-y-4 pt-2">
                                <label className="flex items-start gap-3 cursor-pointer group">
                                    <div className="mt-1">
                                        <input
                                            type="checkbox"
                                            className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500/20 transition-all cursor-pointer"
                                            checked={formData.issueDocument}
                                            onChange={(e) => setFormData({ ...formData, issueDocument: e.target.checked })}
                                        />
                                    </div>
                                    <div>
                                        <div className="text-[14px] font-bold text-gray-900 group-hover:text-blue-600 transition-colors">Generate & Issue Document</div>
                                        <div className="text-[12px] font-medium text-gray-500">Save a formal admission letter to the student's documents.</div>
                                    </div>
                                </label>

                                <label className="flex items-start gap-3 cursor-pointer group">
                                    <div className="mt-1">
                                        <input
                                            type="checkbox"
                                            className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500/20 transition-all cursor-pointer"
                                            checked={formData.sendInMail}
                                            onChange={(e) => setFormData({ ...formData, sendInMail: e.target.checked })}
                                        />
                                    </div>
                                    <div>
                                        <div className="text-[14px] font-bold text-gray-900 group-hover:text-blue-600 transition-colors">Send via Email</div>
                                        <div className="text-[12px] font-medium text-gray-500">Automatically emails the generated PDF to the student's primary email.</div>
                                    </div>
                                </label>
                            </div>

                            {/* Submit Button */}
                            <div className="pt-4 border-t border-gray-50 flex flex-col sm:flex-row items-center gap-3">
                                <button
                                    type="submit"
                                    disabled={loading || !template}
                                    className="w-full sm:w-auto px-10 h-11 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:bg-gray-400 text-white rounded-lg text-sm font-bold shadow-lg shadow-blue-500/20 transition-all active:scale-95 flex items-center justify-center gap-2.5"
                                >
                                    {loading ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <FiCheck className="w-4 h-4 text-blue-100" />
                                    )}
                                    {loading ? 'Processing...' : 'Issue Document'}
                                </button>
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="w-full sm:w-auto px-8 h-11 rounded-lg text-sm font-bold text-gray-500 hover:bg-gray-50 transition-all"
                                >
                                    Cancel
                                </button>
                            </div>

                            {!template && (
                                <div className="p-3 bg-red-50 rounded-lg border border-red-100 flex items-center gap-2.5">
                                    <Shield className="w-4 h-4 text-red-500" />
                                    <p className="text-[11px] font-bold text-red-600 uppercase tracking-widest">
                                        Missing Template: "Admission Letter" template not found.
                                    </p>
                                </div>
                            )}
                        </form>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
};

export default IssueAdmissionModal;
