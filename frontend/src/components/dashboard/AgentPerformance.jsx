import React, { useState, useEffect } from 'react';
import { FiChevronLeft, FiChevronRight, FiDownload, FiCalendar, FiFilter } from 'react-icons/fi';
import * as XLSX from 'xlsx';
import Card from '../common/Card';
import Modal from '../common/Modal';
import Select from '../common/Select';
import Input from '../common/Input';
import dashboardService from '../../services/dashboardService';

const AgentPerformance = () => {
    const [agentPerformance, setAgentPerformance] = useState({
        summary: {},
        agents: [],
        pagination: { page: 1, limit: 25, total: 0 }
    });
    const [performanceLoading, setPerformanceLoading] = useState(false);
    
    // Export Modal States
    const [isExportModalOpen, setIsExportModalOpen] = useState(false);
    const [exportLoading, setExportLoading] = useState(false);
    const [exportRange, setExportRange] = useState('30'); // 30, 60, 90, 120, custom, all
    const [customDates, setCustomDates] = useState({
        startDate: '',
        endDate: new Date().toISOString().split('T')[0]
    });

    const fetchPerformance = async (page = 1) => {
        setPerformanceLoading(true);
        try {
            const data = await dashboardService.getAgentPerformance(page);
            if (data?.data) {
                setAgentPerformance(data.data);
            }
        } catch (error) {
            console.error("Error fetching agent performance", error);
        } finally {
            setPerformanceLoading(false);
        }
    };

    const handleProcessExport = async () => {
        setExportLoading(true);
        try {
            let startDate = null;
            let endDate = null;
            let rangeLabel = 'All Time';

            if (exportRange !== 'all') {
                if (exportRange === 'custom') {
                    startDate = customDates.startDate;
                    endDate = customDates.endDate;
                    rangeLabel = `${startDate}_to_${endDate}`;
                    
                    if (!startDate) {
                        alert("Please select a start date for custom range");
                        setExportLoading(false);
                        return;
                    }
                } else {
                    const days = parseInt(exportRange);
                    const start = new Date();
                    start.setDate(start.getDate() - days);
                    startDate = start.toISOString().split('T')[0];
                    endDate = new Date().toISOString().split('T')[0];
                    rangeLabel = `Last_${days}_Days`;
                }
            }

            const data = await dashboardService.exportAgentPerformance(startDate, endDate);
            const agents = data?.data?.agents || [];
            
            if (agents.length === 0) {
                alert("No data available for the selected range");
                return;
            }

            // Prepare data for Excel
            const excelData = agents.map((agent, index) => ({
                'S.No': index + 1,
                'Company Name': agent.companyName || 'N/A',
                'Agent Name': agent.agentName || 'N/A',
                'Email': agent.agentEmail || 'N/A',
                'Phone': agent.agentPhone || 'N/A',
                'Students Registered': agent.total
            }));

            // Create workbook and worksheet
            const worksheet = XLSX.utils.json_to_sheet(excelData);
            const workbook = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(workbook, worksheet, "Agent Performance");

            // Set column widths
            const wscols = [
                { wch: 6 },  // S.No
                { wch: 35 }, // Company Name
                { wch: 25 }, // Agent Name
                { wch: 30 }, // Email
                { wch: 15 }, // Phone
                { wch: 20 }  // Students Registered
            ];
            worksheet['!cols'] = wscols;

            // Generate filename with range
            const fileName = `agent-performance-${rangeLabel}.xlsx`;

            // Export to file
            XLSX.writeFile(workbook, fileName);
            setIsExportModalOpen(false);
        } catch (error) {
            console.error("Export error:", error);
            alert("Failed to export data to Excel. Please try again.");
        } finally {
            setExportLoading(false);
        }
    };

    useEffect(() => {
        fetchPerformance(1);
    }, []);

    return (
        <div className="space-y-6 mb-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <h2 className="text-2xl font-bold text-gray-900 border-l-4 border-indigo-600 pl-4 py-1">Agent Performance</h2>
                <button
                    onClick={() => setIsExportModalOpen(true)}
                    disabled={performanceLoading}
                    className="flex items-center justify-center gap-2 px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white rounded-xl text-sm font-bold transition-all shadow-lg shadow-indigo-100 cursor-pointer"
                >
                    <FiDownload size={18} />
                    Export Data (Excel)
                </button>
            </div>
            
            {/* Summary Indicators */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                    { label: 'Today', value: agentPerformance.summary.today, color: 'text-indigo-600', bg: 'bg-indigo-50' },
                    { label: 'This Week', value: agentPerformance.summary.thisWeek, color: 'text-blue-600', bg: 'bg-blue-50' },
                    { label: 'Last Week', value: agentPerformance.summary.lastWeek, color: 'text-cyan-600', bg: 'bg-cyan-50' },
                    { label: 'This Month', value: agentPerformance.summary.thisMonth, color: 'text-emerald-600', bg: 'bg-emerald-50' },
                    { label: 'Last Month', value: agentPerformance.summary.lastMonth, color: 'text-teal-600', bg: 'bg-teal-50' },
                    { label: 'This Year', value: agentPerformance.summary.thisYear, color: 'text-amber-600', bg: 'bg-amber-50' },
                    { label: 'Last Year', value: agentPerformance.summary.lastYear, color: 'text-orange-600', bg: 'bg-orange-50' },
                    { label: 'Total', value: agentPerformance.summary.total, color: 'text-rose-600', bg: 'bg-rose-50' },
                ].map((item, idx) => (
                    <div key={idx} className={`${item.bg} p-4 rounded-xl border border-white/50 shadow-sm flex flex-col items-center justify-center text-center`}>
                        <span className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">{item.label}</span>
                        <span className={`text-xl font-black ${item.color}`}>{(item.value || 0).toLocaleString()}</span>
                    </div>
                ))}
            </div>

            {/* Agent Performance Table */}
            <Card>
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                        <thead>
                            <tr className="bg-gray-50">
                                <th className="px-4 py-3 text-left text-xs font-bold text-gray-500 uppercase">S.No</th>
                                <th className="px-4 py-3 text-left text-xs font-bold text-gray-500 uppercase">Agent (Company & Name)</th>
                                <th className="px-4 py-3 text-center text-xs font-bold text-gray-500 uppercase">Today</th>
                                <th className="px-4 py-3 text-center text-xs font-bold text-gray-500 uppercase">This Week</th>
                                <th className="px-4 py-3 text-center text-xs font-bold text-gray-500 uppercase">Last Week</th>
                                <th className="px-4 py-3 text-center text-xs font-bold text-gray-500 uppercase">This Month</th>
                                <th className="px-4 py-3 text-center text-xs font-bold text-gray-500 uppercase">Last Month</th>
                                <th className="px-4 py-3 text-center text-xs font-bold text-gray-500 uppercase">This Year</th>
                                <th className="px-4 py-3 text-center text-xs font-bold text-gray-500 uppercase">Last Year</th>
                                <th className="px-4 py-3 text-center text-xs font-bold text-indigo-600 uppercase">Total</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-100">
                            {performanceLoading ? (
                                <tr>
                                    <td colSpan="10" className="px-4 py-10 text-center text-gray-400">
                                        <div className="flex flex-col items-center gap-2">
                                            <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
                                            <span className="text-sm font-medium">Loading performance data...</span>
                                        </div>
                                    </td>
                                </tr>
                            ) : agentPerformance.agents.length > 0 ? (
                                agentPerformance.agents.map((agent, index) => (
                                    <tr key={index} className="hover:bg-gray-50/50 transition-colors">
                                        <td className="px-4 py-3 text-sm text-gray-500">{(agentPerformance.pagination.page - 1) * 25 + index + 1}</td>
                                        <td className="px-4 py-3">
                                            <div className="flex flex-col">
                                                <span className="text-sm font-bold text-gray-900">{agent.companyName || 'N/A'}</span>
                                                <span className="text-xs text-gray-500">{agent.agentName}</span>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3 text-center text-sm font-medium text-gray-700">{agent.today}</td>
                                        <td className="px-4 py-3 text-center text-sm font-medium text-gray-700">{agent.thisWeek}</td>
                                        <td className="px-4 py-3 text-center text-sm font-medium text-gray-700">{agent.lastWeek}</td>
                                        <td className="px-4 py-3 text-center text-sm font-medium text-gray-700">{agent.thisMonth}</td>
                                        <td className="px-4 py-3 text-center text-sm font-medium text-gray-700">{agent.lastMonth}</td>
                                        <td className="px-4 py-3 text-center text-sm font-medium text-gray-700">{agent.thisYear}</td>
                                        <td className="px-4 py-3 text-center text-sm font-medium text-gray-700">{agent.lastYear}</td>
                                        <td className="px-4 py-3 text-center text-sm font-black text-indigo-600">{agent.total}</td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan="10" className="px-4 py-10 text-center text-gray-400">No agent data available</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
                
                {/* Pagination */}
                {agentPerformance.pagination.totalPages > 1 && (
                    <div className="px-4 py-4 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-4 bg-gray-50/30">
                        <div className="text-sm text-gray-500 font-medium">
                            Showing <span className="text-gray-900 font-bold">{(agentPerformance.pagination.page - 1) * 25 + 1}</span> to <span className="text-gray-900 font-bold">{Math.min(agentPerformance.pagination.page * 25, agentPerformance.pagination.total)}</span> of <span className="text-gray-900 font-bold">{agentPerformance.pagination.total}</span> agents
                        </div>
                        <div className="flex items-center gap-1">
                            <button
                                onClick={() => fetchPerformance(agentPerformance.pagination.page - 1)}
                                disabled={agentPerformance.pagination.page === 1 || performanceLoading}
                                className="p-2 text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg disabled:opacity-30 transition-all cursor-pointer"
                                title="Previous Page"
                            >
                                <FiChevronLeft size={20} />
                            </button>
                            
                            <div className="flex items-center gap-1">
                                {(() => {
                                    const totalPages = agentPerformance.pagination.totalPages;
                                    const currentPage = agentPerformance.pagination.page;
                                    const pages = [];
                                    
                                    if (totalPages <= 7) {
                                        for (let i = 1; i <= totalPages; i++) pages.push(i);
                                    } else {
                                        if (currentPage <= 4) {
                                            pages.push(1, 2, 3, 4, 5, '...', totalPages);
                                        } else if (currentPage >= totalPages - 3) {
                                            pages.push(1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages);
                                        } else {
                                            pages.push(1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages);
                                        }
                                    }

                                    return pages.map((p, i) => (
                                        p === '...' ? (
                                            <span key={`dots-${i}`} className="px-2 text-gray-400">...</span>
                                        ) : (
                                            <button
                                                key={p}
                                                onClick={() => fetchPerformance(p)}
                                                className={`w-9 h-9 flex items-center justify-center text-sm font-bold rounded-lg transition-all cursor-pointer ${
                                                    currentPage === p 
                                                        ? 'bg-indigo-800 text-white shadow-md ring-2 ring-indigo-200' 
                                                        : 'bg-white text-gray-600 border border-gray-200 hover:border-indigo-400 hover:text-indigo-600'
                                                }`}
                                            >
                                                {p}
                                            </button>
                                        )
                                    ));
                                })()}
                            </div>

                            <button
                                onClick={() => fetchPerformance(agentPerformance.pagination.page + 1)}
                                disabled={agentPerformance.pagination.page === agentPerformance.pagination.totalPages || performanceLoading}
                                className="p-2 text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg disabled:opacity-30 transition-all cursor-pointer"
                                title="Next Page"
                            >
                                <FiChevronRight size={20} />
                            </button>
                        </div>
                    </div>
                )}
            </Card>

            {/* Export Selection Modal */}
            <Modal
                isOpen={isExportModalOpen}
                onClose={() => setIsExportModalOpen(false)}
                title="Export Agent Performance"
                size="sm"
            >
                <div className="space-y-4 py-2">
                    <div className="p-4 bg-indigo-50 rounded-xl flex items-start gap-3 border border-indigo-100">
                        <FiFilter className="text-indigo-600 mt-1" size={18} />
                        <div>
                            <h4 className="text-sm font-bold text-indigo-900">Filter Data Range</h4>
                            <p className="text-xs text-indigo-700">Select the timeframe for which you want to export registration counts.</p>
                        </div>
                    </div>

                    <Select
                        label="Timeframe"
                        value={exportRange}
                        onChange={(e) => setExportRange(e.target.value)}
                        options={[
                            { label: 'Last 30 Days', value: '30' },
                            { label: 'Last 60 Days', value: '60' },
                            { label: 'Last 90 Days', value: '90' },
                            { label: 'Last 120 Days', value: '120' },
                            { label: 'Custom Date Range', value: 'custom' },
                            { label: 'All Time (No Filter)', value: 'all' },
                        ]}
                    />

                    {exportRange === 'custom' && (
                        <div className="grid grid-cols-2 gap-4 animate-in fade-in slide-in-from-top-2 duration-300">
                            <Input
                                label="Start Date"
                                type="date"
                                value={customDates.startDate}
                                onChange={(e) => setCustomDates({ ...customDates, startDate: e.target.value })}
                                required
                            />
                            <Input
                                label="End Date"
                                type="date"
                                value={customDates.endDate}
                                onChange={(e) => setCustomDates({ ...customDates, endDate: e.target.value })}
                                required
                                max={new Date().toISOString().split('T')[0]}
                            />
                        </div>
                    )}

                    <div className="flex flex-col gap-2 pt-4">
                        <button
                            onClick={handleProcessExport}
                            disabled={exportLoading}
                            className="w-full h-12 flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition-all shadow-lg shadow-indigo-100 active:scale-95 disabled:bg-indigo-300"
                        >
                            {exportLoading ? (
                                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                            ) : (
                                <FiDownload size={20} />
                            )}
                            {exportLoading ? 'Processing Excel...' : 'Download Excel Report'}
                        </button>
                        <button
                            onClick={() => setIsExportModalOpen(false)}
                            disabled={exportLoading}
                            className="w-full py-2.5 text-sm font-medium text-gray-500 hover:text-gray-700 transition-colors"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            </Modal>
        </div>
    );
};

export default AgentPerformance;
