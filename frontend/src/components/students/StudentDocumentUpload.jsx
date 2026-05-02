import React, { useState, useRef, useEffect } from 'react';
import { Upload, FileText, Trash2, ExternalLink, Download, Save, CheckCircle2, Shield, AlertCircle, Info, Loader2, UploadCloud } from 'lucide-react';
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
import studentService from '../../services/studentService';
import { REQUIRED_STUDENT_DOCUMENTS } from '../../utils/constants';


const StudentDocumentUpload = ({ 
    student, 
    onUploadSuccess, 
    isAdmin = false, 
    isStudent = false, 
    isCounsellor = false, 
    isManualMode = false, 
    pendingDocs = [], 
    setPendingDocs,
    showManualAdmission = true,
    showManualOffer = true,
    showManualVisa = true
}) => {
    const toast = useToast();
    const [uploadingDoc, setUploadingDoc] = useState(false);
    const [deleteConfirm, setDeleteConfirm] = useState(null); // Key of doc to delete
    const [docName, setDocName] = useState('');
    const [docKey, setDocKey] = useState(''); // Hidden key for smart selection
    const [file, setFile] = useState(null);
    const fileInputRef = useRef(null);

    // Missing Docs dedicated state
    const [missingDocFiles, setMissingDocFiles] = useState({});
    const [uploadingMissingDoc, setUploadingMissingDoc] = useState({});

    const [transcriptFiles, setTranscriptFiles] = useState({});
    const [uploadingTranscripts, setUploadingTranscripts] = useState({});
    const [activeTranscriptRows, setActiveTranscriptRows] = useState([]);

    // Calculate missing documents
    // In manual mode, check against pendingDocs
    const uploadedKeys = isManualMode
        ? pendingDocs.map(d => d.key || d.label)
        : (student?.documents ? Object.keys(student.documents).filter(key => student.documents[key]) : []);

    // Initialize transcript counter based on existing docs
    useEffect(() => {
        const numbers = uploadedKeys
            .filter(key => key.startsWith('transcript_year_'))
            .map(key => parseInt(key.replace('transcript_year_', '')))
            .filter(num => !isNaN(num));
        const max = numbers.length > 0 ? Math.max(...numbers) : 0;
        
        // If no active rows and we just initialized, add the first available one
        if (activeTranscriptRows.length === 0) {
            setActiveTranscriptRows([max + 1]);
        }
    }, [uploadedKeys]);

    const addTranscriptRow = () => {
        const maxActive = activeTranscriptRows.length > 0 ? Math.max(...activeTranscriptRows) : 0;
        const maxUploaded = uploadedKeys
            .filter(key => key.startsWith('transcript_year_'))
            .map(key => parseInt(key.replace('transcript_year_', '')))
            .filter(num => !isNaN(num))
            .reduce((max, num) => Math.max(max, num), 0);
        
        const nextNum = Math.max(maxActive, maxUploaded) + 1;
        setActiveTranscriptRows(prev => [...prev, nextNum]);
    };

    const removeTranscriptRow = (num) => {
        setActiveTranscriptRows(prev => prev.filter(n => n !== num));
        setTranscriptFiles(prev => {
            const updated = { ...prev };
            delete updated[num];
            return updated;
        });
    };

    const missingDocs = REQUIRED_STUDENT_DOCUMENTS;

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

    const renderLabel = (text) => {
        if (!text) return text;
        if (text.includes('(')) {
            const parts = text.split('(');
            return (
                <span className="flex items-center gap-1.5 flex-wrap">
                    <span>{parts[0].trim()}</span>
                    <span className="text-[9px] lowercase font-medium text-gray-400 normal-case tracking-normal">
                        ({parts[1]}
                    </span>
                </span>
            );
        }
        return text;
    };

    const handleMissingDocFileSelect = (key, e) => {
        const selectedFile = e.target.files[0];
        if (selectedFile) {
            if (selectedFile.size > 5 * 1024 * 1024) {
                toast.error("File size must be less than 5MB");
                return;
            }
            // Temporarily set in state for visual feedback if needed, 
            // but we pass it directly to the upload function to avoid state delay
            setMissingDocFiles(prev => ({ ...prev, [key]: selectedFile }));
            
            // Immediate upload/add trigger
            const doc = missingDocs.find(d => d.key === key);
            if (doc) {
                handleMissingDocUpload(doc, selectedFile);
            }
        }
    };

    const handleTranscriptFileSelect = (num, e) => {
        const selectedFile = e.target.files[0];
        if (selectedFile) {
            if (selectedFile.size > 5 * 1024 * 1024) {
                toast.error("File size must be less than 5MB");
                return;
            }
            setTranscriptFiles(prev => ({ ...prev, [num]: selectedFile }));
            
            // Immediate upload/add trigger
            handleTranscriptUpload(num, selectedFile);
        }
    };

    const handleUpload = async () => {
        if (!docName || !file) {
            toast.error('Please provide both document name and file');
            return;
        }

        setUploadingDoc(true);

        try {
            if (isManualMode) {
                // Client-side staging
                const newDoc = {
                    key: docKey || docName.toLowerCase().replace(/[^a-z0-9]/g, '_'),
                    label: docName,
                    file: file,
                    previewUrl: URL.createObjectURL(file), // Create local preview URL
                    type: file.type
                };

                // Remove existing if replacing
                const filtered = pendingDocs.filter(d => d.key !== newDoc.key && d.label !== newDoc.label);
                setPendingDocs([...filtered, newDoc]);

                toast.success('Document added to list');
            } else {
                // Server-side upload
                const formData = new FormData();
                formData.append('documentName', docKey || docName);
                formData.append('file', file);

                if (isStudent) {
                    await studentService.uploadMyDocument(formData);
                } else {
                    const userId = student._id || student.id;
                    await studentService.uploadDocument(userId, formData);
                }
                toast.success('Document uploaded successfully!');
                if (onUploadSuccess) onUploadSuccess();
            }

            // Reset form
            setDocName('');
            setDocKey('');
            setFile(null);
            if (fileInputRef.current) fileInputRef.current.value = '';

        } catch (error) {
            console.error('Upload failed:', error);
            toast.error(error.response?.data?.message || 'Failed to upload document');
        } finally {
            setUploadingDoc(false);
        }
    };

    const handleMissingDocUpload = async (doc, forcedFile = null) => {
        const fileToUpload = forcedFile || missingDocFiles[doc.key];
        if (!fileToUpload) {
            toast.error('Please select a file first.');
            return;
        }

        setUploadingMissingDoc(prev => ({ ...prev, [doc.key]: true }));

        try {
            if (isManualMode) {
                // Client-side staging
                const newDoc = {
                    key: doc.key,
                    label: doc.label,
                    file: fileToUpload,
                    previewUrl: URL.createObjectURL(fileToUpload),
                    type: fileToUpload.type
                };

                const filtered = pendingDocs.filter(d => d.key !== newDoc.key && d.label !== newDoc.label);
                setPendingDocs([...filtered, newDoc]);
                toast.success(`${doc.label} added to list`);

                // Instant clear
                setMissingDocFiles(prev => {
                    const updated = { ...prev };
                    delete updated[doc.key];
                    return updated;
                });
            } else {
                // Server-side upload
                const formData = new FormData();
                formData.append('documentName', doc.key);
                formData.append('file', fileToUpload);

                if (isStudent) {
                    await studentService.uploadMyDocument(formData);
                } else {
                    const userId = student._id || student.id;
                    await studentService.uploadDocument(userId, formData);
                }
                toast.success(`${doc.label} uploaded successfully!`);

                setMissingDocFiles(prev => {
                    const updated = { ...prev };
                    delete updated[doc.key];
                    return updated;
                });

                if (onUploadSuccess) onUploadSuccess();
            }
        } catch (error) {
            console.error(`Upload failed for ${doc.label}:`, error);
            toast.error(error.response?.data?.message || `Failed to upload ${doc.label}`);
        } finally {
            setUploadingMissingDoc(prev => ({ ...prev, [doc.key]: false }));
        }
    };

    const handleTranscriptUpload = async (num, forcedFile = null) => {
        const fileToUpload = forcedFile || transcriptFiles[num];
        if (!fileToUpload) {
            toast.error('Please select a file first.');
            return;
        }

        const key = `transcript_year_${num}`;
        const label = `Transcript Year ${num}`;

        setUploadingTranscripts(prev => ({ ...prev, [num]: true }));

        try {
            if (isManualMode) {
                const newDoc = {
                    key: key,
                    label: label,
                    file: fileToUpload,
                    previewUrl: URL.createObjectURL(fileToUpload),
                    type: fileToUpload.type
                };

                const filtered = pendingDocs.filter(d => d.key !== newDoc.key);
                setPendingDocs([...filtered, newDoc]);
                toast.success(`${label} added to list`);

                // Keep the row active on success
                // removeTranscriptRow(num); 
            } else {
                const formData = new FormData();
                formData.append('documentName', key);
                formData.append('file', fileToUpload);

                const userId = student._id || student.id;
                await studentService.uploadDocument(userId, formData);
                
                toast.success(`${label} uploaded successfully!`);
                
                // Keep the row active on success
                // removeTranscriptRow(num);
                
                if (onUploadSuccess) onUploadSuccess();
            }
        } catch (error) {
            console.error(`Upload failed for ${label}:`, error);
            toast.error(error.response?.data?.message || `Failed to upload ${label}`);
        } finally {
            setUploadingTranscripts(prev => ({ ...prev, [num]: false }));
        }
    };

    const handleDelete = async () => {
        if (!deleteConfirm) return;

        try {
            if (isStudent && !isManualMode) {
                toast.error('Students are not allowed to delete documents.');
                setDeleteConfirm(null);
                return;
            }

            if (isManualMode) {
                // Client-side delete
                const updated = pendingDocs.filter(d => (d.key || d.label) !== deleteConfirm);
                setPendingDocs(updated);
                toast.success('Document removed from list');
            } else {
                // Server-side delete
                if (isStudent) {
                    await studentService.deleteMyDocument(deleteConfirm);
                } else {
                    const userId = student._id || student.id;
                    await studentService.deleteDocument(userId, deleteConfirm);
                }
                toast.success('Document deleted successfully');
                if (onUploadSuccess) onUploadSuccess();
            }
            setDeleteConfirm(null);
        } catch (error) {
            console.error('Delete failed:', error);
            toast.error('Failed to delete document');
            setDeleteConfirm(null);
        }
    };

    // Construct backend URL helper
    const getFullUrl = (url) => {
        if (!url || typeof url !== 'string') return '';
        if (url.startsWith('blob:')) return url; // Handle local preview URLs
        if (url.startsWith('http')) return url;
        const backendUrl = import.meta.env.VITE_API_URL?.replace('/api', '') ;
        // Remove leading slash from url if present to avoid double slash
        const cleanUrl = url.startsWith('/') ? url.slice(1) : url;
        return `${backendUrl}/${cleanUrl}`;
    };

    return (
        <div className="space-y-6">

            {/* 2. Upload Form - HIDE FOR STUDENTS */}
            {!isStudent && (
                <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
                    <h4 className="text-sm font-bold text-gray-800 mb-4 flex items-center gap-2">
                        <Upload className="w-4 h-4 text-blue-600" />
                        {isManualMode ? 'Add Document ' : 'Upload Document'}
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
                                        setDocName(e.target.value);
                                        if (docKey && e.target.value !== REQUIRED_STUDENT_DOCUMENTS.find(d => d.key === docKey)?.label) {
                                            setDocKey('');
                                        }
                                    }}
                                    placeholder="e.g. 10th Marksheet"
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
                                accept={docKey === 'photo' ? ".jpg,.jpeg,.png,.webp,.avif,.heic" : ".pdf,.jpg,.jpeg,.png,.webp"}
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
                                {uploadingDoc ? 'Saving...' : (isManualMode ? 'Add' : 'Upload')}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Missing Documents Inline Mapping */}
            {missingDocs.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6">
                    {missingDocs.map((doc) => {
                        // Hide Admission/Offer/Visa uploaders if the manual props are set to false
                        if (doc.key === 'admission_letter' && !showManualAdmission) return null;
                        if (doc.key === 'offer_letter' && !showManualOffer) return null;
                        if (doc.key === 'visa_letter' && !showManualVisa) return null;

                        if (isStudent && (doc.key === 'admission_letter' || doc.key === 'visa_letter')) {
                           return null;
                        }

                        return (
                            <div key={doc.key} className="border-b border-gray-100 pb-4">
                                <div className="flex items-center justify-between mb-2">
                                    <label className="text-[11px] font-bold text-gray-700 uppercase tracking-wider">
                                        {renderLabel(doc.label)}
                                    </label>
                                    {missingDocFiles[doc.key] && (
                                        <button 
                                            onClick={() => {
                                                setMissingDocFiles(prev => {
                                                    const updated = { ...prev };
                                                    delete updated[doc.key];
                                                    return updated;
                                                });
                                            }}
                                            className="text-red-400 hover:text-red-600 transition-colors"
                                            title="Clear Selection"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    )}
                                </div>
                                <div className="relative group">
                                    <label className={`flex flex-col items-center justify-center w-full min-h-[90px] border-2 rounded-xl transition-all cursor-pointer group ${uploadedKeys.includes(doc.key) ? 'border-indigo-100 bg-indigo-50/30' : 'border-dashed border-gray-200 bg-gray-50/30 hover:bg-gray-100/50 hover:border-blue-300'}`}>
                                        <div className="flex flex-col items-center justify-center py-4 text-center">
                                            {uploadingMissingDoc[doc.key] ? (
                                                <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                                            ) : uploadedKeys.includes(doc.key) ? (
                                                <div className="flex flex-col items-center gap-1 px-4">
                                                    <div className="w-8 h-8 bg-indigo-100 rounded-full flex items-center justify-center mb-1">
                                                        <CheckCircle2 className="w-5 h-5 text-indigo-600" />
                                                    </div>
                                                    <p className="text-[10px] font-black text-indigo-700 uppercase tracking-widest">
                                                        Verified / Uploaded
                                                    </p>
                                                    <p className="text-[9px] font-medium text-indigo-400 normal-case">
                                                        Update document anytime
                                                    </p>
                                                </div>
                                            ) : missingDocFiles[doc.key] ? (
                                                <div className="flex flex-col items-center gap-1 px-4">
                                                    <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                                                    <p className="text-[10px] font-bold text-gray-600 truncate max-w-[150px]">
                                                        {missingDocFiles[doc.key].name}
                                                    </p>
                                                </div>
                                            ) : (
                                                <>
                                                    <UploadCloud className="w-5 h-5 text-gray-400 group-hover:text-blue-500 transition-colors mb-1" />
                                                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest group-hover:text-blue-600 transition-colors">
                                                        Click to Upload
                                                    </p>
                                                </>
                                            )}
                                        </div>
                                        <input
                                            type="file"
                                            onChange={(e) => handleMissingDocFileSelect(doc.key, e)}
                                            accept={doc.key === 'photo' ? ".jpg,.jpeg,.png,.webp,.avif,.heic" : ".pdf,.jpg,.jpeg,.png,.webp"}
                                            className="hidden"
                                        />
                                    </label>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Academic Transcripts Section */}
            <div className="space-y-4 pt-6 border-t border-gray-100">
                <div className="flex items-center justify-between">
                    <div>
                        <h4 className="text-sm font-black text-indigo-700 uppercase tracking-widest flex items-center gap-2">
                            <FileText className="w-4 h-4" />
                            Academic Transcripts
                        </h4>
                        <p className="text-[10px] text-gray-400 font-bold uppercase mt-1">Add multiple years as needed</p>
                    </div>
                    <button 
                        onClick={addTranscriptRow}
                        className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-lg text-xs font-bold transition-all border border-gray-200 cursor-pointer"
                    >
                        + Add Year
                    </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                    {activeTranscriptRows.map((num) => (
                        <div key={num} className="border-b border-gray-100 pb-4">
                            <div className="flex items-center justify-between mb-2">
                                <label className="text-[11px] font-bold text-gray-700 uppercase tracking-wider">
                                    {renderLabel(`Transcript Year ${num}`)}
                                </label>
                                {num !== 1 && (
                                    <button 
                                        onClick={() => removeTranscriptRow(num)}
                                        className="text-red-400 hover:text-red-600 transition-colors"
                                        title="Remove Row"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </div>
                            <div className="relative group">
                                <label className={`flex flex-col items-center justify-center w-full min-h-[90px] border-2 rounded-xl transition-all cursor-pointer group ${uploadedKeys.includes(`transcript_year_${num}`) ? 'border-indigo-100 bg-indigo-50/30' : 'border-dashed border-gray-200 bg-gray-50/30 hover:bg-gray-100/50 hover:border-indigo-300'}`}>
                                    <div className="flex flex-col items-center justify-center py-4 text-center">
                                        {uploadingTranscripts[num] ? (
                                            <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />
                                        ) : uploadedKeys.includes(`transcript_year_${num}`) ? (
                                            <div className="flex flex-col items-center gap-1 px-4">
                                                <div className="w-8 h-8 bg-indigo-100 rounded-full flex items-center justify-center mb-1">
                                                    <CheckCircle2 className="w-5 h-5 text-indigo-600" />
                                                </div>
                                                <p className="text-[10px] font-black text-indigo-700 uppercase tracking-widest">
                                                    Verified / Uploaded
                                                </p>
                                                <p className="text-[9px] font-medium text-indigo-400 normal-case">
                                                    Update document anytime
                                                </p>
                                            </div>
                                        ) : transcriptFiles[num] ? (
                                            <div className="flex flex-col items-center gap-1 px-4">
                                                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                                                <p className="text-[10px] font-bold text-gray-600 truncate max-w-[150px]">
                                                    {transcriptFiles[num].name}
                                                </p>
                                            </div>
                                        ) : (
                                            <>
                                                <UploadCloud className="w-5 h-5 text-gray-400 group-hover:text-indigo-500 transition-colors mb-1" />
                                                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest group-hover:text-indigo-600 transition-colors">
                                                    Click to Upload
                                                </p>
                                            </>
                                        )}
                                    </div>
                                    <input
                                        type="file"
                                        onChange={(e) => handleTranscriptFileSelect(num, e)}
                                        accept=".pdf,.jpg,.jpeg,.png,.webp"
                                        className="hidden"
                                    />
                                </label>
                            </div>
                        </div>
                    ))}
                    
                    {activeTranscriptRows.length === 0 && (
                        <div className="py-8 text-center bg-gray-50/50 rounded-xl border border-dashed border-gray-200">
                             <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">All transcripts added or uploaded.</p>
                             <button onClick={addTranscriptRow} className="mt-2 text-indigo-600 font-black text-[10px] uppercase cursor-pointer hover:underline">+ Add More Fields</button>
                        </div>
                    )}
                </div>
            </div>

            {/* 3. Uploaded Documents List */}
            <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <p className="text-[11px] font-black uppercase tracking-[0.22em] text-blue-600">Uploaded Documents List</p>
                    <h4 className="mt-1 text-lg font-black text-gray-900">Uploaded Documents</h4>
                    <p className="mt-1 text-sm text-gray-500">All student documents are listed here for quick review, preview, and download.</p>
                </div>
                <div className="inline-flex items-center gap-2 self-start rounded-full border border-blue-100 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
                    <FileText className="h-3.5 w-3.5" />
                    {uploadedKeys.length} {uploadedKeys.length === 1 ? 'Document' : 'Documents'}
                </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {uploadedKeys.length > 0 ? (
                    uploadedKeys.flatMap((key, index) => {
                        let url, label, isRequired;

                        if (isManualMode) {
                            const doc = pendingDocs.find(d => (d.key || d.label) === key);
                            if (!doc) return [];
                            url = doc.previewUrl;
                            label = doc.label;
                            isRequired = REQUIRED_STUDENT_DOCUMENTS.some(d => d.key === doc.key);
                        } else {
                            const val = student.documents[key];
                            // Handle object format validation
                            if (val && typeof val === 'object' && val.documentUrl) {
                                url = val.documentUrl;
                            } else {
                                url = val;
                            }

                            label = REQUIRED_STUDENT_DOCUMENTS.find(d => d.key === key)?.label || key.replace(/([A-Z])/g, ' $1').trim();
                            isRequired = REQUIRED_STUDENT_DOCUMENTS.some(d => d.key === key);
                        }

                        if (!url) return [];
                        const fullUrl = getFullUrl(url);
                        const showRowDivider = index % 2 === 1 && index < uploadedKeys.length - 1;

                        const nodes = [
                            <div key={key} className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition-colors hover:border-gray-300">
                                <div className="flex items-start gap-4">
                                    <div className="flex min-w-0 items-start gap-4 overflow-hidden">
                                        <div className={`mt-0.5 flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl ${isRequired ? 'bg-blue-50 text-blue-600' : 'bg-gray-100 text-gray-600'}`}>
                                            <FileText className="w-5 h-5" />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <p className="text-base font-bold text-gray-900 truncate">{label}</p>
                                                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide ${isRequired ? 'bg-emerald-50 text-emerald-700 border border-emerald-100' : 'bg-gray-100 text-gray-500 border border-gray-200'}`}>
                                                    {isRequired ? <Shield className="w-3 h-3" /> : null}
                                                    {isRequired ? (isManualMode ? 'Ready to Upload' : 'Verified') : 'Optional'}
                                                </span>
                                            </div>
                                            <p className="mt-1 text-sm text-gray-500 truncate">
                                                Available for preview and download.
                                            </p>
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-4 flex w-full flex-col gap-2 border-t border-gray-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
                                        <a
                                            href={fullUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 sm:w-auto"
                                        >
                                            Open File
                                            <ExternalLink className="h-3.5 w-3.5" />
                                        </a>
                                        {!isManualMode && (
                                            <a href={fullUrl} download className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-50 sm:w-auto" title="Download">
                                                <Download className="w-3.5 h-3.5" />
                                                Download
                                            </a>
                                        )}
                                    </div>
                                    {(isAdmin || isCounsellor || isManualMode) && (
                                        <button onClick={() => setDeleteConfirm(key)} className="cursor-pointer inline-flex w-full items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 transition-colors hover:bg-red-50 hover:text-red-600 sm:w-auto" title="Delete">
                                            <Trash2 className="w-3.5 h-3.5" />
                                            Delete
                                        </button>
                                    )}
                                </div>
                            </div>
                        ];

                        if (showRowDivider) {
                            nodes.push(
                                <div
                                    key={`${key}-divider`}
                                    className="col-span-1 hidden xl:block xl:col-span-2"
                                >
                                    <div className="border-t border-dashed border-gray-300" />
                                </div>
                            );
                        }

                        return nodes;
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

export default StudentDocumentUpload;
