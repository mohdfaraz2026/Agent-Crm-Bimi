import React, { useState, useRef, useEffect } from 'react';
import { getFullUrl } from "../../utils/helpers";
import { Upload, FileText, Trash2, ExternalLink, Download, Save, CheckCircle2, Shield, AlertCircle, Info, Loader2 } from 'lucide-react';
import { useToast } from '../ui/toast';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '../ui/alert-dialog';
import agentService from '../../services/agentService';
import { documentService } from '../../services/documentService';
import { REQUIRED_AGENT_DOCUMENTS } from '../../utils/constants';

const AgentDocumentUpload = ({ agent, onUploadSuccess, isAdmin = false, showManualAuth = true }) => {
    const toast = useToast();
    const [uploadingDoc, setUploadingDoc] = useState(false);
    const [deleteConfirm, setDeleteConfirm] = useState(null);
    const [docName, setDocName] = useState('');
    const [docKey, setDocKey] = useState(''); // Hidden key for smart selection
    const [file, setFile] = useState(null);
    const fileInputRef = useRef(null);

    // Missing Docs dedicated state
    const [missingDocFiles, setMissingDocFiles] = useState({});
    const [uploadingMissingDoc, setUploadingMissingDoc] = useState({});
    const [manualAuthFile, setManualAuthFile] = useState(null);
    const [uploadingManualAuth, setUploadingManualAuth] = useState(false);

    // Safe document data extraction
    const docs = agent?.documents || {};
    const rawKeys = typeof docs.get === 'function' ? Array.from(docs.keys()) : Object.keys(docs);
    const uploadedKeys = rawKeys.filter(key => {
        const val = typeof docs.get === 'function' ? docs.get(key) : docs[key];
        return Boolean(val);
    });

    const normalizeDocKey = (str) => String(str).toLowerCase().replace(/[^a-z0-9]+/g, '');

    // Injected documents (like issued letters that aren't in the documents map)
    const normalizedKeys = uploadedKeys.map(k => normalizeDocKey(k));
    const authVariants = ['authorizationletter', 'authorisationletter'];
    const manualAuthorizationLetterUrl = (() => {
        const entries = typeof docs.get === 'function' ? Array.from(docs.entries()) : Object.entries(docs || {});
        const manualKeyVariants = ['authorizationletter', 'authorisationletter'];

        for (const [key, value] of entries) {
            if (typeof value !== 'string' || !value.trim()) continue;
            if (manualKeyVariants.includes(normalizeDocKey(key))) {
                return value;
            }
        }

        return '';
    })();
    const hasManualAuth = normalizedKeys.some(k => authVariants.includes(k));
    const hasIssuedAuth = agent?.authorizationLetterUrl && !hasManualAuth;
    const shouldShowManualAuthorizationField = Boolean(isAdmin) && !manualAuthorizationLetterUrl && !hasIssuedAuth;
    
    const displayKeys = hasIssuedAuth ? [...uploadedKeys, 'SYSTEM_ISSUED_AUTH_LETTER'] : uploadedKeys;

    const missingDocs = REQUIRED_AGENT_DOCUMENTS.filter(doc => !normalizedKeys.includes(normalizeDocKey(doc.key)));

    const handleFileSelect = (e) => {
        const selectedFile = e.target.files[0];
        if (selectedFile) {
            if (selectedFile.size > 5 * 1024 * 1024) {
                toast.error("File size must be less than 5MB");
                return;
            }
            setFile(selectedFile);
        }
    };

    const handleMissingDocFileSelect = (key, e) => {
        const selectedFile = e.target.files[0];
        if (selectedFile) {
            if (selectedFile.size > 5 * 1024 * 1024) {
                toast.error("File size must be less than 5MB");
                return;
            }
            setMissingDocFiles(prev => ({ ...prev, [key]: selectedFile }));
        }
    };

    const handleUpload = async () => {
        if (!docName || !file) {
            toast.error('Please provide both document name and file');
            return;
        }

        setUploadingDoc(true);
        const formData = new FormData();
        // Use docKey if available (smart selected), otherwise fallback to exact docName or valid key
        // The backend likely expects specific keys for mapping, but also supports generic names.
        // If docKey is set, we send that as documentName to ensure it maps to the schema field.
        formData.append('documentName', docKey || docName);
        formData.append('file', file);

        try {
            const userId = agent._id || agent.id;
            await agentService.uploadDocument(userId, formData);
            toast.success('Document uploaded successfully!');

            // Reset form
            setDocName('');
            setDocKey('');
            setFile(null);
            if (fileInputRef.current) fileInputRef.current.value = '';

            // Refresh parent
            if (onUploadSuccess) onUploadSuccess();
        } catch (error) {
            console.error('Upload failed:', error);
            toast.error(error.response?.data?.message || 'Failed to upload document');
        } finally {
            setUploadingDoc(false);
        }
    };

    const handleMissingDocUpload = async (doc) => {
        const fileToUpload = missingDocFiles[doc.key];
        if (!fileToUpload) {
            toast.error('Please select a file first.');
            return;
        }

        setUploadingMissingDoc(prev => ({ ...prev, [doc.key]: true }));
        const formData = new FormData();
        formData.append('documentName', doc.key);
        formData.append('file', fileToUpload);

        try {
            const userId = agent._id || agent.id;
            await agentService.uploadDocument(userId, formData);
            toast.success(`${doc.label} uploaded successfully!`);

            // Clear the specific row's file
            setMissingDocFiles(prev => {
                const updated = { ...prev };
                delete updated[doc.key];
                return updated;
            });

            if (onUploadSuccess) onUploadSuccess();
        } catch (error) {
            console.error(`Upload failed for ${doc.label}:`, error);
            toast.error(error.response?.data?.message || `Failed to upload ${doc.label}`);
        } finally {
            setUploadingMissingDoc(prev => ({ ...prev, [doc.key]: false }));
        }
    };

    const handleManualAuthorizationUpload = async () => {
        if (!manualAuthFile) {
            toast.error('Please select a file first.');
            return;
        }

        setUploadingManualAuth(true);
        const formData = new FormData();
        formData.append('documentName', 'authorization_letter');
        formData.append('file', manualAuthFile);

        try {
            const userId = agent._id || agent.id;
            await agentService.uploadDocument(userId, formData);
            toast.success('Manual authorization letter uploaded successfully!');
            setManualAuthFile(null);
            if (onUploadSuccess) onUploadSuccess();
        } catch (error) {
            console.error('Manual authorization letter upload failed:', error);
            toast.error(error.response?.data?.message || 'Failed to upload manual authorization letter');
        } finally {
            setUploadingManualAuth(false);
        }
    };

    const handleDelete = async () => {
        if (!deleteConfirm) return;

        try {
            const userId = agent._id || agent.id;

            if (deleteConfirm === 'SYSTEM_ISSUED_AUTH_LETTER') {
                const issuedResponse = await documentService.getIssuedDocuments({
                    agentId: userId,
                    status: 'issued'
                });

                const issuedLetters = Array.isArray(issuedResponse?.data) ? issuedResponse.data : [];
                if (issuedLetters.length === 0) {
                    toast.error('Issued authorization letter not found');
                    setDeleteConfirm(null);
                    return;
                }

                await Promise.all(
                    issuedLetters
                        .map((letter) => letter?._id)
                        .filter(Boolean)
                        .map((letterId) => documentService.deleteIssuedDocument(letterId))
                );

                toast.success('Issued authorization letter deleted successfully');
            } else {
                await agentService.deleteDocument(userId, deleteConfirm);
                toast.success('Document deleted successfully');
            }
            setDeleteConfirm(null);
            if (onUploadSuccess) onUploadSuccess();
        } catch (error) {
            console.error('Delete failed:', error);
            toast.error(error?.message || 'Failed to delete document');
            setDeleteConfirm(null);
        }
    };

    return (
        <div className="space-y-6">

            {/* 1. Manual Authorization Letter */}
            {shouldShowManualAuthorizationField && showManualAuth && (
                <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
                    <h4 className="text-sm font-bold text-gray-800 mb-4 flex items-center gap-2">
                        <Shield className="w-4 h-4 text-indigo-600" />
                        Manual Authorization Letter
                    </h4>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end bg-indigo-50/30 p-4 rounded-xl border border-indigo-100/60">
                        <div className="md:col-span-5">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-indigo-600 mb-2 block">
                                Document Name
                            </label>
                            <input
                                type="text"
                                value="Authorization Letter"
                                readOnly
                                className="w-full px-4 py-2.5 bg-gray-100/80 border-transparent text-gray-600 rounded-xl text-sm font-bold focus:outline-none cursor-not-allowed"
                            />
                        </div>

                        <div className="md:col-span-5">
                            <label className="text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-2 block">
                                File
                            </label>
                            <input
                                type="file"
                                onChange={(e) => {
                                    const selectedFile = e.target.files?.[0];
                                    if (!selectedFile) return;
                                    if (selectedFile.size > 5 * 1024 * 1024) {
                                        toast.error('File size must be less than 5MB');
                                        return;
                                    }
                                    setManualAuthFile(selectedFile);
                                }}
                                accept=".pdf,.jpg,.jpeg,.png,.webp"
                                className="w-full text-sm text-gray-500 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 transition-all cursor-pointer"
                            />
                        </div>

                        <div className="md:col-span-2">
                            <button
                                onClick={handleManualAuthorizationUpload}
                                disabled={uploadingManualAuth || !manualAuthFile}
                                className="w-full py-2.5 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 text-sm"
                            >
                                {uploadingManualAuth ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                {uploadingManualAuth ? 'Saving...' : 'Upload'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* 2. Upload Form */}
            <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
                <h4 className="text-sm font-bold text-gray-800 mb-4 flex items-center gap-2">
                    <Upload className="w-4 h-4 text-blue-600" />
                    Upload Document
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                    <div className="md:col-span-5">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-2 block">
                            Document Type / Name
                        </label>
                        <div className="relative">
                            <input
                                type="text"
                                value={docName}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setDocName(val);
                                    
                                    // Smart selection: if typed name matches a required doc label, set the key
                                    const match = REQUIRED_AGENT_DOCUMENTS.find(d => 
                                        d.label.toLowerCase() === val.toLowerCase().trim()
                                    );
                                    if (match) {
                                        setDocKey(match.key);
                                    } else if (docKey) {
                                        setDocKey('');
                                    }
                                }}
                                placeholder="e.g. ID Proof"
                                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold focus:outline-none focus:border-blue-500 focus:bg-white transition-all placeholder:font-normal"
                            />
                            {docKey && (
                                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                                    <span className="flex items-center gap-1 text-[10px] bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-bold">
                                        Auto-Link <CheckCircle2 className="w-3 h-3" />
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="md:col-span-5">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-2 block">
                            File
                        </label>
                        <input
                            type="file"
                            ref={fileInputRef}
                            onChange={handleFileSelect}
                            accept={docKey === 'agentPhoto' ? ".jpg,.jpeg,.png,.webp,.avif,.heic" : ".pdf,.jpg,.jpeg,.png,.webp"}
                            className="w-full text-sm text-gray-500 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 transition-all cursor-pointer"
                        />
                    </div>

                    <div className="md:col-span-2">
                        <button
                            onClick={handleUpload}
                            disabled={uploadingDoc || !docName || !file}
                            className="w-full py-2.5 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 text-sm"
                        >
                            {uploadingDoc ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                            {uploadingDoc ? 'Saving...' : 'Upload'}
                        </button>
                    </div>
                </div>
            </div>

            {/* Missing Documents Inline Mapping */}
            {missingDocs.length > 0 && (
                <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-gray-100 pb-2">
                        <h4 className="text-sm font-black text-gray-800 uppercase tracking-widest">
                            Missing Documents
                        </h4>
                        <span className="px-3 py-1 bg-amber-100 text-amber-700 font-bold text-xs rounded-full">
                            {missingDocs.length} Remaining
                        </span>
                    </div>

                    {missingDocs.map((doc) => (
                        <div key={doc.key} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end bg-amber-50/30 p-4 rounded-xl border border-amber-100/50">
                            {/* Read-Only Document Name Field */}
                            <div className="md:col-span-5">
                                <label className="text-[10px] font-bold uppercase tracking-widest text-amber-600 mb-2 block">
                                    Document Name
                                </label>
                                <input
                                    type="text"
                                    value={doc.label}
                                    readOnly={true}
                                    className="w-full px-4 py-2.5 bg-gray-100/80 border-transparent text-gray-600 rounded-xl text-sm font-bold focus:outline-none cursor-not-allowed"
                                />
                            </div>

                            {/* File Selector */}
                            <div className="md:col-span-5">
                                <label className="text-[10px] font-bold uppercase tracking-widest text-gray-500 mb-2 block">
                                    File
                                </label>
                                <input
                                    type="file"
                                    onChange={(e) => handleMissingDocFileSelect(doc.key, e)}
                                    accept={doc.key === 'agentPhoto' ? ".jpg,.jpeg,.png,.webp,.avif,.heic" : ".pdf,.jpg,.jpeg,.png,.webp"}
                                    className="w-full text-sm text-gray-500 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 transition-all cursor-pointer"
                                />
                            </div>

                            {/* Upload Button */}
                            <div className="md:col-span-2">
                                <button
                                    onClick={() => handleMissingDocUpload(doc)}
                                    disabled={uploadingMissingDoc[doc.key] || !missingDocFiles[doc.key]}
                                    className="w-full py-2.5 bg-blue-600 text-white rounded-xl font-bold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 text-sm"
                                >
                                    {uploadingMissingDoc[doc.key] ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                    {uploadingMissingDoc[doc.key] ? 'Saving...' : 'Upload'}
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* 3. Uploaded Documents List */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {displayKeys.length > 0 ? (
                    displayKeys.map((key) => {
                        const isSystemIssued = key === 'SYSTEM_ISSUED_AUTH_LETTER';
                        const url = isSystemIssued 
                            ? agent.authorizationLetterUrl 
                            : (typeof docs.get === 'function' ? docs.get(key) : docs[key]);
                            
                        if (!url) return null;
                        
                        const fullUrl = getFullUrl(url);
                        const normalizedKey = isSystemIssued ? 'authorizationletter' : normalizeDocKey(key);
                        const isRequired = REQUIRED_AGENT_DOCUMENTS.some(d => normalizeDocKey(d.key) === normalizedKey);
                        const isAuthLetter = authVariants.includes(normalizedKey);
                        
                        let label = isSystemIssued ? 'Issued Authorization Letter' : '';
                        if (!label) {
                            const found = REQUIRED_AGENT_DOCUMENTS.find(d => normalizeDocKey(d.key) === normalizedKey);
                            if (found) {
                                label = found.label;
                            } else if (isAuthLetter) {
                                label = 'Authorization Letter';
                            } else {
                                label = key;
                            }
                        }

                        return (
                            <div key={key} className="group flex items-center justify-between p-4 bg-gray-50 border border-gray-100 rounded-2xl hover:border-blue-200 hover:shadow-sm transition-all">
                                <div className="flex items-center gap-4 overflow-hidden">
                                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${isRequired ? 'bg-blue-100 text-blue-600' : 'bg-gray-200 text-gray-600'}`}>
                                        <FileText className="w-5 h-5" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-bold text-gray-900 truncate">{label}</p>
                                        <p className="text-[10px] uppercase tracking-wider font-bold text-gray-400 mt-0.5 flex items-center gap-1">
                                            {(isRequired || isAuthLetter) ? (
                                                <span className={`${isSystemIssued ? 'text-indigo-600' : 'text-emerald-600'} flex items-center gap-0.5`}>
                                                    <Shield className="w-3 h-3" /> {isSystemIssued ? 'Official' : 'Verified'}
                                                </span>
                                            ) : 'Optional Document'}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                                    <a href={fullUrl} target="_blank" rel="noopener noreferrer" className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="View">
                                        <ExternalLink className="w-4 h-4" />
                                    </a>
                                    <a href={fullUrl} download className="p-2 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors" title="Download">
                                        <Download className="w-4 h-4" />
                                    </a>
                                    {isAdmin && (
                                        <button onClick={() => setDeleteConfirm(key)} className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer" title={isSystemIssued ? 'Delete issued authorization letter' : 'Delete'}>
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })
                ) : (
                    <div className="col-span-full py-12 flex flex-col items-center justify-center text-center border-2 border-dashed border-gray-100 rounded-2xl">
                        <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mb-4">
                            <FileText className="w-8 h-8 text-gray-300" />
                        </div>
                        <p className="text-gray-900 font-bold text-sm">No documents uploaded yet.</p>
                        <p className="text-gray-400 text-xs mt-1">Upload missing documents to verify this profile.</p>
                    </div>
                )}
            </div>

            {/* Delete Confirmation AlertDialog */}
            <AlertDialog open={!!deleteConfirm} onOpenChange={() => setDeleteConfirm(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete this document and cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleDelete}
                            className="bg-red-600 hover:bg-red-700 focus:ring-red-500"
                        >
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default AgentDocumentUpload;
