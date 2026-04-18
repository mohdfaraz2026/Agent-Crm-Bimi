import React, { useState, useEffect } from 'react';
import { 
    Layers, Calendar, Clock, CheckCircle2, AlertCircle, Zap, Timer, 
    ChevronRight, History, Search, FileText, Image, Briefcase, Plus, Trash2, ExternalLink, Info
} from 'lucide-react';
import apiClient from '../../services/apiClient';
import { toast } from 'react-hot-toast';
import BimiEditor from '../common/BimiEditor';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '../ui/alert-dialog';
import {
    Dialog,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '../ui/dialog';

const ChunkManager = ({ chunks, onSchedule, loading }) => {
    const [chunkSettings, setChunkSettings] = useState([]);
    const [intervalMinutes, setIntervalMinutes] = useState(60); // Now used as a base for auto-gap
    const [emailInterval, setEmailInterval] = useState(5); // Default to 5 seconds
    const [startTime, setStartTime] = useState('');
    const [validationAlert, setValidationAlert] = useState(null);
    const [pickerModal, setPickerModal] = useState({ open: false, index: null, date: '', hours: '', minutes: '', ampm: '' });
    
    // New states for templates and attachments
    const [templates, setTemplates] = useState([]);
    const [mailSignatures, setMailSignatures] = useState([]);
    const [allBrochures, setAllBrochures] = useState([]);
    const [allCommissions, setAllCommissions] = useState([]);
    const [allLeaflets, setAllLeaflets] = useState([]);
    const [fetchingData, setFetchingData] = useState(false);
    const [attachmentModal, setAttachmentModal] = useState({ open: false, type: '', search: '' });

    const showAlert = (title, message) => {
        setValidationAlert({ title, message });
    };

    const defaultTemplate = `<h3>Hello [AgentName],</h3>\n<p>We are pleased to share the latest updates regarding the universities assigned to your agency. Below is the list of universities with their respective details attached for your reference:</p>\n\n[UniversityDetails]\n\n<p>Please find the Brochures, Commissions, and Leaflets attached to this email.</p>\n<p>Best Regards,<br/><b>Britannica Overseas Team</b></p>`;

    const [globalSettings, setGlobalSettings] = useState({
        includeBrochure: true,
        includeCommission: true,
        includeLeaflet: true,
        emailSubject: '',
        emailBody: defaultTemplate,
        repeatDays: 0,
        mailSignature: '',
        brochures: [],
        commissions: [],
        leaflets: [],
        customAttachments: []
    });

    useEffect(() => {
        setChunkSettings(
            chunks.map(chunk => ({
                ...chunk,
                scheduledTime: '',
                selected: true
            }))
        );
        fetchInitialData();
    }, [chunks]);

    const fetchInitialData = async () => {
        setFetchingData(true);
        try {
            const [tplRes, sigRes, brochureRes, leafletRes, commissionRes] = await Promise.all([
                apiClient.get('/mail/templates'),
                apiClient.get('/mail-signatures'),
                apiClient.get('/brochures/all-documents'),
                apiClient.get('/leaflets'),
                apiClient.get('/commission-documents')
            ]);

            if (tplRes.data.success) setTemplates(tplRes.data.data);
            if (sigRes.data.success) setMailSignatures(sigRes.data.data.filter(s => s.isActive));
            if (brochureRes.data.success) setAllBrochures(brochureRes.data.data);
            if (leafletRes.data.success) setAllLeaflets(leafletRes.data.data);
            if (commissionRes.data.success) setAllCommissions(commissionRes.data.data);
        } catch (error) {
            console.error("Error fetching scheduler data:", error);
            toast.error("Failed to load templates, signatures, or attachments");
        } finally {
            setFetchingData(false);
        }
    };

    const handleTemplateSelect = (templateId) => {
        const template = templates.find(t => t._id === templateId);
        if (template) {
            setGlobalSettings(prev => ({
                ...prev,
                emailSubject: template.subject || template.name,
                emailBody: template.content
            }));
            toast.success(`Template "${template.name}" applied`);
        }
    };

    const toggleAttachment = (type, id) => {
        setGlobalSettings(prev => {
            const current = prev[type] || [];
            const exists = current.includes(id);
            return {
                ...prev,
                [type]: exists ? current.filter(item => item !== id) : [...current, id]
            };
        });
    };

    const handleToggleSelect = (index) => {
        const newSettings = [...chunkSettings];
        newSettings[index].selected = !newSettings[index].selected;
        setChunkSettings(newSettings);
    };

    const handleTimeChange = (index, value) => {
        const newSettings = [...chunkSettings];
        newSettings[index].scheduledTime = value;
        setChunkSettings(newSettings);
    };

    const handleGlobalChange = (e) => {
        const { name, value, type, checked } = e.target;
        setGlobalSettings(prev => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value
        }));
    };

    const openPicker = (index) => {
        const current = chunkSettings[index].scheduledTime;
        let d = '', h = '', m = '', p = '';
        
        if (current) {
            const dt = new Date(current);
            const year = dt.getFullYear();
            const month = String(dt.getMonth() + 1).padStart(2, '0');
            const day = String(dt.getDate()).padStart(2, '0');
            d = `${year}-${month}-${day}`;
            let rawH = dt.getHours();
            p = rawH >= 12 ? 'PM' : 'AM';
            rawH = rawH % 12 || 12;
            h = String(rawH).padStart(2, '0');
            m = String(dt.getMinutes()).padStart(2, '0');
        }

        setPickerModal({ open: true, index, date: d, hours: h, minutes: m, ampm: p });
    };

    const savePicker = () => {
        const { index, date, hours, minutes, ampm } = pickerModal;
        if (!date || !hours || !minutes || !ampm) {
            showAlert('Incomplete Time', 'Please select all date and time parts to ensure accurate scheduling.');
            return;
        }

        let h = parseInt(hours);
        if (ampm === 'PM' && h < 12) h += 12;
        if (ampm === 'AM' && h === 12) h = 0;

        // Parse local components to create a Date object in the browser's local timezone
        const [year, month, day] = date.split('-').map(Number);
        const selectedTime = new Date(year, month - 1, day, h, parseInt(minutes));
        const now = new Date();

        if (selectedTime < now) {
            showAlert('Past Date Error', 'Cannot schedule a group in the past. Please select a future date and time.');
            return;
        }

        handleTimeChange(index, selectedTime.toISOString());
        setPickerModal({ ...pickerModal, open: false });
    };

    const applyAutoSchedule = () => {
        if (!startTime) {
            showAlert('Timeline Required', 'Please select a starting time first to auto-schedule the campaign.');
            return;
        }

        const start = new Date(startTime);
        const now = new Date();

        if (start < now) {
            showAlert('Past Date Error', 'The starting time cannot be in the past. Please select a future date and time.');
            return;
        }

        const newSettings = [...chunkSettings];
        let currentGroupStartTime = new Date(start);
        
        newSettings.forEach((chunk, i) => {
            if (chunk.selected) {
                // Set the start time for the current chunk
                newSettings[i].scheduledTime = currentGroupStartTime.toISOString();
                
                // Calculate when this chunk will finish
                // Formula: (NumEmails - 1) * Interval
                const emailsInChunk = chunk.agents.length;
                const chunkDurationSeconds = (emailsInChunk - 1) * (parseInt(emailInterval) || 0);
                
                // Next chunk starts 1 hour after this chunk finishes
                const nextChunkStart = new Date(currentGroupStartTime.getTime() + (chunkDurationSeconds * 1000) + (60 * 60 * 1000));
                currentGroupStartTime = nextChunkStart;
            }
        });
        
        setChunkSettings(newSettings);
        toast.success("Delivery timeline applied successfully!");
    };

    const handleFileAttach = (file) => {
        setGlobalSettings(prev => ({
            ...prev,
            customAttachments: [...prev.customAttachments, file]
        }));
    };

    const handleScheduleAll = () => {
        const selectedToSchedule = chunkSettings.filter(c => c.selected);
        
        if (selectedToSchedule.length === 0) {
            showAlert('No Groups Selected', 'Please select at least one group to schedule before proceeding.');
            return;
        }

        const incomplete = selectedToSchedule.some(c => !c.scheduledTime);
        if (incomplete) {
            showAlert('Missing Schedule Times', 'Please set scheduling times for all selected groups to ensure timely delivery.');
            return;
        }

        const now = new Date();
        const pastSchedule = selectedToSchedule.find(c => new Date(c.scheduledTime) < now);
        if (pastSchedule) {
            showAlert('Past Date Error', `Group ${pastSchedule.chunkNumber} is scheduled for a past time. All schedules must be in the future.`);
            return;
        }

        if (!globalSettings.emailSubject) {
            showAlert('Subject Required', 'Please enter an email subject for this campaign.');
            return;
        }

        onSchedule({
            chunks: selectedToSchedule,
            ...globalSettings,
            repeatDays: parseInt(globalSettings.repeatDays) || 0,
            emailInterval: parseInt(emailInterval) || 0,
            emailBody: globalSettings.emailBody || defaultTemplate
        });
    };

    const totalRecipients = chunks.reduce((acc, curr) => acc + curr.agents.length, 0);

    if (chunks.length === 0) return null;

    return (
        <div className="space-y-6">
            {/* Balanced Campaign Analysis Section */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="bg-gray-50/50 px-6 py-4 border-b border-gray-200 flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                        <Zap className="w-5 h-5 text-indigo-600" />
                        <h2 className="text-base font-bold text-gray-900 uppercase tracking-tight">Campaign Strategy</h2>
                    </div>
                </div>

                <div className="p-6">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                        <div className="lg:col-span-8">
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
                                <div className="bg-white border border-gray-100 p-4 rounded-xl shadow-sm">
                                    <span className="block text-[10px] font-black text-gray-400 uppercase mb-2">Recipients</span>
                                    <span className="text-xl font-bold text-gray-900">{totalRecipients}</span>
                                </div>
                                <div className="bg-white border border-gray-100 p-4 rounded-xl shadow-sm">
                                    <span className="block text-[10px] font-black text-gray-400 uppercase mb-2">Chunks</span>
                                    <span className="text-xl font-bold text-gray-900">{chunks.length}</span>
                                </div>
                                <div className="bg-amber-50/30 border border-amber-100 p-4 rounded-xl shadow-sm">
                                    <span className="block text-[10px] font-black text-amber-600 uppercase mb-2">Batch Gap</span>
                                    <span className="text-xl font-bold text-amber-700">1 Hour</span>
                                </div>
                                <div className="bg-indigo-50/30 border border-indigo-100 p-4 rounded-xl shadow-sm">
                                    <label className="block text-[10px] font-black text-indigo-600 uppercase mb-2">Email Delay</label>
                                    <div className="flex items-center space-x-2">
                                        <input 
                                            type="number" 
                                            value={emailInterval}
                                            onChange={(e) => setEmailInterval(e.target.value)}
                                            min="1"
                                            className="w-14 border border-indigo-200 rounded-lg px-2 py-1 text-sm font-bold text-indigo-900 focus:ring-2 focus:ring-indigo-500 outline-none shadow-inner"
                                        />
                                        <span className="text-xs font-bold text-indigo-900/60 uppercase">Sec</span>
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-start space-x-3 bg-gray-50 p-4 rounded-xl border border-gray-200">
                                <AlertCircle className="w-5 h-5 text-gray-400 shrink-0" />
                                <div className="text-sm text-gray-600 font-medium">
                                    Emails will be sent with a <span className="text-indigo-600 font-bold">{emailInterval}s delay</span>. 
                                    A <span className="text-amber-600 font-bold">1-hour automated gap</span> will be added between chunks for better delivery success.
                                </div>
                            </div>
                        </div>

                        <div className="lg:col-span-4 bg-gray-50/50 p-6 rounded-2xl border border-gray-100 shadow-inner space-y-5">
                            <div className="space-y-2">
                                <label className="text-[10px] font-black text-gray-500 uppercase flex items-center gap-2 tracking-widest ml-1">
                                    <Calendar size={14} className="text-indigo-500" />
                                    Starting Date
                                </label>
                                <input
                                    type="datetime-local"
                                    value={startTime}
                                    onChange={(e) => setStartTime(e.target.value)}
                                    min={new Date().toISOString().slice(0, 16)}
                                    className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-bold text-gray-900 focus:ring-2 focus:ring-indigo-500 transition-all outline-none"
                                />
                            </div>

                            <button
                                onClick={applyAutoSchedule}
                                className="w-full bg-indigo-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-indigo-700 transition-all flex items-center justify-center text-sm shadow-md shadow-indigo-100"
                            >
                                <History className="w-4 h-4 mr-2" />
                                Apply Timeline
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {/* Chunks List */}
            <div className="bg-white rounded-xl p-4 sm:p-6 shadow-sm border border-gray-200 overflow-visible">
                <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center space-x-2">
                        <Layers className="w-5 h-5 text-indigo-600" />
                        <h2 className="text-lg font-bold text-gray-900">Campaign Groups ({chunks.length})</h2>
                    </div>
                </div>

                <div className="space-y-3">
                    {chunkSettings.map((chunk, index) => (
                        <div key={index} className={`flex flex-wrap items-center justify-between p-4 rounded-lg border transition-all gap-4 ${
                            chunk.selected ? 'bg-gray-50 border-gray-300' : 'bg-white border-gray-100 opacity-60'
                        }`}>
                            <div className="flex items-center space-x-4">
                                <input
                                    type="checkbox"
                                    checked={chunk.selected}
                                    onChange={() => handleToggleSelect(index)}
                                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-gray-300"
                                />
                                <div className={`border w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
                                    chunk.selected ? 'bg-white border-gray-300 text-gray-600' : 'bg-gray-50 border-gray-200 text-gray-300'
                                }`}>
                                    {chunk.chunkNumber}
                                </div>
                                <div>
                                    <div className="font-bold text-gray-900 text-sm">Group {chunk.chunkNumber}</div>
                                    <div className="text-xs text-gray-500">{chunk.agents.length} Recipients</div>
                                </div>
                            </div>

                            <div 
                                onClick={() => chunk.selected && openPicker(index)}
                                className={`w-full sm:w-auto flex items-center space-x-3 px-4 py-2 rounded-lg border transition-all cursor-pointer sm:min-w-[220px] ${
                                    chunk.selected 
                                    ? 'bg-white border-gray-300 hover:border-indigo-400 shadow-sm' 
                                    : 'bg-gray-50 border-gray-100 cursor-not-allowed'
                                }`}
                            >
                                <Clock className={`w-4 h-4 ${chunk.selected ? 'text-indigo-500' : 'text-gray-300'}`} />
                                <div className="flex flex-col">
                                    <span className="text-[10px] font-bold text-gray-400 uppercase leading-none mb-1">Scheduled Time</span>
                                    <span className={`text-sm font-bold ${chunk.scheduledTime ? 'text-gray-900' : 'text-gray-300'}`}>
                                        {chunk.scheduledTime 
                                            ? new Date(chunk.scheduledTime).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) 
                                            : 'Select Date & Time'}
                                    </span>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Email & Template Settings */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left Column: Metadata & Attachments */}
                <div className="lg:col-span-5 space-y-6">
                    <div className="bg-white rounded-xl p-4 sm:p-6 shadow-sm border border-gray-200">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-base font-bold text-gray-900">Email Metadata</h3>
                            <div className="flex items-center space-x-1">
                                <History className="w-3 h-3 text-gray-400" />
                                <span className="text-[10px] font-bold text-gray-400 uppercase">Config</span>
                            </div>
                        </div>
                        
                        <div className="space-y-4">
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1 ml-1">Select Template</label>
                                <div className="relative">
                                    <select
                                        onChange={(e) => handleTemplateSelect(e.target.value)}
                                        className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-medium bg-gray-50 appearance-none focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                                    >
                                        <option value="">-- Choose a Saved Template --</option>
                                        {templates.map(t => (
                                            <option key={t._id} value={t._id}>{t.name}</option>
                                        ))}
                                    </select>
                                    <ChevronRight className="w-4 h-4 text-gray-400 absolute right-3 top-3 rotate-90" />
                                </div>
                            </div>
                            
                            {/* Signature Selection */}
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1 ml-1">Select Mail Signature</label>
                                <div className="relative">
                                    <select
                                        name="mailSignature"
                                        value={globalSettings.mailSignature}
                                        onChange={handleGlobalChange}
                                        className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-medium bg-gray-50 appearance-none focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                                    >
                                        <option value="">-- No Signature / Default --</option>
                                        {mailSignatures.map(sig => (
                                            <option key={sig._id} value={sig._id}>{sig.name}</option>
                                        ))}
                                    </select>
                                    <ChevronRight className="w-4 h-4 text-gray-400 absolute right-3 top-3 rotate-90" />
                                </div>
                            </div>

                            {/* Subject */}
                            <div>
                                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1 ml-1">Email Subject</label>
                                <input
                                    type="text"
                                    name="emailSubject"
                                    value={globalSettings.emailSubject}
                                    onChange={handleGlobalChange}
                                    className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-bold placeholder:font-normal focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                                    placeholder="Enter subject..."
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1 ml-1">Repeat (Days)</label>
                                    <div className="relative">
                                        <input
                                            type="number"
                                            name="repeatDays"
                                            value={globalSettings.repeatDays}
                                            onChange={handleGlobalChange}
                                            className="w-full border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-bold focus:ring-2 focus:ring-indigo-500 outline-none transition-all"
                                            placeholder="0 = No repeat"
                                        />
                                        <Timer className="w-4 h-4 text-gray-300 absolute right-3 top-3" />
                                    </div>
                                </div>
                                <div className="flex items-end pb-1 px-1">
                                    <p className="text-[10px] text-gray-400 font-medium italic">Auto-reschedules the campaign after completion.</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Manual Attachments Selection */}
                    <div className="bg-white rounded-xl p-4 sm:p-6 shadow-sm border border-gray-200">
                        <div className="flex items-center justify-between mb-4 pb-2 border-b border-gray-100">
                            <h3 className="text-base font-bold text-gray-900">Attachments</h3>
                            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Shared Documents</span>
                        </div>

                        <div className="space-y-6">
                            {/* Brochure Picker */}
                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Brochures</h4>
                                    <button 
                                        onClick={() => setAttachmentModal({ open: true, type: 'brochures', search: '' })}
                                        className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 px-2 py-1 rounded transition-colors"
                                    >
                                        Select More
                                    </button>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {globalSettings.brochures.length === 0 ? (
                                        <span className="text-[11px] text-gray-400 font-medium italic px-1">No brochures selected yet.</span>
                                    ) : (
                                        globalSettings.brochures.map(id => {
                                            const doc = allBrochures.find(b => b._id === id);
                                            return (
                                                <div key={id} className="flex items-center bg-gray-50 border border-gray-200 rounded-lg py-1.5 px-3 group transition-all hover:border-gray-300">
                                                    <FileText className="w-3.5 h-3.5 mr-2 text-gray-400" />
                                                    <span className="text-[11px] font-bold text-gray-700 max-w-[180px] truncate">{doc?.title || id}</span>
                                                    <button onClick={() => toggleAttachment('brochures', id)} className="ml-2 text-gray-300 hover:text-red-500 transition-colors">
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>

                            {/* Leaflet Picker */}
                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Leaflets</h4>
                                    <button 
                                        onClick={() => setAttachmentModal({ open: true, type: 'leaflets', search: '' })}
                                        className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 px-2 py-1 rounded transition-colors"
                                    >
                                        Select More
                                    </button>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {globalSettings.leaflets.length === 0 ? (
                                        <span className="text-[11px] text-gray-400 font-medium italic px-1">No leaflets selected yet.</span>
                                    ) : (
                                        globalSettings.leaflets.map(id => {
                                            const doc = allLeaflets.find(l => l._id === id);
                                            return (
                                                <div key={id} className="flex items-center bg-gray-50 border border-gray-200 rounded-lg py-1.5 px-3 group transition-all hover:border-gray-300">
                                                    <Image className="w-3.5 h-3.5 mr-2 text-gray-400" />
                                                    <span className="text-[11px] font-bold text-gray-700 max-w-[180px] truncate">{doc?.name || id}</span>
                                                    <button onClick={() => toggleAttachment('leaflets', id)} className="ml-2 text-gray-300 hover:text-red-500 transition-colors">
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>

                            {/* Commission Picker */}
                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Commission Sheets</h4>
                                    <button 
                                        onClick={() => setAttachmentModal({ open: true, type: 'commissions', search: '' })}
                                        className="text-[11px] font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 px-2 py-1 rounded transition-colors"
                                    >
                                        Select More
                                    </button>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {globalSettings.commissions.length === 0 ? (
                                        <span className="text-[11px] text-gray-400 font-medium italic px-1">No sheets selected yet.</span>
                                    ) : (
                                        globalSettings.commissions.map(id => {
                                            const doc = allCommissions.find(c => c._id === id);
                                            return (
                                                <div key={id} className="flex items-center bg-gray-50 border border-gray-200 rounded-lg py-1.5 px-3 group transition-all hover:border-gray-300">
                                                    <Briefcase className="w-3.5 h-3.5 mr-2 text-gray-400" />
                                                    <span className="text-[11px] font-bold text-gray-700 max-w-[180px] truncate">{doc?.name || id}</span>
                                                    <button onClick={() => toggleAttachment('commissions', id)} className="ml-2 text-gray-300 hover:text-red-500 transition-colors">
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Right Column: Email Body & Preview */}
                <div className="lg:col-span-7">
                    <div className="bg-white rounded-xl p-4 sm:p-6 shadow-sm border border-gray-200 h-full flex flex-col">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
                            <div className="flex items-center space-x-2">
                                <FileText className="w-5 h-5 text-indigo-600" />
                                <h3 className="text-base font-bold text-gray-900">Compose Email Message</h3>
                            </div>
                            <span className="text-[10px] text-indigo-600 font-bold bg-indigo-50 px-2 py-0.5 rounded uppercase">Rich HTML Content</span>
                        </div>
                        
                        <div className="flex-1 min-h-[320px] sm:min-h-[400px] border border-gray-200 rounded-xl overflow-hidden bg-gray-50/30">
                            <BimiEditor
                                value={globalSettings.emailBody || defaultTemplate}
                                onChange={(val) => setGlobalSettings(prev => ({ ...prev, emailBody: val }))}
                                placeholder="Write your message here..."
                                className="h-full border-none shadow-none"
                                onFileAttach={handleFileAttach}
                            />
                        </div>

                        {/* <div className="mt-4 p-4 bg-gray-50 rounded-xl border border-gray-200">
                            <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3 flex items-center">
                                <Zap className="w-3 h-3 mr-1.5 text-indigo-500" /> 
                                Available Smart Placeholders
                            </h4>
                            <div className="flex flex-wrap gap-2">
                                <div className="group relative">
                                    <span className="text-[10px] bg-white text-indigo-600 px-2.5 py-1.5 rounded-lg border border-indigo-100 font-mono font-bold cursor-help shadow-sm">[AgentName]</span>
                                    <div className="absolute bottom-full left-0 mb-2 hidden group-hover:block w-48 p-2 bg-gray-900 text-white text-[9px] rounded shadow-xl z-50">Replaced with the recipient agent's full name.</div>
                                </div>
                                <div className="group relative">
                                    <span className="text-[10px] bg-white text-indigo-600 px-2.5 py-1.5 rounded-lg border border-indigo-100 font-mono font-bold cursor-help shadow-sm">[UniversityDetails]</span>
                                    <div className="absolute bottom-full left-0 mb-2 hidden group-hover:block w-48 p-2 bg-gray-900 text-white text-[9px] rounded shadow-xl z-50">Replaced with the grid of selected leaflets and documents.</div>
                                </div>
                            </div>
                        </div> */}
                    </div>
                </div>
            </div>

            <div className="flex justify-end pt-4">
                <button
                    onClick={handleScheduleAll}
                    disabled={loading || !globalSettings.emailSubject}
                    className="w-full sm:w-auto flex items-center justify-center px-8 py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-all font-bold text-base disabled:opacity-50"
                >
                    {loading ? <Clock className="w-5 h-5 animate-spin mr-2" /> : <CheckCircle2 className="w-5 h-5 mr-2" />}
                    Confirm & Schedule All
                </button>
            </div>
            
            <AlertDialog open={!!validationAlert} onOpenChange={() => setValidationAlert(null)}>
                <AlertDialogContent className="bg-white border-none shadow-2xl rounded-2xl p-0 overflow-hidden max-w-sm w-[95vw] sm:w-full">
                    <div className="h-1.5 w-full bg-indigo-500" />
                    <div className="p-6">
                        <AlertDialogHeader>
                            <div className="flex items-center gap-3 mb-3">
                                <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
                                    <AlertCircle size={20} />
                                </div>
                                <AlertDialogTitle className="text-lg font-bold text-gray-900 leading-tight">
                                    {validationAlert?.title}
                                </AlertDialogTitle>
                            </div>
                            <AlertDialogDescription className="text-gray-500 text-sm leading-relaxed">
                                {validationAlert?.message}
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter className="mt-6">
                            <AlertDialogAction
                                onClick={() => setValidationAlert(null)}
                                className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition-all shadow-lg shadow-indigo-100 cursor-pointer text-center"
                            >
                                Got it
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </div>
                </AlertDialogContent>
            </AlertDialog>

            {/* Premium Date Time Picker Modal */}
            <Dialog open={pickerModal.open} onOpenChange={(open) => setPickerModal({ ...pickerModal, open })}>
                <DialogContent className="bg-white border-none shadow-2xl rounded-2xl p-0 overflow-hidden max-w-md w-[95vw] sm:w-full">
                    <div className="bg-indigo-600 p-6 text-white">
                        <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center space-x-2">
                                <Calendar className="w-5 h-5 text-indigo-200" />
                                <h3 style={{color: "white"}} className="text-lg font-bold text-white">Set Schedule Time</h3>
                            </div>
                            <span className="text-[10px] font-black uppercase tracking-widest bg-white/20 px-2 py-0.5 rounded">Group {pickerModal.index + 1}</span>
                        </div>
                        <p className="text-indigo-100 text-xs font-medium">Configure the exact delivery timeline for this group.</p>
                    </div>

                    <div className="p-6 space-y-6">
                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Select Delivery Date</label>
                            <input 
                                type="date" 
                                value={pickerModal.date}
                                onChange={(e) => setPickerModal({ ...pickerModal, date: e.target.value })}
                                min={new Date().toISOString().split('T')[0]}
                                className="w-full p-3 border border-gray-200 rounded-xl bg-gray-50 text-sm font-bold focus:ring-2 focus:ring-indigo-500"
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Select Delivery Time</label>
                            <div className="grid grid-cols-3 gap-3">
                                <div className="space-y-1">
                                    <span className="text-[9px] text-gray-400 font-bold ml-1">HOURS</span>
                                    <select 
                                        value={pickerModal.hours}
                                        onChange={(e) => setPickerModal({ ...pickerModal, hours: e.target.value })}
                                        className="w-full p-3 border border-gray-200 rounded-xl bg-gray-50 text-sm font-bold"
                                    >
                                        <option value="">Select</option>
                                        {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0')).map(h => (
                                            <option key={h} value={h}>{h}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-[9px] text-gray-400 font-bold ml-1">MINUTES</span>
                                    <select 
                                        value={pickerModal.minutes}
                                        onChange={(e) => setPickerModal({ ...pickerModal, minutes: e.target.value })}
                                        className="w-full p-3 border border-gray-200 rounded-xl bg-gray-50 text-sm font-bold"
                                    >
                                        <option value="">Select</option>
                                        {Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0')).map(m => (
                                            <option key={m} value={m}>{m}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="space-y-1">
                                    <span className="text-[9px] text-gray-400 font-bold ml-1">PERIOD</span>
                                    <select 
                                        value={pickerModal.ampm}
                                        onChange={(e) => setPickerModal({ ...pickerModal, ampm: e.target.value })}
                                        className="w-full p-3 border border-gray-200 rounded-xl bg-gray-50 text-sm font-bold"
                                    >
                                        <option value="">Select</option>
                                        <option value="AM">AM</option>
                                        <option value="PM">PM</option>
                                    </select>
                                </div>
                            </div>
                        </div>

                        <div className="bg-indigo-50 p-4 rounded-xl border border-indigo-100 flex items-center justify-between">
                            <div className="flex items-center space-x-2">
                                <Timer className="w-4 h-4 text-indigo-600" />
                                <span className="text-xs font-bold text-gray-600">Selected Schedule:</span>
                            </div>
                            <span className="text-sm font-black text-indigo-700">
                                {pickerModal.date ? `${pickerModal.date} ${pickerModal.hours}:${pickerModal.minutes} ${pickerModal.ampm}` : '---'}
                            </span>
                        </div>
                    </div>

                    <DialogFooter className="p-6 pt-0 gap-3">
                        <button 
                            onClick={() => setPickerModal({ ...pickerModal, open: false })}
                            className="flex-1 py-3 border border-gray-200 rounded-xl text-gray-500 font-bold hover:bg-gray-50 transition-colors text-sm"
                        >
                            Cancel
                        </button>
                        <button 
                            onClick={savePicker}
                            className="flex-1 py-3 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-100 text-sm"
                        >
                            Update Time
                        </button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            {/* Attachment Picker Modal */}
            <Dialog open={attachmentModal.open} onOpenChange={(open) => setAttachmentModal({ ...attachmentModal, open })}>
                <DialogContent className="bg-white border-none shadow-2xl rounded-2xl p-0 overflow-hidden max-w-2xl w-[95vw] sm:w-full">
                    <div className="p-4 sm:p-6 border-b border-gray-100 bg-gray-50">
                        <div className="flex items-center justify-between gap-2 mb-4">
                            <h3 className="text-lg font-bold text-gray-900 uppercase tracking-wide">
                                {attachmentModal.type === 'brochures' ? 'Brochures' : 
                                 attachmentModal.type === 'leaflets' ? 'Leaflets' : 'Commission Sheets'}
                            </h3>
                            <button 
                                onClick={() => setAttachmentModal({ ...attachmentModal, open: false })}
                                className="p-2 border border-gray-200 rounded-xl hover:bg-gray-100 transition-colors"
                            >
                                <AlertCircle className="w-5 h-5 text-gray-400 rotate-45" />
                            </button>
                        </div>
                        
                        <div className="relative">
                            <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
                            <input 
                                type="text"
                                placeholder={`Search ${attachmentModal.type}...`}
                                value={attachmentModal.search}
                                onChange={(e) => setAttachmentModal({ ...attachmentModal, search: e.target.value })}
                                className="w-full bg-white border border-gray-200 rounded-xl pl-10 pr-4 py-2 text-sm text-gray-900 placeholder:text-gray-400 outline-none focus:ring-2 focus:ring-indigo-500 transition-all font-medium"
                            />
                        </div>
                    </div>

                    <div className="p-4 sm:p-6">
                        <div className="max-h-[350px] overflow-y-auto space-y-2 pr-2 custom-scrollbar">
                            {(attachmentModal.type === 'brochures' ? allBrochures : 
                              attachmentModal.type === 'leaflets' ? allLeaflets : allCommissions)
                                .filter(item => {
                                    const name = item.title || item.name || '';
                                    return name.toLowerCase().includes(attachmentModal.search.toLowerCase());
                                })
                                .map(item => {
                                    const isSelected = globalSettings[attachmentModal.type]?.includes(item._id);
                                    return (
                                        <div 
                                            key={item._id}
                                            onClick={() => toggleAttachment(attachmentModal.type, item._id)}
                                            className={`flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer ${
                                                isSelected 
                                                ? 'bg-indigo-50 border-indigo-200 shadow-sm' 
                                                : 'bg-white border-gray-100 hover:border-gray-200'
                                            }`}
                                        >
                                            <div className="flex items-center space-x-3">
                                                <div className={`p-2 rounded-lg ${
                                                    isSelected ? 'bg-indigo-600 text-white' : 'bg-gray-50 text-gray-400'
                                                }`}>
                                                    {attachmentModal.type === 'brochures' ? <FileText className="w-4 h-4" /> : 
                                                     attachmentModal.type === 'leaflets' ? <Image className="w-4 h-4" /> : <Briefcase className="w-4 h-4" />}
                                                </div>
                                                <div>
                                                    <div className={`text-sm font-bold ${isSelected ? 'text-indigo-900' : 'text-gray-700'}`}>
                                                        {item.title || item.name}
                                                    </div>
                                                    <div className="text-xs text-gray-400 font-medium tracking-tight">
                                                        ID: {item._id} • {item.document_type || 'General'}
                                                    </div>
                                                </div>
                                            </div>
                                            {isSelected ? (
                                                <CheckCircle2 className="w-5 h-5 text-indigo-600" />
                                            ) : (
                                                <div className="w-5 h-5 border-2 border-gray-200 rounded-full" />
                                            )}
                                        </div>
                                    );
                                })}
                            
                            {/* Empty State */}
                            {((attachmentModal.type === 'brochures' ? allBrochures : 
                               attachmentModal.type === 'leaflets' ? allLeaflets : allCommissions)
                                .filter(item => {
                                    const name = item.title || item.name || '';
                                    return name.toLowerCase().includes(attachmentModal.search.toLowerCase());
                                }).length === 0) && (
                                <div className="py-12 text-center">
                                    <Search className="w-8 h-8 text-gray-200 mx-auto mb-2" />
                                    <p className="text-gray-400 text-sm font-medium">No {attachmentModal.type} found matching your search.</p>
                                </div>
                            )}
                        </div>
                    </div>

                    <DialogFooter className="p-4 sm:p-6 pt-2 border-t border-gray-50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="text-xs font-bold text-gray-400 uppercase tracking-widest">
                            {globalSettings[attachmentModal.type]?.length || 0} Selection(s)
                        </div>
                        <button 
                            onClick={() => setAttachmentModal({ ...attachmentModal, open: false })}
                            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gray-900 text-white font-bold hover:bg-black transition-all shadow-lg shadow-gray-100 text-sm"
                        >
                            Confirm & Close
                        </button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {fetchingData && (
                <div className="fixed inset-0 bg-white/60 backdrop-blur-sm z-50 flex items-center justify-center">
                    <div className="bg-white p-6 rounded-2xl shadow-2xl border border-gray-100 flex flex-col items-center">
                        <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mb-4" />
                        <p className="text-sm font-bold text-gray-700">Loading your assets...</p>
                        <p className="text-xs text-gray-400 mt-1 uppercase tracking-widest font-bold">Templates & Attachments</p>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ChunkManager;
