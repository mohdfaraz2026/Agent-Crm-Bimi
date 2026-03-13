import React, { useState, useEffect } from 'react';
import { Layers, Calendar, Clock, CheckCircle2, AlertCircle, Zap, Timer, ChevronRight, History } from 'lucide-react';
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
    const [intervalMinutes, setIntervalMinutes] = useState(5);
    const [startTime, setStartTime] = useState('');
    const [validationAlert, setValidationAlert] = useState(null);
    const [pickerModal, setPickerModal] = useState({ open: false, index: null, date: '', hours: '', minutes: '', ampm: '' });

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
        repeatDays: 0
    });

    useEffect(() => {
        setChunkSettings(
            chunks.map(chunk => ({
                ...chunk,
                scheduledTime: '',
                selected: true
            }))
        );
    }, [chunks]);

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
            d = dt.toISOString().split('T')[0];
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
            toast.error("Please select all date and time parts.");
            return;
        }

        let h = parseInt(hours);
        if (ampm === 'PM' && h < 12) h += 12;
        if (ampm === 'AM' && h === 12) h = 0;

        const scheduledTime = `${date}T${String(h).padStart(2, '0')}:${minutes}`;
        handleTimeChange(index, scheduledTime);
        setPickerModal({ ...pickerModal, open: false });
    };

    const applyAutoSchedule = () => {
        if (!startTime) {
            showAlert('Timeline Required', 'Please select a starting time first to auto-schedule the campaign.');
            return;
        }

        const start = new Date(startTime);
        const selectedChunks = chunkSettings.filter(c => c.selected);
        
        const newSettings = [...chunkSettings];
        let selectedIndex = 0;
        
        newSettings.forEach((chunk, i) => {
            if (chunk.selected) {
                const chunkTime = new Date(start.getTime() + selectedIndex * intervalMinutes * 60000);
                const year = chunkTime.getFullYear();
                const month = String(chunkTime.getMonth() + 1).padStart(2, '0');
                const day = String(chunkTime.getDate()).padStart(2, '0');
                const hours = String(chunkTime.getHours()).padStart(2, '0');
                const mins = String(chunkTime.getMinutes()).padStart(2, '0');
                
                newSettings[i].scheduledTime = `${year}-${month}-${day}T${hours}:${mins}`;
                selectedIndex++;
            }
        });
        
        setChunkSettings(newSettings);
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

        if (!globalSettings.emailSubject) {
            showAlert('Subject Required', 'Please enter an email subject for this campaign.');
            return;
        }

        onSchedule({
            chunks: selectedToSchedule,
            ...globalSettings,
            repeatDays: parseInt(globalSettings.repeatDays) || 0,
            emailBody: globalSettings.emailBody || defaultTemplate
        });
    };

    if (chunks.length === 0) return null;

    return (
        <div className="space-y-6">
            {/* Simple Auto Schedule Controls */}
            <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                <div className="flex items-center space-x-2 mb-4">
                    <Zap className="w-5 h-5 text-indigo-600" />
                    <h2 className="text-lg font-bold text-gray-900">Auto-Scheduler</h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                    <div className="space-y-1">
                        <label className="text-xs font-semibold text-gray-600">Starting From</label>
                        <input
                            type="datetime-local"
                            value={startTime}
                            onChange={(e) => setStartTime(e.target.value)}
                            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                        />
                    </div>

                    <div className="space-y-1">
                        <label className="text-xs font-semibold text-gray-600">Interval (Mins)</label>
                        <input
                            type="number"
                            value={intervalMinutes}
                            onChange={(e) => setIntervalMinutes(e.target.value)}
                            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                            min="1"
                        />
                    </div>

                    <button
                        onClick={applyAutoSchedule}
                        className="bg-indigo-600 text-white px-6 py-2 rounded-lg font-bold hover:bg-indigo-700 transition-colors flex items-center justify-center text-sm"
                    >
                        Apply Timeline
                    </button>
                </div>
            </div>

            {/* Chunks List */}
            <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200 overflow-visible">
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
                                className={`flex items-center space-x-3 px-4 py-2 rounded-lg border transition-all cursor-pointer min-w-[220px] ${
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

            {/* Email Settings */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                    <h3 className="text-base font-bold text-gray-900 mb-4">Email Metadata</h3>
                    <div className="space-y-4">
                        <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1">Subject</label>
                            <input
                                type="text"
                                name="emailSubject"
                                value={globalSettings.emailSubject}
                                onChange={handleGlobalChange}
                                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                                placeholder="Enter subject..."
                            />
                        </div>
                        <div className="flex gap-4">
                            <div className="flex-1">
                                <label className="block text-xs font-semibold text-gray-600 mb-1">Repeat (Days)</label>
                                <input
                                    type="number"
                                    name="repeatDays"
                                    value={globalSettings.repeatDays}
                                    onChange={handleGlobalChange}
                                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                                    placeholder="0 = No repeat"
                                />
                            </div>
                        </div>
                        <div className="flex flex-wrap gap-4 pt-2">
                            <label className="flex items-center space-x-2 cursor-pointer">
                                <input type="checkbox" name="includeBrochure" checked={globalSettings.includeBrochure} onChange={handleGlobalChange} className="w-4 h-4 rounded text-indigo-600" />
                                <span className="text-sm font-medium text-gray-700">Brochures</span>
                            </label>
                            <label className="flex items-center space-x-2 cursor-pointer">
                                <input type="checkbox" name="includeCommission" checked={globalSettings.includeCommission} onChange={handleGlobalChange} className="w-4 h-4 rounded text-indigo-600" />
                                <span className="text-sm font-medium text-gray-700">Commissions</span>
                            </label>
                            <label className="flex items-center space-x-2 cursor-pointer">
                                <input type="checkbox" name="includeLeaflet" checked={globalSettings.includeLeaflet} onChange={handleGlobalChange} className="w-4 h-4 rounded text-indigo-600" />
                                <span className="text-sm font-medium text-gray-700">Leaflets</span>
                            </label>
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-200">
                    <div className="flex items-center justify-between mb-2">
                        <h3 className="text-base font-bold text-gray-900">Email Body</h3>
                        <span className="text-[10px] text-indigo-600 font-bold bg-indigo-50 px-2 py-0.5 rounded">Smart Template Ready</span>
                    </div>
                    <textarea
                        name="emailBody"
                        value={globalSettings.emailBody || defaultTemplate}
                        onChange={handleGlobalChange}
                        rows={8}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm font-mono"
                    />
                    <div className="mt-2 flex gap-2">
                        <span className="text-[10px] bg-gray-100 px-2 py-1 rounded border border-gray-200 font-mono">[AgentName]</span>
                        <span className="text-[10px] bg-gray-100 px-2 py-1 rounded border border-gray-200 font-mono">[UniversityDetails]</span>
                    </div>
                </div>
            </div>

            <div className="flex justify-end pt-4">
                <button
                    onClick={handleScheduleAll}
                    disabled={loading || !globalSettings.emailSubject}
                    className="flex items-center px-8 py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-all font-bold text-base disabled:opacity-50"
                >
                    {loading ? <Clock className="w-5 h-5 animate-spin mr-2" /> : <CheckCircle2 className="w-5 h-5 mr-2" />}
                    Confirm & Schedule All
                </button>
            </div>
            
            <AlertDialog open={!!validationAlert} onOpenChange={() => setValidationAlert(null)}>
                <AlertDialogContent className="bg-white border-none shadow-2xl rounded-2xl p-0 overflow-hidden max-w-sm">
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
                <DialogContent className="bg-white border-none shadow-2xl rounded-2xl p-0 overflow-hidden max-w-md">
                    <div className="bg-indigo-600 p-6 text-white">
                        <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center space-x-2">
                                <Calendar className="w-5 h-5 text-indigo-200" />
                                <h3 className="text-lg font-bold text-white">Set Schedule Time</h3>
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
        </div>
    );
};

export default ChunkManager;
