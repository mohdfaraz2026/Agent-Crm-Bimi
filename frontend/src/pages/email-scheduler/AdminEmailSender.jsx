import React, { useState, useEffect, useCallback } from 'react';
import { Mail, Users, History, AlertCircle, CheckCircle, Info, ChevronRight, ChevronDown, List, Eye, Timer, Download, FileText, Trash2, Pause, Play, MailOpen, Zap } from 'lucide-react';
import { jsPDF } from 'jspdf';
import AgentFilters from '../../components/email/AgentFilters';
import ChunkManager from '../../components/email/ChunkManager';
import AgentTable from '../../components/email/AgentTable';
import EmailSchedulerService from '../../services/emailSchedulerService';
import { useToast } from '../../components/ui/toast';
import Pagination from '../../components/common/Pagination';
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
import { Lock, Unlock } from 'lucide-react';

const DEFAULT_FILTERS = { search: '', source: '', country: '', state: '', city: '', alphabet: '' };
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const AdminEmailSender = () => {
    const toast = useToast();
    const [loading, setLoading] = useState(false);
    const [agents, setAgents] = useState([]);
    const [selectedIds, setSelectedIds] = useState([]);
    const [chunks, setChunks] = useState([]);
    const [activeTab, setActiveTab] = useState('sender');
    const [schedules, setSchedules] = useState([]);
    const [chunkSize, setChunkSize] = useState(50); 
    const [filters, setFilters] = useState(DEFAULT_FILTERS);
    const [expandedChunks, setExpandedChunks] = useState([]);
    const [deleteConfirm, setDeleteConfirm] = useState(null);
    const [customEmailInput, setCustomEmailInput] = useState('');
    const [customEmails, setCustomEmails] = useState([]);
    const [currentPage, setCurrentPage] = useState(1);
    const [pagination, setPagination] = useState({ totalItems: 0, totalPages: 1 });
    const [matchedIds, setMatchedIds] = useState([]); // All IDs matching current filters across all pages

    const totalSelectedRecipients = selectedIds.length + customEmails.length;

    const getScheduleRecipients = (item) => {
        const agentRecipients = Array.isArray(item?.agents) ? item.agents : [];
        const customRecipients = Array.isArray(item?.customRecipients) ? item.customRecipients : [];

        const customRows = customRecipients.map(email => ({
            _id: `custom:${email}`,
            email,
            firstName: 'Custom',
            lastName: 'Recipient',
            uniqueId: 'CUSTOM',
            country: 'N/A',
            state: 'N/A',
            isCustomRecipient: true
        }));

        return [...agentRecipients, ...customRows];
    };

    const getRecipientCount = (item) => getScheduleRecipients(item).length;

    const performSearch = useCallback(async (searchFilters, page = 1) => {
        setLoading(true);
        try {
            const data = await EmailSchedulerService.filterAgents({ ...searchFilters, page, limit: 50 });
            setAgents(data.agents);
            setMatchedIds(data.matchedIds || []);
            setPagination({
                totalItems: data.totalAgents || 0,
                totalPages: data.totalPages || 1
            });
            setCurrentPage(page);
            
            // If it's a fresh search (filters changed), select all. 
            // If it's just a page change, we keep existing selections.
            if (page === 1) {
                setSelectedIds(data.matchedIds || []);
            }
            setChunks([]);
        } catch (error) {
            console.error('Search failed', error);
        } finally {
            setLoading(false);
        }
    }, []);

    // Fetch History / Schedules
    const fetchHistory = useCallback(async (showLoading = false) => {
        if (showLoading) setLoading(true);
        try {
            const data = await EmailSchedulerService.getSchedules();
            setSchedules(data.schedules || []);
        } catch (error) {
            console.error('Failed to fetch schedules', error);
        } finally {
            if (showLoading) setLoading(false);
        }
    }, []);

    // Auto-polling logic for live tracking
    useEffect(() => {
        const hasProcessing = schedules.some(s => s.status === 'processing');
        let interval;
        
        if (hasProcessing) {
            // Poll every 5 seconds if there's a processing job
            interval = setInterval(() => {
                fetchHistory(false);
            }, 5000);
        }

        return () => {
            if (interval) clearInterval(interval);
        };
    }, [schedules, fetchHistory]);

    useEffect(() => {
        performSearch(DEFAULT_FILTERS);
        fetchHistory(true); // Initial fetch
    }, [performSearch, fetchHistory]);

    const handleFilterApply = (newFilters) => {
        setFilters(newFilters);
        performSearch(newFilters, 1);
    };

    const handleFilterReset = (resetFilters = DEFAULT_FILTERS) => {
        setFilters(resetFilters);
        performSearch(resetFilters, 1);
    };

    const handleToggleSelect = (id) => {
        setSelectedIds(prev => 
            prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
        );
    };

    const handleSelectAll = () => {
        if (selectedIds.length === matchedIds.length) {
            setSelectedIds([]);
        } else {
            setSelectedIds(matchedIds);
        }
    };

    const handleGenerateChunks = async () => {
        const recipientIds = [
            ...selectedIds,
            ...customEmails.map(email => `custom:${email}`)
        ];

        if (recipientIds.length === 0) {
            toast.error('Please select at least one recipient.');
            return;
        }

        setLoading(true);
        try {
            const data = await EmailSchedulerService.generateChunks({ agentIds: recipientIds, chunkSize });
            setChunks(data.chunks);
            toast.success(`Generated ${data.chunkCount} groups.`);
        } catch (error) {
            toast.error('Failed to generate groups');
        } finally {
            setLoading(false);
        }
    };

    const handleSchedule = async (scheduleData) => {
        setLoading(true);
        try {
            const response = await EmailSchedulerService.scheduleEmails(scheduleData);
            toast.success('All groups scheduled successfully!');
            
            // Add the new populated schedules to the local history state immediately
            if (response.schedules) {
                setSchedules(prev => [...response.schedules, ...prev]);
            }
            
            setChunks([]);
            setSelectedIds([]);
            setCustomEmails([]);
            setCustomEmailInput('');
            setActiveTab('pending');
        } catch (error) {
            console.error('Schedule error detail:', error);
            toast.error('Failed to schedule groups. Please check backend logs.');
        } finally {
            setLoading(false);
        }
    };


    const toggleExpand = (id) => {
        setExpandedChunks(prev => 
            prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
        );
    };

    const handleDelete = (id) => {
        const schedule = schedules.find(s => s._id === id);
        if (schedule) {
            setDeleteConfirm(schedule);
        }
    };

    const confirmDelete = async () => {
        if (!deleteConfirm) return;
        const id = deleteConfirm._id;
        
        try {
            await EmailSchedulerService.deleteSchedule(id);
            setSchedules(prev => prev.filter(s => s._id !== id));
            toast.success("Schedule deleted successfully.");
            setDeleteConfirm(null);
        } catch (error) {
            toast.error("Failed to delete schedule.");
        }
    };

    const handleTogglePause = async (id) => {
        try {
            const data = await EmailSchedulerService.togglePause(id);
            setSchedules(prev => prev.map(s => s._id === id ? { ...s, status: data.schedule.status } : s));
            toast.success(data.message);
        } catch (error) {
            toast.error(error.response?.data?.message || "Failed to toggle pause status");
        }
    };

    const parseEmailTokens = (raw = '') =>
        raw
            .split(/[\s,;]+/)
            .map(email => email.trim().toLowerCase())
            .filter(Boolean);

    const splitValidInvalidEmails = (emails = []) => {
        const valid = [];
        const invalid = [];

        emails.forEach(email => {
            if (EMAIL_REGEX.test(email)) valid.push(email);
            else invalid.push(email);
        });

        return { valid, invalid };
    };

    const addUniqueCustomEmails = (emailsToAdd = []) => {
        const unique = Array.from(new Set(emailsToAdd));
        if (unique.length === 0) return 0;

        let addedCount = 0;
        setCustomEmails(prev => {
            const merged = new Set(prev);
            unique.forEach(email => {
                if (!merged.has(email)) {
                    merged.add(email);
                    addedCount += 1;
                }
            });
            return Array.from(merged);
        });

        return addedCount;
    };

    const handleAddCustomEmails = () => {
        const raw = customEmailInput.trim().toLowerCase();
        if (!raw) {
            toast.error('Please enter one or more emails.');
            return;
        }

        const parsed = parseEmailTokens(raw);
        const { valid, invalid } = splitValidInvalidEmails(parsed);

        if (invalid.length > 0) {
            toast.error(`Invalid email(s): ${invalid.slice(0, 3).join(', ')}${invalid.length > 3 ? '...' : ''}`);
        }

        const addedCount = addUniqueCustomEmails(valid);
        if (addedCount > 0) {
            toast.success(`${addedCount} custom recipient(s) added.`);
        }

        setCustomEmailInput('');
    };

    const handleCustomEmailInputChange = (e) => {
        const value = e.target.value;

        if (!value.includes(',')) {
            setCustomEmailInput(value);
            return;
        }

        const segments = value.split(',');
        const completed = segments.slice(0, -1);
        const trailingSegment = segments[segments.length - 1] || '';

        const completedTokens = parseEmailTokens(completed.join(' '));
        const { valid, invalid } = splitValidInvalidEmails(completedTokens);
        addUniqueCustomEmails(valid);

        const nextInput = [...invalid, trailingSegment.trimStart()].filter(Boolean).join(', ');
        setCustomEmailInput(nextInput);
    };

    const removeCustomEmail = (email) => {
        setCustomEmails(prev => prev.filter(item => item !== email));
    };

    const editCustomEmail = (email) => {
        setCustomEmails(prev => prev.filter(item => item !== email));
        setCustomEmailInput(prev => {
            const trimmed = prev.trim();
            if (!trimmed) return email;
            return `${trimmed}${trimmed.endsWith(',') ? ' ' : ', '}${email}`;
        });
    };

    const getGroupInfo = (item) => {
        if (!item) return { first: null, next: null };
        
        const itemId = item._id?.toString();
        const itemGroupId = item.groupId?.toString();
        const idToMatch = itemGroupId || itemId;
        
        // Find all records belonging to this campaign group
        const groupSchedules = schedules.filter(s => {
            const sId = s._id?.toString();
            const sGroupId = s.groupId?.toString();
            return sId === idToMatch || sGroupId === idToMatch;
        });
        
        if (groupSchedules.length === 0) return { first: item.scheduledTime, next: null };
        
        const sorted = [...groupSchedules].sort((a, b) => new Date(a.scheduledTime) - new Date(b.scheduledTime));
        const first = sorted[0].scheduledTime;
        
        // Find the soonest future/pending occurrence in this group
        const futureRun = sorted.find(s => s.status === 'pending' || s.status === 'processing');
        
        return { 
            first, 
            next: futureRun ? futureRun.scheduledTime : null,
            isCurrentPending: futureRun && futureRun._id === item._id
        };
    };

    const generatePDFReport = (item) => {
        const doc = new jsPDF();
        const recipients = getScheduleRecipients(item);
        const results = item.results || [];
        
        // --- Calculate Stats ---
        const total = recipients.length;
        const success = results.filter(r => r.status === 'pass').length || (item.status === 'sent' ? total : 0);
        const failed = results.filter(r => r.status === 'fail').length;
        const opened = results.filter(r => r.isOpened).length;
        const successRate = total > 0 ? Math.round((success / total) * 100) : 0;
        const openRate = total > 0 ? Math.round((opened / total) * 100) : 0;

        // --- Helper: Draw Rounded Rect ---
        const roundedRect = (x, y, w, h, r, style) => {
            doc.roundedRect(x, y, w, h, r, r, style);
        };

        // --- Header Section ---
        doc.setFillColor(30, 58, 138); // Dark Blue
        doc.rect(0, 0, 210, 40, 'F');
        
        doc.setFontSize(24);
        doc.setTextColor(255, 255, 255);
        doc.setFont("helvetica", "bold");
        doc.text("CAMPAIGN ANALYTICS REPORT", 14, 25);
        
        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(200, 200, 200);
        doc.text(`ID: ${item._id.toString().toUpperCase()}`, 14, 33);
        doc.text(`Generated: ${new Date().toLocaleString('en-IN')}`, 140, 33);

        // --- Summary Cards ---
        let cardY = 50;
        const cardW = 60;
        const cardH = 25;
        const gutter = 5;

        // Total Recipients Card
        doc.setFillColor(243, 244, 246);
        roundedRect(14, cardY, cardW, cardH, 3, 'F');
        doc.setTextColor(55, 65, 81);
        doc.setFontSize(9);
        doc.text("TOTAL RECIPIENTS", 19, cardY + 8);
        doc.setFontSize(16);
        doc.setTextColor(30, 58, 138);
        doc.text(total.toString(), 19, cardY + 18);

        // Success Rate Card
        doc.setFillColor(236, 253, 245);
        roundedRect(14 + cardW + gutter, cardY, cardW, cardH, 3, 'F');
        doc.setTextColor(5, 150, 105);
        doc.setFontSize(9);
        doc.text("DELIVERY SUCCESS", 14 + cardW + gutter + 5, cardY + 8);
        doc.setFontSize(16);
        doc.text(`${successRate}%`, 14 + cardW + gutter + 5, cardY + 18);

        // Open Rate Card
        doc.setFillColor(245, 243, 255);
        roundedRect(14 + (cardW + gutter) * 2, cardY, cardW, cardH, 3, 'F');
        doc.setTextColor(124, 58, 237);
        doc.setFontSize(9);
        doc.text("TOTAL OPENED", 14 + (cardW + gutter) * 2 + 5, cardY + 8);
        doc.setFontSize(16);
        doc.text(opened.toString(), 14 + (cardW + gutter) * 2 + 5, cardY + 18);

        // --- Campaign Configuration ---
        let configY = cardY + cardH + 15;
        doc.setDrawColor(229, 231, 235);
        doc.line(14, configY - 5, 196, configY - 5);

        doc.setFontSize(12);
        doc.setTextColor(31, 41, 55);
        doc.setFont("helvetica", "bold");
        doc.text("Campaign Configuration", 14, configY);
        
        doc.setFontSize(9);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(107, 114, 128);
        doc.text("Subject:", 14, configY + 8);
        doc.setTextColor(31, 41, 55);
        const wrappedSubject = doc.splitTextToSize(item.emailSubject, 150);
        doc.text(wrappedSubject, 30, configY + 8);

        let nextY = configY + 8 + (wrappedSubject.length * 4);
        doc.setTextColor(107, 114, 128);
        doc.text("Status:", 14, nextY + 4);
        doc.setTextColor(30, 58, 138);
        doc.setFont("helvetica", "bold");
        doc.text(item.status.toUpperCase(), 30, nextY + 4);
        
        doc.setFont("helvetica", "normal");
        doc.setTextColor(107, 114, 128);
        doc.text("Sent Date:", 14, nextY + 9);
        doc.setTextColor(31, 41, 55);
        doc.text(item.processedAt ? new Date(item.processedAt).toLocaleString() : 'Pending', 30, nextY + 9);

        // Resources Section
        if (item.brochures?.length > 0 || item.commissions?.length > 0 || item.leaflets?.length > 0) {
            nextY += 18;
            doc.setFontSize(11);
            doc.setFont("helvetica", "bold");
            doc.setTextColor(30, 58, 138);
            doc.text("Attached Resources", 14, nextY);
            
            doc.setFontSize(8);
            doc.setFont("helvetica", "normal");
            doc.setTextColor(100);
            
            let resourcesStr = [];
            if (item.brochures?.length > 0) resourcesStr.push(`Brochures: ${item.brochures.length}`);
            if (item.commissions?.length > 0) resourcesStr.push(`Commissions: ${item.commissions.length}`);
            if (item.leaflets?.length > 0) resourcesStr.push(`Leaflets: ${item.leaflets.length}`);
            
            doc.text(resourcesStr.join(" | "), 14, nextY + 5);
            nextY += 10;
        } else {
            nextY += 15;
        }

        // --- Recipients Table ---
        doc.setDrawColor(229, 231, 235);
        doc.line(14, nextY, 196, nextY);
        nextY += 10;

        doc.setFontSize(12);
        doc.setTextColor(31, 41, 55);
        doc.setFont("helvetica", "bold");
        doc.text("Delivery & Interaction Breakdown", 14, nextY);
        
        let y = nextY + 10;
        // Table Header
        doc.setFillColor(249, 250, 251);
        doc.rect(14, y - 5, 186, 8, 'F');
        doc.setFontSize(8);
        doc.setTextColor(107, 114, 128);
        doc.text("S.N.", 16, y);
        doc.text("RECIPIENT (UID / NAME)", 28, y);
        doc.text("EMAIL", 80, y);
        doc.text("DELIVERY", 140, y);
        doc.text("OPEN STATUS", 170, y);
        
        y += 8;
        
        recipients.forEach((agent, index) => {
            if (y > 275) {
                doc.addPage();
                y = 25;
                // Redraw table header on new page
                doc.setFillColor(249, 250, 251);
                doc.rect(14, y - 5, 186, 8, 'F');
                doc.setFontSize(8);
                doc.setTextColor(107, 114, 128);
                doc.text("S.N.", 16, y);
                doc.text("RECIPIENT (UID / NAME)", 28, y);
                doc.text("EMAIL", 80, y);
                doc.text("DELIVERY", 140, y);
                doc.text("OPEN STATUS", 170, y);
                y += 8;
            }
            
            const isObj = agent && typeof agent === 'object';
            const name = isObj ? (agent.fullName || `${agent.firstName} ${agent.lastName}`) : "N/A";
            const email = isObj ? agent.email : (typeof agent === 'string' ? agent : "N/A");
            const uid = isObj ? (agent.uniqueId || "CUSTOM") : "CUSTOM";
            
            // Find specific result
            const res = results.find(r => (
                (agent?._id && (r.agentId === agent._id || r.agentId?._id === agent._id || r.agentId === agent)) ||
                (agent?.isCustomRecipient && r.email === agent.email)
            ));

            const status = res ? res.status.toUpperCase() : (item.status === 'sent' ? 'PASS' : 'PENDING');
            const isOpened = res?.isOpened || false;

            doc.setFont("helvetica", "normal");
            doc.setFontSize(8);
            doc.setTextColor(107, 114, 128);
            doc.text((index + 1).toString(), 16, y);
            
            doc.setTextColor(31, 41, 55);
            doc.setFont("helvetica", "bold");
            doc.text(`${uid}`, 28, y);
            doc.setFont("helvetica", "normal");
            doc.setFontSize(7);
            doc.setTextColor(100);
            doc.text(name.length > 30 ? name.substring(0, 27) + "..." : name, 28, y + 3.5);
            
            doc.setFontSize(8);
            doc.setTextColor(31, 41, 55);
            doc.text(email.length > 35 ? email.substring(0, 32) + "..." : email, 80, y);
            
            // Delivery Status
            if (status === 'PASS') doc.setTextColor(5, 150, 105);
            else if (status === 'FAIL') doc.setTextColor(220, 38, 38);
            else doc.setTextColor(100);
            doc.setFont("helvetica", "bold");
            doc.text(status, 140, y);
            
            // Open Status
            if (isOpened) {
                doc.setTextColor(124, 58, 237); // Purple
                doc.text("OPENED", 170, y);
                if (res.openedAt) {
                    doc.setFontSize(6);
                    doc.setFont("helvetica", "normal");
                    doc.text(new Date(res.openedAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}), 170, y + 3);
                }
            } else {
                doc.setTextColor(200);
                doc.setFont("helvetica", "normal");
                doc.text("-", 170, y);
            }
            
            doc.setDrawColor(243, 244, 246);
            doc.line(14, y + 6, 196, y + 6);
            y += 12;
        });

        // --- Footer ---
        const pageCount = doc.internal.getNumberOfPages();
        for(let i = 1; i <= pageCount; i++) {
            doc.setPage(i);
            doc.setFontSize(8);
            doc.setTextColor(150);
            doc.text(`Page ${i} of ${pageCount}`, 100, 290, { align: "center" });
            doc.text("Confidential Analytics Report - Generated for Internal Admin Use Only", 14, 290);
        }
        
        try {
            const blobUrl = doc.output("bloburl");
            window.open(blobUrl, "_blank");
        } catch (pdfError) {
            doc.save(`Campaign_Analytics_${item._id.substring(0,8)}.pdf`);
        }
    };

    const renderSchedulesTable = (filteredSchedules, isRepeatedTab = false) => (
        <div className="bg-white rounded-lg sm:rounded-xl shadow-sm border border-gray-200 overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-250">
                <thead className="bg-gray-50 border-b">
                    <tr>
                        <th className="px-4 sm:px-6 py-4 text-xs font-bold text-gray-400 uppercase w-10"></th>
                        <th className="px-4 sm:px-6 py-4 text-xs font-bold text-gray-500 uppercase w-12 text-center whitespace-nowrap">S.N.</th>
                        <th className="px-4 sm:px-6 py-4 text-xs font-bold text-gray-500 uppercase min-w-50">Subject</th>
                        {isRepeatedTab && <th className="px-4 sm:px-6 py-4 text-xs font-bold text-gray-500 uppercase whitespace-nowrap">First Scheduled</th>}
                        <th className="px-4 sm:px-6 py-4 text-xs font-bold text-gray-500 uppercase whitespace-nowrap">{isRepeatedTab ? 'Occurrence Date' : 'Scheduled Time'}</th>
                        {isRepeatedTab && <th className="px-4 sm:px-6 py-4 text-xs font-bold text-purple-600 uppercase whitespace-nowrap">Next Scheduled</th>}
                        <th className="px-4 sm:px-6 py-4 text-xs font-bold text-gray-500 uppercase w-24 text-center whitespace-nowrap">Status</th>
                        <th className="px-4 sm:px-6 py-4 text-xs font-bold text-gray-500 uppercase w-32 whitespace-nowrap">Email Status</th>
                        <th className="px-4 sm:px-6 py-4 text-xs font-bold text-gray-500 uppercase w-28 text-center whitespace-nowrap">Report</th>
                        <th className="px-4 sm:px-6 py-4 text-xs font-bold text-gray-500 uppercase w-32 text-right whitespace-nowrap">Actions</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                    {filteredSchedules.map((item, index) => {
                        const groupInfo = isRepeatedTab ? getGroupInfo(item) : null;
                        const recipients = getScheduleRecipients(item);
                        
                        return (
                            <React.Fragment key={item._id}>
                                <tr 
                                    className="hover:bg-gray-50 transition-colors cursor-pointer"
                                    onClick={() => toggleExpand(item._id)}
                                >
                                <td className="px-4 sm:px-6 py-4">
                                    {expandedChunks.includes(item._id) ? <ChevronDown className="w-4 h-4 text-gray-400" /> : <ChevronRight className="w-4 h-4 text-gray-400" />}
                                </td>
                                <td className="px-4 sm:px-6 py-4 text-sm font-bold text-gray-400">
                                    {index + 1}
                                </td>
                                <td className="px-4 sm:px-6 py-4">
                                    <div className="font-bold text-gray-900 text-sm max-w-75 truncate" title={item.emailSubject}>
                                        {item.emailSubject}
                                    </div>
                                    <div className="flex items-center space-x-3 text-[11px] text-gray-500 mt-1">
                                        <div className="flex items-center">
                                            <Users className="w-3 h-3 mr-1" />
                                            {getRecipientCount(item)} Recipients
                                        </div>
                                        {item.repeatDays > 0 && (
                                            <div className="flex items-center text-purple-600 font-bold">
                                                <History className="w-3 h-3 mr-1" />
                                                Every {item.repeatDays} days
                                            </div>
                                        )}
                                    </div>
                                </td>
                                {isRepeatedTab && (
                                    <td className="px-4 sm:px-6 py-4 text-sm text-gray-600 font-medium">
                                        {new Date(groupInfo.first).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                                    </td>
                                )}
                                <td className="px-4 sm:px-6 py-4 text-sm text-gray-600 font-medium">
                                    {new Date(item.scheduledTime).toLocaleString('en-IN')}
                                </td>
                                {isRepeatedTab && (
                                    <td className="px-4 sm:px-6 py-4">
                                        {groupInfo?.next ? (
                                            <div className="flex flex-col">
                                                <div className="text-sm font-medium text-gray-700">
                                                    {new Date(groupInfo.next).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                                                </div>
                                                <div className="mt-1 flex items-center gap-1">
                                                    <Timer size={10} className={groupInfo.isCurrentPending ? 'text-indigo-400' : 'text-purple-400'} />
                                                    <span className={`text-[10px] font-black uppercase ${groupInfo.isCurrentPending ? 'text-indigo-600' : 'text-purple-600'}`}>
                                                        {(() => {
                                                            const diff = new Date(groupInfo.next) - new Date();
                                                            const days = Math.floor(diff / (1000 * 60 * 60 * 24));
                                                            const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                                                            const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
                                                            
                                                            if (days > 0) return `In ${days}d ${hours}h`;
                                                            if (hours > 0) return `In ${hours}h ${mins}m`;
                                                            if (mins > 0) return `In ${mins}m`;
                                                            return "Starting now";
                                                        })()}
                                                    </span>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="flex flex-col">
                                                <span className="text-[10px] text-gray-400 font-medium italic">None found</span>
                                                {parseInt(item.repeatDays) > 0 && item.status === 'sent' && (
                                                    <span className="text-[9px] text-amber-500 font-black animate-pulse uppercase mt-1">Syncing cycle...</span>
                                                )}
                                            </div>
                                        )}
                                    </td>
                                )}
                                 <td className="px-4 sm:px-6 py-4">
                                     <div className="flex flex-col space-y-2">
                                        <span className={`inline-flex px-2.5 py-1 rounded-full text-[10px] font-black uppercase w-fit ${
                                            item.status === 'sent' ? 'bg-green-100 text-green-700' :
                                            item.status === 'processing' ? 'bg-blue-600 text-white shadow-lg shadow-blue-100' :
                                            item.status === 'failed' ? 'bg-red-100 text-red-700' :
                                            item.status === 'paused' ? 'bg-amber-100 text-amber-700' :
                                            'bg-yellow-100 text-yellow-700'
                                        }`}>
                                            {item.status === 'processing' && <Zap className="w-3 h-3 mr-1 animate-pulse" />}
                                            {item.status}
                                        </span>

                                        {item.status === 'processing' && (
                                            <div className="w-full max-w-24">
                                                <div className="flex justify-between items-center mb-1">
                                                    <span className="text-[9px] font-black text-blue-600 uppercase">Live Progress</span>
                                                    <span className="text-[9px] font-black text-blue-600">{Math.round(((item.results?.length || 0) / getRecipientCount(item)) * 100)}%</span>
                                                </div>
                                                <div className="h-1.5 w-full bg-blue-100 rounded-full overflow-hidden">
                                                    <div 
                                                        className="h-full bg-blue-600 transition-all duration-1000 ease-out" 
                                                        style={{ width: `${((item.results?.length || 0) / getRecipientCount(item)) * 100}%` }}
                                                    />
                                                </div>
                                            </div>
                                        )}
                                     </div>
                                </td>
                                <td className="px-4 sm:px-6 py-4">
                                    <div className="flex flex-col space-y-1">
                                        {item.status === 'pending' || item.status === 'paused' ? (
                                            <div className="text-sm text-gray-400 italic font-medium">Awaiting execution...</div>
                                        ) : (
                                            (item.errorLog || "").split(', ').filter(s => s.includes(':')).map((stat, idx) => {
                                                const [label, count] = stat.split(': ');
                                                let colorClass = "text-gray-500";
                                                if (label === 'Success') colorClass = "text-green-600 font-bold";
                                                if (label === 'Errors') colorClass = "text-red-500 font-bold";
                                                if (label === 'Skipped') colorClass = "text-blue-500 font-bold";
                                                
                                                return (
                                                    <div key={idx} className={`text-sm ${colorClass}`}>
                                                        {label}: {count || 0}
                                                    </div>
                                                );
                                            })
                                        )}
                                    </div>
                                </td>
                                <td className="px-4 sm:px-6 py-4 text-center">
                                    <button 
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            generatePDFReport(item);
                                        }}
                                        className="text-indigo-600 hover:text-indigo-900 flex items-center bg-indigo-50 px-2.5 py-1.5 rounded-md border border-indigo-100 group transition-all mx-auto"
                                    >
                                        <FileText className="w-3.5 h-3.5 mr-1" />
                                        <span className="text-xs font-bold">REPORT</span>
                                    </button>
                                </td>
                                <td className="px-4 sm:px-6 py-4">
                                    <div className="flex items-center justify-end gap-2">
                                        {(item.status === 'pending' || item.status === 'paused') && (
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleTogglePause(item._id);
                                                }}
                                                className={`p-1.5 rounded-lg transition-colors border border-transparent ${
                                                    item.status === 'paused' 
                                                    ? 'text-green-600 hover:bg-green-50 hover:border-green-100' 
                                                    : 'text-amber-500 hover:bg-amber-50 hover:border-amber-100'
                                                }`}
                                                title={item.status === 'paused' ? 'Resume Campaign' : 'Pause Campaign'}
                                            >
                                                {item.status === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                                            </button>
                                        )}
                                        <button
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                handleDelete(item._id);
                                            }}
                                            className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-100"
                                            title="Delete Schedule"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                            {expandedChunks.includes(item._id) && (
                                <tr>
                                    <td colSpan={isRepeatedTab ? "10" : "8"} className="px-3 sm:px-8 py-4 sm:py-6 bg-gray-50/50">
                                        <div className="space-y-6">
                                            {/* Critical Execution Logs (Skips/Errors) */}
                                            {item.results && item.results.some(r => r.status !== 'pass') && (
                                                <div className="bg-white rounded-xl border border-red-100 shadow-sm overflow-hidden">
                                                    <div className="bg-red-50 px-4 py-3 border-b border-red-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                                                        <div className="flex items-center space-x-2">
                                                            <AlertCircle className="w-4 h-4 text-red-500" />
                                                            <h4 className="text-sm font-bold text-red-800 uppercase tracking-wider">Critical Execution Logs (Issues)</h4>
                                                        </div>
                                                        <span className="text-[10px] font-bold text-red-600 bg-white px-2 py-0.5 rounded-full border border-red-100">
                                                            {item.results.filter(r => r.status !== 'pass').length} Issues Detected
                                                        </span>
                                                    </div>
                                                    <div className="max-h-62.5 overflow-y-auto overflow-x-auto">
                                                        <table className="w-full text-left">
                                                            <thead className="bg-gray-50 text-xs font-bold text-gray-400 uppercase">
                                                                <tr>
                                                                    <th className="px-4 sm:px-6 py-3">Agent Details</th>
                                                                    <th className="px-4 sm:px-6 py-3">Status</th>
                                                                    <th className="px-4 sm:px-6 py-3">Reason / Error Message</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody className="divide-y divide-gray-100">
                                                                {item.results.filter(r => r.status !== 'pass').map((res, ridx) => (
                                                                    <tr key={ridx} className="hover:bg-red-50/20 transition-colors">
                                                                        <td className="px-4 sm:px-6 py-3">
                                                                            <div className="text-sm font-bold text-gray-900">{res.agentId?.firstName} {res.agentId?.lastName}</div>
                                                                            <div className="text-[10px] text-gray-400">{res.agentId?.uniqueId} | {res.agentId?.email}</div>
                                                                        </td>
                                                                        <td className="px-4 sm:px-6 py-3">
                                                                            <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                                                                res.status === 'skip' ? 'bg-blue-100 text-blue-700' : 'bg-red-100 text-red-700'
                                                                            }`}>
                                                                                {res.status === 'skip' ? 'Skipped' : 'Failed'}
                                                                            </span>
                                                                        </td>
                                                                        <td className="px-4 sm:px-6 py-3 text-xs text-gray-600 font-medium italic">
                                                                            {res.error || (res.status === 'skip' ? 'Agent recently emailed (7-day cooldown active)' : 'Technical failure')}
                                                                        </td>
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                </div>
                                            )}
                                            
                                            {/* Included Documents Section */}
                                            {(item.brochures?.length > 0 || item.commissions?.length > 0 || item.leaflets?.length > 0) && (
                                                <div className="bg-white rounded-xl border border-indigo-100 shadow-sm overflow-hidden mb-6">
                                                    <div className="bg-indigo-50/50 px-4 py-3 border-b border-indigo-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                                                        <div className="flex items-center space-x-2">
                                                            <FileText className="w-4 h-4 text-indigo-600" />
                                                            <h4 className="text-sm font-bold text-indigo-900 uppercase tracking-wider">Included Resources & Documents</h4>
                                                        </div>
                                                        <span className="text-[10px] font-bold text-indigo-600 bg-white px-2 py-0.5 rounded-full border border-indigo-100">
                                                            {(item.brochures?.length || 0) + (item.commissions?.length || 0) + (item.leaflets?.length || 0)} Items Selected
                                                        </span>
                                                    </div>
                                                    <div className="p-4 grid grid-cols-1 md:grid-cols-3 gap-6">
                                                        {item.brochures?.length > 0 && (
                                                            <div className="space-y-2">
                                                                <h5 className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">Brochures ({item.brochures.length})</h5>
                                                                <div className="flex flex-col gap-1.5">
                                                                    {item.brochures.map((b, idx) => (
                                                                        <div key={idx} className="bg-indigo-50 text-indigo-700 text-[10px] font-bold px-2 py-1.5 rounded border border-indigo-100 flex items-center" title={b.title}>
                                                                            <FileText className="w-3 h-3 mr-1.5 opacity-50" />
                                                                            <span className="truncate">{b.title}</span>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        )}
                                                        {item.commissions?.length > 0 && (
                                                            <div className="space-y-2">
                                                                <h5 className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">Commissions ({item.commissions.length})</h5>
                                                                <div className="flex flex-col gap-1.5">
                                                                    {item.commissions.map((c, idx) => (
                                                                        <div key={idx} className="bg-emerald-50 text-emerald-700 text-[10px] font-bold px-2 py-1.5 rounded border border-emerald-100 flex items-center" title={c.name}>
                                                                            <CheckCircle className="w-3 h-3 mr-1.5 opacity-50" />
                                                                            <span className="truncate">{c.name}</span>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        )}
                                                        {item.leaflets?.length > 0 && (
                                                            <div className="space-y-2">
                                                                <h5 className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-1">Leaflets ({item.leaflets.length})</h5>
                                                                <div className="flex flex-col gap-1.5">
                                                                    {item.leaflets.map((l, idx) => (
                                                                        <div key={idx} className="bg-amber-50 text-amber-700 text-[10px] font-bold px-2 py-1.5 rounded border border-amber-100 flex items-center" title={l.title || l.name}>
                                                                            <Info className="w-3 h-3 mr-1.5 opacity-50" />
                                                                            <span className="truncate">{l.title || l.name}</span>
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            )}

                                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                                <div className="flex items-center space-x-2">
                                                    <List className="w-4 h-4 text-indigo-600" />
                                                    <h4 className="text-sm font-bold text-gray-900 uppercase">Full Recipients List</h4>
                                                </div>
                                                <div className="flex flex-wrap gap-2 sm:gap-4">
                                                    <div className="text-xs font-bold text-green-600 bg-green-50 px-2.5 py-1 rounded-md border border-green-100">Success: {item.errorLog?.match(/Success: (\d+)/)?.[1] || 0}</div>
                                                    <div className="text-xs font-bold text-red-600 bg-red-50 px-2.5 py-1 rounded-md border border-red-100">Failed: {item.errorLog?.match(/Errors: (\d+)/)?.[1] || 0}</div>
                                                    <div className="text-xs font-bold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-md border border-blue-100">Skipped: {item.errorLog?.match(/Skipped: (\d+)/)?.[1] || 0}</div>
                                                </div>
                                            </div>
                                            <div className="overflow-x-auto bg-white rounded-xl border border-gray-200">
                                                <table className="w-full text-left border-collapse min-w-195">
                                                    <thead className="bg-gray-100 border-b">
                                                        <tr>
                                                            <th className="px-4 sm:px-6 py-4 text-xs font-bold text-gray-500 uppercase w-16 text-center whitespace-nowrap">S.N.</th>
                                                            <th className="px-4 sm:px-6 py-4 text-xs font-bold text-gray-500 uppercase whitespace-nowrap">Agent Name</th>
                                                            <th className="px-4 sm:px-6 py-4 text-xs font-bold text-gray-500 uppercase whitespace-nowrap">Contact</th>
                                                            <th className="px-4 sm:px-6 py-4 text-xs font-bold text-gray-500 uppercase whitespace-nowrap">Location</th>
                                                            <th className="px-4 sm:px-6 py-4 text-xs font-bold text-gray-500 uppercase whitespace-nowrap">Mail Status</th>
                                                            <th className="px-4 sm:px-6 py-4 text-xs font-bold text-gray-500 uppercase whitespace-nowrap">Open Status</th>
                                                            <th className="px-4 sm:px-6 py-4 text-xs font-bold text-gray-500 uppercase w-16 whitespace-nowrap" colSpan={isRepeatedTab ? "2" : "1"}></th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-gray-100">
                                                        {recipients.map((agent, i) => {
                                                            const isObject = agent && typeof agent === 'object';
                                                            const isCustomRecipient = !!agent?.isCustomRecipient;
                                                            
                                                            // Determine per-agent status
                                                            const res = (item.results || []).find(r => (
                                                                (agent?._id && (r.agentId === agent._id || r.agentId?._id === agent._id || r.agentId === agent)) ||
                                                                (isCustomRecipient && r.email === agent.email)
                                                            ));
                                                            
                                                            let mailStatus = { label: 'Pending', color: 'text-gray-400', pulse: false };
                                                            if (res) {
                                                                if (res.status === 'pass') mailStatus = { label: 'PASS', color: 'text-green-600' };
                                                                else if (res.status === 'fail') mailStatus = { label: 'FAILED', color: 'text-red-600' };
                                                                else if (res.status === 'skip') mailStatus = { label: 'SKIP', color: 'text-blue-600' };
                                                            } else if (item.status === 'sent') {
                                                                mailStatus = { label: 'PASS', color: 'text-green-600' };
                                                            } else if (item.status === 'processing' && (item.results || []).length === i) {
                                                                mailStatus = { label: 'SENDING...', color: 'text-blue-600 font-black', pulse: true };
                                                            }

                                                            const isOpened = res?.isOpened || false;
                                                            const openedAt = res?.openedAt;

                                                            return (
                                                                <tr key={i} className={`hover:bg-indigo-50/30 transition-colors ${!isObject ? 'bg-amber-50/30' : ''} ${mailStatus.pulse ? 'bg-blue-50/50' : ''}`}>
                                                                    <td className={`px-4 sm:px-6 py-5 text-sm font-bold align-top text-center border-r border-gray-100 ${mailStatus.pulse ? 'text-blue-600' : 'text-gray-400'}`}>
                                                                        {mailStatus.pulse ? <Zap className="w-3.5 h-3.5 mx-auto animate-bounce" /> : i + 1}
                                                                    </td>
                                                                    <td className="px-4 sm:px-6 py-5 align-top">
                                                                        <div className="flex items-start space-x-3">
                                                                            {!isObject && <AlertCircle className="w-4 h-4 text-amber-500 mt-0.5" />}
                                                                            <div>
                                                                                <div className="flex flex-col gap-1">
                                                                                    {isObject && <span className="text-xs text-indigo-600 font-bold italic">{isCustomRecipient ? 'CUSTOM EMAIL' : `#${agent.uniqueId}`}</span>}
                                                                                    <div className={`text-sm font-bold leading-tight ${!isObject ? 'text-amber-700' : 'text-gray-900 uppercase'}`}>
                                                                                        {isObject ? `${agent.firstName} ${agent.lastName}` : "Agent Deleted/Missing"}
                                                                                    </div>
                                                                                    {isObject && <div className="text-xs text-gray-500 font-medium">{isCustomRecipient ? 'Unregistered Recipient' : agent.companyName}</div>}
                                                                                </div>
                                                                            </div>
                                                                        </div>
                                                                    </td>
                                                                    <td className="px-4 sm:px-6 py-5">
                                                                        <div className="text-sm font-medium text-gray-700">{isObject ? agent.email : (typeof agent === 'string' ? "ID: " + agent : "Incomplete Data")}</div>
                                                                        {isObject && <div className="text-xs text-gray-400 mt-0.5">{isCustomRecipient ? '-' : agent.phone}</div>}
                                                                    </td>
                                                                    <td className="px-4 sm:px-6 py-5">
                                                                        <div className="text-sm text-gray-800 font-medium">
                                                                            {isObject ? agent.country : "N/A"}
                                                                        </div>
                                                                        {isObject && <div className="text-xs text-gray-500">{agent.state}</div>}
                                                                    </td>
                                                                    <td className="px-4 sm:px-6 py-5">
                                                                        <span className={`text-[11px] font-black italic tracking-widest px-2 py-1 rounded bg-white shadow-sm border ${mailStatus.color.replace('text-', 'border-').replace('600', '200').replace('500', '200')} ${mailStatus.color} ${mailStatus.pulse ? 'animate-pulse' : ''}`}>
                                                                            {mailStatus.label}
                                                                        </span>
                                                                    </td>
                                                                    <td className="px-4 sm:px-6 py-5">
                                                                        {isOpened ? (
                                                                            <div className="flex flex-col">
                                                                                <div className="flex items-center text-green-600 font-bold text-xs uppercase tracking-wider">
                                                                                    <MailOpen className="w-3.5 h-3.5 mr-1.5" />
                                                                                    Opened
                                                                                </div>
                                                                                {openedAt && (
                                                                                    <div className="text-[10px] text-gray-500 font-medium mt-0.5">
                                                                                        {new Date(openedAt).toLocaleString('en-IN', {
                                                                                            day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
                                                                                        })}
                                                                                    </div>
                                                                                )}
                                                                            </div>
                                                                        ) : (
                                                                            <div className="text-[10px] text-gray-400 font-bold uppercase tracking-widest flex items-center">
                                                                                <Eye className="w-3.5 h-3.5 mr-1.5 opacity-40" />
                                                                                Unopened
                                                                            </div>
                                                                        )}
                                                                    </td>
                                                                    <td className="px-4 sm:px-6 py-5"></td>
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                                {recipients.length === 0 && <div className="text-center text-sm text-gray-400 italic py-10 bg-gray-50/30">No recipient data found for this campaign group.</div>}
                                            </div>
                                            {item.status === 'sent' && (
                                                <div className="pt-2 border-t flex justify-end">
                                                    <button 
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            generatePDFReport(item);
                                                        }}
                                                        className="flex items-center text-[10px] font-bold text-indigo-600 hover:text-indigo-700"
                                                    >
                                                        <Eye className="w-3 h-3 mr-1" /> View Final Report
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            )}
                            </React.Fragment>
                        );
                    })}
                    {filteredSchedules.length === 0 && (
                        <tr>
                            <td colSpan={isRepeatedTab ? "10" : "8"} className="px-4 sm:px-6 py-12 text-center text-gray-400 italic font-medium">No records found matching this category.</td>
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
    );

    return (
        <div className="p-3 sm:p-6 bg-white min-h-screen">
            <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b pb-4">
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-gray-900 flex items-center">
                        <Mail className="w-5 h-5 sm:w-6 sm:h-6 mr-2 text-indigo-600 shrink-0" />
                        Email Scheduler
                    </h1>
                    <p className="text-gray-500 text-sm font-medium">Manage and monitor automatic email campaigns.</p>
                </div>
            </div>

            <div className="mb-6 overflow-x-auto">
                <div className="flex min-w-max border-b bg-gray-50/50 p-1 rounded-t-lg">
                    {[
                        { id: 'sender', name: 'Campaign Builder', icon: List },
                        { id: 'pending', name: 'Pending Emails', icon: Timer },
                        { id: 'repeated', name: 'Repeated Mails', icon: History },
                        { id: 'history', name: 'Execution Logs', icon: History }
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`flex items-center px-3 sm:px-6 py-2.5 font-bold text-sm sm:text-sm transition-all rounded-md whitespace-nowrap ${
                                activeTab === tab.id 
                                ? 'bg-white shadow-sm text-indigo-600' 
                                : 'text-gray-500 hover:text-gray-700'
                            }`}
                        >
                            <tab.icon className="w-4 h-4 mr-2" />
                            {tab.name}
                            {tab.id === 'pending' && schedules.filter(s => (s.status === 'pending' || s.status === 'processing')).length > 0 && (
                                <span className="ml-2 bg-indigo-600 text-white text-[10px] w-5 h-5 flex items-center justify-center rounded-full">
                                    {schedules.filter(s => (s.status === 'pending' || s.status === 'processing')).length}
                                </span>
                            )}
                            {tab.id === 'repeated' && schedules.filter(s => parseInt(s.repeatDays) > 0).length > 0 && (
                                <span className="ml-2 bg-purple-600 text-white text-[10px] w-5 h-5 flex items-center justify-center rounded-full">
                                    {schedules.filter(s => parseInt(s.repeatDays) > 0).length}
                                </span>
                            )}
                        </button>
                    ))}
                </div>
            </div>

            {activeTab === 'sender' && (
                <div className="space-y-6">
                    <AgentFilters
                        onApply={handleFilterApply}
                        onReset={handleFilterReset}
                        loading={loading}
                        initialFilters={filters}
                    />

                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                        <div className="p-4 border-b border-gray-100 bg-gray-50/60">
                            <h3 className="text-sm font-bold text-gray-900">Add Custom Recipients</h3>
                            <p className="text-xs text-gray-500 mt-1">
                                Add one or many emails (comma, space, or new line separated). These emails will be chunked and scheduled in the same campaign flow.
                            </p>
                        </div>
                        <div className="p-4 space-y-3">
                            <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
                                <textarea
                                    value={customEmailInput}
                                    onChange={handleCustomEmailInputChange}
                                    placeholder="example1@mail.com, example2@mail.com"
                                    rows={2}
                                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-500 resize-none"
                                />
                                <button
                                    type="button"
                                    onClick={handleAddCustomEmails}
                                    disabled={!customEmailInput.trim()}
                                    className="w-full sm:w-auto whitespace-nowrap px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm font-bold hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed"
                                >
                                    Add Email(s)
                                </button>
                            </div>
                            {customEmails.length > 0 && (
                                <div className="flex flex-wrap gap-2">
                                    {customEmails.map(email => (
                                        <div
                                            key={email}
                                            className="inline-flex items-center rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold overflow-hidden"
                                        >
                                            <button
                                                type="button"
                                                onClick={() => editCustomEmail(email)}
                                                className="px-2.5 py-1 hover:bg-indigo-100 text-left"
                                                title="Click to edit recipient"
                                            >
                                                {email}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => removeCustomEmail(email)}
                                                className="px-2 py-1 border-l border-indigo-200 hover:bg-red-100 hover:text-red-600"
                                                title="Remove recipient"
                                            >
                                                ×
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {loading ? (
                        <div className="py-20 text-center">
                            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto"></div>
                            <p className="mt-4 text-gray-500 font-medium tracking-wide">Fetching filtering agents...</p>
                        </div>
                    ) : (
                        <>
                            <AgentTable 
                                agents={agents} 
                                selectedIds={selectedIds} 
                                onToggleSelect={handleToggleSelect}
                                onSelectAll={handleSelectAll}
                            />
                            {pagination.totalPages > 1 && (
                                <Pagination
                                    currentPage={currentPage}
                                    totalPages={pagination.totalPages}
                                    totalItems={pagination.totalItems}
                                    itemsPerPage={50}
                                    onPageChange={(p) => performSearch(filters, p)}
                                />
                            )}
                        </>
                    )}

                    {totalSelectedRecipients > 0 && chunks.length === 0 && (
                        <div className="bg-gray-50 rounded-xl p-4 sm:p-6 border border-gray-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-6">
                            <div className="flex items-center space-x-4">
                                <Users className="w-6 h-6 text-gray-400" />
                                <div>
                                    <h3 className="text-base font-bold text-gray-900">{totalSelectedRecipients} Recipients Selected</h3>
                                    <p className="text-xs text-gray-500 font-medium">Split your campaign into manageable delivery groups.</p>
                                </div>
                            </div>
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 sm:gap-4 w-full lg:w-auto">
                                <div className="flex flex-col">
                                    <label className="text-[10px] font-bold uppercase text-gray-400 mb-1 ml-1">Group Size</label>
                                    <input
                                        type="number"
                                        value={chunkSize}
                                        onChange={(e) => setChunkSize(e.target.value)}
                                        className="bg-white border border-gray-300 rounded-lg px-3 py-2 w-full sm:w-24 text-sm font-bold"
                                    />
                                </div>
                                <button
                                    onClick={handleGenerateChunks}
                                    className="w-full sm:w-auto px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-all font-bold text-sm sm:mt-0"
                                >
                                    Generate Groups
                                </button>
                            </div>
                        </div>
                    )}

                    <ChunkManager chunks={chunks} onSchedule={handleSchedule} loading={loading} />
                </div>
            )}

            {activeTab === 'pending' && (
                <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <h2 className="text-lg font-bold text-gray-900">Upcoming Email Queues (One-time)</h2>
                        <button onClick={fetchHistory} className="self-start text-xs font-bold text-indigo-600 hover:underline">Refresh List</button>
                    </div>
                    {renderSchedulesTable(schedules.filter(s => (s.status === 'pending' || s.status === 'processing')))}
                </div>
            )}

            {activeTab === 'repeated' && (
                <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <h2 className="text-lg font-bold text-gray-900">Active Recurring Campaigns</h2>
                        <button onClick={fetchHistory} className="self-start text-xs font-bold text-indigo-600 hover:underline">Refresh List</button>
                    </div>
                    {renderSchedulesTable(schedules.filter(s => parseInt(s.repeatDays) > 0), true)}
                </div>
            )}

            {activeTab === 'history' && (
                <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <h2 className="text-lg font-bold text-gray-900">Past Execution Records</h2>
                        <button onClick={fetchHistory} className="self-start text-xs font-bold text-indigo-600 hover:underline">Refresh List</button>
                    </div>
                    {renderSchedulesTable(schedules.filter(s => s.status === 'sent' || s.status === 'failed'))}
                </div>
            )}
            {/* Premium Delete Confirmation AlertDialog */}
            <AlertDialog open={!!deleteConfirm} onOpenChange={() => setDeleteConfirm(null)}>
                <AlertDialogContent className="bg-white border-none shadow-2xl rounded-2xl p-0 overflow-hidden w-[calc(100vw-2rem)] max-w-md">
                    <div className="h-2 w-full bg-red-500" />
                    <div className="p-6">
                        <AlertDialogHeader>
                            <div className="flex items-center gap-3 mb-4">
                                <div className="p-2 rounded-xl bg-red-50 text-red-600">
                                    <Trash2 size={24} />
                                </div>
                                <AlertDialogTitle className="text-xl font-bold text-gray-900">
                                    Cancel & Delete Schedule?
                                </AlertDialogTitle>
                            </div>
                            <AlertDialogDescription asChild>
                                <div className="text-gray-600 text-sm leading-relaxed">
                                    {parseInt(deleteConfirm?.repeatDays) > 0 ? (
                                        <div className="space-y-3">
                                            <p>This is a <span className="text-purple-600 font-bold uppercase tracking-wider">Recurring Campaign</span> that repeats every <strong>{deleteConfirm?.repeatDays} days</strong>.</p>
                                            <div className="bg-amber-50 p-3 rounded-lg border border-amber-200 text-amber-800 text-xs font-semibold flex items-start gap-2">
                                                <AlertCircle className="w-4 h-4 shrink-0" />
                                                <span>Deleting this will stop all future automatic deliveries for this group. Historical logs will remain available in the 'History' tab.</span>
                                            </div>
                                        </div>
                                    ) : (
                                        <p>Are you sure you want to delete this scheduled email campaign? This action will remove it from the processing queue.</p>
                                    )}
                                </div>
                            </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter className="mt-6 sm:mt-8 flex-col-reverse sm:flex-row gap-3">
                            <AlertDialogCancel className="flex-1 py-2.5 rounded-xl border-gray-200 text-gray-500 font-bold hover:bg-gray-50 transition-all cursor-pointer">
                                Keep It
                            </AlertDialogCancel>
                            <AlertDialogAction
                                onClick={confirmDelete}
                                className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold transition-all shadow-lg shadow-red-100 cursor-pointer"
                            >
                                Confirm Delete
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </div>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default AdminEmailSender;
