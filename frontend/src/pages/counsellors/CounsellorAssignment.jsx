import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
    Filter,
    Search,
    Check,
    Save,
    Loader2,
    MapPin,
    Trash2,
    Plus,
    Info,
    X,
    Mail,
    Phone,
    Users
} from 'lucide-react';
import PageHeader from '../../components/layout/PageHeader';
import counsellorService from '../../services/counsellorService';
import { departmentService } from '../../services/departmentService';
import EmailSchedulerService from '../../services/emailSchedulerService';
import { useToast } from '../../components/ui/toast';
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

const CounsellorAssignment = () => {
    const { id } = useParams();
    const toast = useToast();

    const [counsellor, setCounsellor] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const [activeTab, setActiveTab] = useState('departments');
    const [assignedDepts, setAssignedDepts] = useState([]);
    const [assignedAgents, setAssignedAgents] = useState([]);
    const [assignedCities, setAssignedCities] = useState([]);

    const [selectedDeptIds, setSelectedDeptIds] = useState([]);
    const [selectedAgentIds, setSelectedAgentIds] = useState([]);

    const [isAdding, setIsAdding] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState({ open: false, type: null, id: null, label: '' });

    const [allDepartments, setAllDepartments] = useState([]);
    const [agents, setAgents] = useState([]);
    const [agentLoading, setAgentLoading] = useState(false);
    const [filters, setFilters] = useState({
        source: '',
        country: '',
        state: '',
        city: '',
        search: ''
    });

    // Assigned Agents Pagination & Filter
    const [assignedSearch, setAssignedSearch] = useState('');
    const [assignedPage, setAssignedPage] = useState(1);
    const [assignedLimit, setAssignedLimit] = useState(25);
    const [page, setPage] = useState(1);
    const [limit, setLimit] = useState(100);
    const [totalPages, setTotalPages] = useState(1);
    const [totalAgents, setTotalAgents] = useState(0);
    const [matchedIds, setMatchedIds] = useState([]);
    const [stats, setStats] = useState({ sources: [], countries: [], states: [], cities: [] });
    const [masterStats, setMasterStats] = useState({ sources: [], countries: [], states: [], cities: [] });

    const fetchData = useCallback(async (isSilent = false) => {
        if (!isSilent) setLoading(true);
        try {
            const [cDetail, assignments, depts, allStats] = await Promise.all([
                counsellorService.getCounsellorById(id),
                counsellorService.getAssignments(id),
                departmentService.getAllDepartments(),
                EmailSchedulerService.getStats({})
            ]);

            setCounsellor(cDetail.data?.counsellor || cDetail.data || cDetail);

            const deptsList = assignments.data?.assignedDepartments || [];
            const agentsList = assignments.data?.assignedAgents || [];
            const citiesList = assignments.data?.assignedCities || [];

            setAssignedDepts(deptsList);
            setAssignedAgents(agentsList);
            setAssignedCities(citiesList);

            setSelectedDeptIds(deptsList.map((d) => d._id));
            setSelectedAgentIds(agentsList.map((a) => a._id));

            setAllDepartments(depts.data || []);
            setMasterStats(allStats);
            setStats(allStats);
        } catch (error) {
            console.error('Fetch error:', error);
            toast.error('Failed to load assessment data');
        } finally {
            if (!isSilent) setLoading(false);
        }
    }, [id, toast]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const fetchFilteredStats = useCallback(async () => {
        try {
            if (!filters.source && !filters.country && !filters.state && !filters.city) {
                setStats(masterStats);
                return;
            }
            const data = await EmailSchedulerService.getStats(filters);
            setStats({
                sources: filters.source ? data.sources : masterStats.sources,
                countries: filters.country || filters.source ? data.countries : masterStats.countries,
                states: filters.state || filters.country ? data.states : masterStats.states,
                cities: filters.city || filters.state ? data.cities : masterStats.cities
            });
        } catch (error) {
            console.error(error);
        }
    }, [filters, masterStats]);

    useEffect(() => {
        if (isAdding && activeTab === 'agents') fetchFilteredStats();
    }, [isAdding, activeTab, fetchFilteredStats]);

    const performAgentSearch = useCallback(async (pageNum = 1, currentLimit = limit) => {
        setAgentLoading(true);
        try {
            const data = await EmailSchedulerService.filterAgents({ ...filters, page: pageNum, limit: currentLimit });
            setAgents(data.agents || []);
            setTotalPages(data.totalPages || 1);
            setTotalAgents(data.totalAgents || 0);
            setMatchedIds(data.matchedIds || []);
            setPage(pageNum);
            if (currentLimit !== limit) setLimit(currentLimit);
        } catch (error) {
            console.error(error);
        } finally {
            setAgentLoading(false);
        }
    }, [filters, limit]);

    useEffect(() => {
        if (isAdding && activeTab === 'agents') {
            const timer = setTimeout(() => {
                performAgentSearch();
            }, 500);
            return () => clearTimeout(timer);
        }
    }, [isAdding, activeTab, performAgentSearch]);

    const handleFilterChange = (e) => {
        const { name, value } = e.target;
        const newFilters = { ...filters, [name]: value };
        if (name === 'source') {
            newFilters.country = '';
            newFilters.state = '';
            newFilters.city = '';
        } else if (name === 'country') {
            newFilters.state = '';
            newFilters.city = '';
        } else if (name === 'state') {
            newFilters.city = '';
        }
        setFilters(newFilters);
        setPage(1); // Reset page on filter change
    };

    const handleSave = async () => {
        setSaving(true);
        try {
            // Ensure we are sending strings/IDs only
            const finalDeptIds = selectedDeptIds.map(id => String(id));
            const finalAgentIds = selectedAgentIds.map(id => String(id));
            const finalCities = assignedCities.map(c => String(c));

            await Promise.all([
                counsellorService.assignDepartments(id, finalDeptIds),
                counsellorService.assignAgents(id, finalAgentIds),
                counsellorService.assignCities(id, finalCities)
            ]);
            
            toast.success('Assignments updated and saved successfully');
            setIsAdding(false);
            await fetchData(true);
        } catch (error) {
            console.error('Save error:', error);
            toast.error('Failed to save assignments');
        } finally {
            setSaving(false);
        }
    };

    const toggleAgent = (agentId) => {
        if (selectedAgentIds.includes(agentId)) {
            // Removing
            setSelectedAgentIds((prev) => prev.filter((item) => item !== agentId));
            setAssignedAgents((prev) => prev.filter((item) => item._id !== agentId));
        } else {
            // Adding
            setSelectedAgentIds((prev) => [...new Set([...prev, agentId])]);
            // (Note: display list assignedAgents will refresh on fetchData or handleSave)
        }
    };

    const toggleDept = (deptId) => {
        if (selectedDeptIds.includes(deptId)) {
            // Removing
            setSelectedDeptIds((prev) => prev.filter((item) => item !== deptId));
            setAssignedDepts((prev) => prev.filter((item) => item._id !== deptId));
        } else {
            // Adding
            setSelectedDeptIds((prev) => [...new Set([...prev, deptId])]);
        }
    };

    const selectedAgentSet = useMemo(() => new Set(selectedAgentIds), [selectedAgentIds]);
    const isTrueAllSelected = useMemo(() => 
        matchedIds.length > 0 && matchedIds.every(id => selectedAgentSet.has(id)),
    [matchedIds, selectedAgentSet]);

    const handleSelectAllAgents = (e) => {
        if (e) {
            if (e.preventDefault) e.preventDefault();
            if (e.stopPropagation) e.stopPropagation();
            if (e.nativeEvent && e.nativeEvent.stopImmediatePropagation) {
                e.nativeEvent.stopImmediatePropagation();
            }
        }
        
        console.log("handleSelectAllAgents triggered", { isTrueAllSelected, matchedCount: matchedIds?.length });
        
        // Use setTimeout to move the state update out of the immediate event cycle
        // This can prevent some browsers from triggering default actions if the main thread hangs
        setTimeout(() => {
            try {
                if (isTrueAllSelected) {
                    // Unselect ALL matched
                    setSelectedAgentIds((prev) => prev.filter((id) => !matchedIds.includes(String(id))));
                } else {
                    // Select ALL matched
                    const validIds = (matchedIds || []).filter(id => !!id).map(id => String(id));
                    setSelectedAgentIds((prev) => [...new Set([...prev, ...validIds])]);
                }
            } catch (err) {
                console.error("Error in handleSelectAllAgents", err);
            }
        }, 0);

        return false;
    };

    const confirmRemoval = async () => {
        const { type, id: itemId } = confirmDelete;
        try {
            if (type === 'agent') {
                const newIds = selectedAgentIds.filter((id) => id !== itemId);
                setSelectedAgentIds(newIds);
                setAssignedAgents((prev) => prev.filter((item) => item._id !== itemId));
                await counsellorService.assignAgents(id, newIds);
            } else if (type === 'dept') {
                const newIds = selectedDeptIds.filter((id) => id !== itemId);
                setSelectedDeptIds(newIds);
                setAssignedDepts((prev) => prev.filter((item) => item._id !== itemId));
                await counsellorService.assignDepartments(id, newIds);
            } else if (type === 'city') {
                const newCities = assignedCities.filter((c) => c !== itemId);
                setAssignedCities(newCities);
                await counsellorService.assignCities(id, newCities);
            }
            toast.success('Assignment removed and saved successfully');
        } catch (error) {
            console.error('Removal error:', error);
            toast.error('Failed to remove assignment permanently');
            // Optionally refetch data to revert UI on failure
            fetchData(true);
        } finally {
            setConfirmDelete({ open: false, type: null, id: null, label: '' });
        }
    };

    const currentCityKey = filters.country && filters.state && filters.city ? `${filters.country}|${filters.state}|${filters.city}` : null;
    const isCityAssigned = currentCityKey && assignedCities.includes(currentCityKey);

    // Filtered and Paginated Assigned Agents
    const filteredAssignedAgents = useMemo(() => {
        if (!assignedSearch) return assignedAgents;
        const searchLower = assignedSearch.toLowerCase();
        return assignedAgents.filter(agent => 
            agent.uniqueId?.toLowerCase().includes(searchLower) ||
            `${agent.firstName} ${agent.lastName}`.toLowerCase().includes(searchLower) ||
            agent.email?.toLowerCase().includes(searchLower) ||
            agent.companyName?.toLowerCase().includes(searchLower)
        );
    }, [assignedAgents, assignedSearch]);

    const paginatedAssignedAgents = useMemo(() => {
        const start = (assignedPage - 1) * assignedLimit;
        return filteredAssignedAgents.slice(start, start + assignedLimit);
    }, [filteredAssignedAgents, assignedPage, assignedLimit]);

    const totalAssignedPages = Math.ceil(filteredAssignedAgents.length / assignedLimit);

    const toggleCityRule = () => {
        if (!currentCityKey) return;
        setAssignedCities((prev) => (prev.includes(currentCityKey) ? prev.filter((c) => c !== currentCityKey) : [...prev, currentCityKey]));
    };

    if (loading) {
        return (
            <div className="min-h-screen p-4 sm:p-6 bg-slate-50 flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-blue-700 font-semibold">Loading assignment panel...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="p-4 md:p-6 bg-slate-50 min-h-screen">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Counsellors', link: '/counsellors' },
                    { label: 'Assign Access' }
                ]}
            />

            <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 sm:gap-6 mb-6 sm:mb-8">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Assign Access</h1>
                    <p className="text-slate-500 font-medium mt-1">
                        Configure departments, agents and city rules for this counsellor.
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                        <span className="text-xs font-black text-blue-700 bg-blue-100 border border-blue-200 px-2.5 py-1 rounded-lg uppercase tracking-wider">
                            {counsellor?.uniqueId || 'N/A'}
                        </span>
                        <span className="text-sm font-semibold text-slate-600">
                            {counsellor?.firstName} {counsellor?.lastName}
                        </span>
                    </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full xl:w-auto">
                    <button
                        onClick={() => setIsAdding(!isAdding)}
                        className={`inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl font-bold transition-all shadow-sm ${
                            isAdding
                                ? 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                                : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/20'
                        }`}
                    >
                        {isAdding ? <X size={18} /> : <Plus size={18} />}
                        {isAdding ? 'Close Selector' : 'Add Assignments'}
                    </button>
                </div>
            </div>

            <div className="flex p-1 bg-slate-200/50 rounded-xl w-full md:w-fit overflow-x-auto no-scrollbar mb-6">
                <button
                    onClick={() => {
                        setActiveTab('departments');
                        setIsAdding(false);
                    }}
                    className={`shrink-0 flex-1 md:flex-none px-4 sm:px-6 py-2 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${
                        activeTab === 'departments' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                    Departments {selectedDeptIds.length > 0 && `(${selectedDeptIds.length})`}
                </button>
                <button
                    onClick={() => {
                        setActiveTab('agents');
                        setIsAdding(false);
                    }}
                    className={`shrink-0 flex-1 md:flex-none px-4 sm:px-6 py-2 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${
                        activeTab === 'agents' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                    Agent Access {selectedAgentIds.length > 0 && `(${selectedAgentIds.length})`}
                </button>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
                <div className="px-4 sm:px-6 py-4 border-b border-slate-100 bg-slate-50/30 flex items-center justify-between gap-2">
                    <span className="text-xs md:text-sm font-black text-slate-500 uppercase tracking-widest">
                        {activeTab === 'departments' ? 'Department Access' : 'Agent Access'}
                    </span>
                    <span className="text-xs font-bold text-slate-500">
                        {activeTab === 'departments' ? selectedDeptIds.length : assignedAgents.length} Selected
                    </span>
                </div>

                {activeTab === 'agents' && !isAdding && (
                    <div className="px-4 sm:px-6 py-4 border-b border-slate-100 bg-white flex flex-col sm:flex-row items-center justify-between gap-4">
                        <div className="relative w-full sm:w-72 group">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-500" size={16} />
                            <input
                                type="text"
                                placeholder="Search assigned agents..."
                                value={assignedSearch}
                                onChange={(e) => {
                                    setAssignedSearch(e.target.value);
                                    setAssignedPage(1);
                                }}
                                className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:bg-white transition-all"
                            />
                        </div>
                        <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Show:</span>
                            <select
                                value={assignedLimit}
                                onChange={(e) => {
                                    setAssignedLimit(parseInt(e.target.value));
                                    setAssignedPage(1);
                                }}
                                className="bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold py-1.5 px-3 outline-none focus:ring-2 focus:ring-blue-500/20"
                            >
                                {[25, 50, 100, 200, 500].map(val => (
                                    <option key={val} value={val}>{val} per page</option>
                                ))}
                            </select>
                        </div>
                    </div>
                )}

                {activeTab === 'departments' ? (
                    isAdding ? (
                        <div className="p-4 sm:p-6 bg-slate-50">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                                {allDepartments.map((dept) => (
                                    <button
                                        key={dept._id}
                                        type="button"
                                        onClick={() => toggleDept(dept._id)}
                                        className={`p-4 rounded-xl border text-left transition-all flex items-center justify-between ${
                                            selectedDeptIds.includes(dept._id)
                                                ? 'border-blue-200 bg-blue-50'
                                                : 'bg-white border-slate-200 hover:border-blue-300 hover:-translate-y-0.5'
                                        }`}
                                    >
                                        <span className="text-sm font-bold text-slate-800">{dept.name}</span>
                                        {selectedDeptIds.includes(dept._id) && <Check size={18} className="text-blue-600" />}
                                    </button>
                                ))}
                            </div>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="min-w-175 w-full divide-y divide-slate-100">
                                <thead className="bg-slate-50/50">
                                    <tr>
                                        <th className="px-4 sm:px-6 py-4 text-left text-xs font-black text-slate-500 uppercase tracking-widest">Dept Name</th>
                                        <th className="px-4 sm:px-6 py-4 text-center text-xs font-black text-slate-500 uppercase tracking-widest">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="bg-white divide-y divide-slate-100">
                                    {assignedDepts.length > 0 ? (
                                        assignedDepts.map((dept) => (
                                            <tr key={dept._id} className="hover:bg-slate-50/60 transition-colors">
                                                <td className="px-4 sm:px-6 py-4 whitespace-nowrap text-sm font-bold text-slate-900">{dept.name}</td>
                                                <td className="px-4 sm:px-6 py-4 whitespace-nowrap text-center">
                                                    <button
                                                        type="button"
                                                        onClick={() => setConfirmDelete({ open: true, type: 'dept', id: dept._id, label: dept.name })}
                                                        className="p-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
                                                        title="Remove department"
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr>
                                            <td colSpan="2" className="py-20 text-center text-slate-400 font-medium">
                                                No departments assigned.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )
                ) : isAdding ? (
                    <div className="p-4 md:p-6 bg-slate-50 space-y-4">
                        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
                            <div className="flex items-center gap-2 mb-3">
                                <Filter size={18} className="text-blue-600" />
                                <h2 className="text-base font-semibold text-gray-900">Agent Filters</h2>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 p-3 bg-gray-50/50 rounded-lg border border-gray-100/50 mb-4">
                                <div>
                                    <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">Source</label>
                                    <select
                                        name="source"
                                        value={filters.source}
                                        onChange={handleFilterChange}
                                        className="w-full px-4 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700"
                                    >
                                        <option value="">All Sources</option>
                                        {stats.sources.map((s) => (
                                            <option key={s.id} value={s.id}>
                                                {s.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">Country</label>
                                    <select
                                        name="country"
                                        value={filters.country}
                                        onChange={handleFilterChange}
                                        className="w-full px-4 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700"
                                    >
                                        <option value="">All Countries</option>
                                        {(filters.country || filters.source ? stats.countries : masterStats.countries).map((c) => (
                                            <option key={c.name} value={c.name}>
                                                {c.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">State</label>
                                    <select
                                        name="state"
                                        value={filters.state}
                                        onChange={handleFilterChange}
                                        className="w-full px-4 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700"
                                    >
                                        <option value="">All States</option>
                                        {(filters.state || filters.country ? stats.states : masterStats.states).map((s) => (
                                            <option key={s.name} value={s.name}>
                                                {s.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-[10px] font-bold text-gray-400 mb-1.5 uppercase tracking-tight">City</label>
                                    <select
                                        name="city"
                                        value={filters.city}
                                        onChange={handleFilterChange}
                                        className="w-full px-4 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all text-sm font-medium text-gray-700"
                                    >
                                        <option value="">All Cities</option>
                                        {(filters.city || filters.state ? stats.cities : masterStats.cities).map((c) => (
                                            <option key={c.name} value={c.name}>
                                                {c.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="relative group mb-4">
                                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                    <Search className="h-5 w-5 text-gray-400 group-focus-within:text-blue-500 transition-colors" />
                                </div>
                                <input
                                    type="text"
                                    name="search"
                                    value={filters.search}
                                    onChange={handleFilterChange}
                                    placeholder="Search by name, email or ID..."
                                    className="block w-full pl-11 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all shadow-sm"
                                />
                            </div>

                            <div className="p-3 bg-blue-50 rounded-xl border border-blue-100 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6 text-blue-700 text-xs font-bold uppercase tracking-wide">
                                <button
                                    type="button"
                                    onClick={handleSelectAllAgents}
                                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border transition-all ${
                                        isTrueAllSelected 
                                            ? 'bg-blue-600 border-blue-600 text-white' 
                                            : 'bg-white border-blue-200 text-blue-600 hover:bg-blue-50'
                                    }`}
                                >
                                    <div className={`w-4 h-4 border rounded flex items-center justify-center ${isTrueAllSelected ? 'bg-white' : 'bg-transparent border-blue-300'}`}>
                                        {isTrueAllSelected && <Check size={12} className="text-blue-600" />}
                                    </div>
                                    {isTrueAllSelected ? 'Unselect All' : `Select All ${matchedIds.length} Agents`}
                                </button>

                                {filters.city && (
                                    <label className="flex items-center gap-2 cursor-pointer">
                                        <input 
                                            type="checkbox" 
                                            checked={isCityAssigned} 
                                            onChange={toggleCityRule} 
                                            className="accent-blue-600 w-4 h-4" 
                                        />
                                        Assign City Rule
                                    </label>
                                )}
                                <div className="sm:ml-auto flex items-center gap-3">
                                    <div className="flex items-center gap-2">
                                        <span className="text-slate-400">Limit:</span>
                                        <select 
                                            value={limit} 
                                            onChange={(e) => performAgentSearch(1, parseInt(e.target.value))}
                                            className="bg-white border border-slate-200 rounded px-2 py-1 text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                                        >
                                            {[50, 100, 150, 250, 500].map(val => (
                                                <option key={val} value={val}>{val}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <span className="text-slate-500">Page {page} of {totalPages} ({totalAgents} total)</span>
                                    <div className="flex gap-1">
                                        <button 
                                            type="button"
                                            disabled={page <= 1 || agentLoading}
                                            onClick={() => performAgentSearch(page - 1, limit)}
                                            className="px-2 py-1 bg-white border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed"
                                        >
                                            Prev
                                        </button>
                                        <button 
                                            type="button"
                                            disabled={page >= totalPages || agentLoading}
                                            onClick={() => performAgentSearch(page + 1, limit)}
                                            className="px-2 py-1 bg-white border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed"
                                        >
                                            Next
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto overflow-y-auto max-h-120 shadow-sm">
                            <table className="min-w-250 w-full divide-y divide-slate-100">
                                <thead className="bg-slate-50/50 sticky top-0 z-10 border-b border-slate-100">
                                    <tr>
                                        <th className="px-4 sm:px-6 py-3 text-left text-xs font-black text-slate-500 uppercase tracking-widest">
                                            <button
                                                type="button"
                                                onClick={handleSelectAllAgents}
                                                className={`w-5 h-5 rounded border flex items-center justify-center transition-all ${
                                                    isTrueAllSelected ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-300 hover:border-blue-400'
                                                }`}
                                            >
                                                {isTrueAllSelected && <Check size={14} />}
                                            </button>
                                        </th>
                                        <th className="px-4 sm:px-6 py-3 text-left text-xs font-black text-slate-500 uppercase tracking-widest">ID</th>
                                        <th className="px-4 sm:px-6 py-3 text-left text-xs font-black text-slate-500 uppercase tracking-widest">Name</th>
                                        <th className="px-4 sm:px-6 py-3 text-left text-xs font-black text-slate-500 uppercase tracking-widest">Contact</th>
                                        <th className="px-4 sm:px-6 py-3 text-left text-xs font-black text-slate-500 uppercase tracking-widest">Source</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {agentLoading ? (
                                        <tr>
                                            <td colSpan="5" className="py-16 text-center">
                                                <Loader2 className="animate-spin text-blue-600 mx-auto" />
                                            </td>
                                        </tr>
                                    ) : agents.length === 0 ? (
                                        <tr>
                                            <td colSpan="5" className="py-16 text-center text-slate-400 font-medium">
                                                No agents found for selected filters.
                                            </td>
                                        </tr>
                                    ) : (
                                        agents.map((agent, index) => {
                                            const fullName = `${agent.firstName || ''} ${agent.lastName || ''}`.trim() || '-';
                                            const companyName = agent.company_name || agent.companyName || '-';
                                            const location = [agent.city, agent.state, agent.country].filter(Boolean).join(', ') || '-';
                                            const uniqueId = agent.uniqueId || '-';
                                            const source = agent.source?.name || agent.sourceName || agent.source || '-';
                                            const phone =
                                                agent.phone ||
                                                agent.phoneNumber ||
                                                agent.phone_number ||
                                                agent.mobile ||
                                                '';
                                            const phoneCode =
                                                agent.countryCode ||
                                                agent.phoneCountryCode ||
                                                agent.phone_code ||
                                                '';
                                            const contactNumber = phone ? `${phoneCode || ''}${phone}` : '-';

                                            return (
                                                <tr
                                                    key={agent._id}
                                                    onClick={() => toggleAgent(agent._id)}
                                                    className={`cursor-pointer transition-colors ${
                                                        selectedAgentSet.has(agent._id) ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                                                    }`}
                                                >
                                                    <td className="px-4 sm:px-6 py-3">
                                                        <div
                                                            className={`w-4 h-4 border-2 rounded ${
                                                                selectedAgentSet.has(agent._id)
                                                                    ? 'bg-blue-600 border-blue-600'
                                                                    : 'bg-white border-slate-300'
                                                            }`}
                                                        ></div>
                                                    </td>
                                                    <td className="px-4 sm:px-6 py-3 align-top">
                                                        <div className="text-sm font-bold text-slate-800">#{index + 1}</div>
                                                        <div className="text-xs font-semibold text-blue-700">{uniqueId}</div>
                                                    </td>
                                                    <td className="px-4 sm:px-6 py-3 align-top">
                                                        <div className="text-sm font-bold text-slate-800">{fullName}</div>
                                                        <div className="text-sm font-medium text-slate-600 mt-0.5">{companyName}</div>
                                                        <div className="text-sm font-medium text-slate-500 mt-0.5">{location}</div>
                                                    </td>
                                                    <td className="px-4 sm:px-6 py-3 align-top">
                                                        <div className="text-sm font-semibold text-slate-700">{contactNumber}</div>
                                                        <div className="text-sm font-medium text-slate-500 mt-0.5">{agent.email || '-'}</div>
                                                    </td>
                                                    <td className="px-4 sm:px-6 py-3 align-top text-sm font-semibold text-slate-700">
                                                        {source}
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="min-w-250 w-full divide-y divide-slate-100">
                            <thead className="bg-slate-50/50">
                                <tr>
                                    <th className="px-4 sm:px-6 py-4 text-left text-xs font-black text-slate-500 uppercase tracking-widest">Agent ID</th>
                                    <th className="px-4 sm:px-6 py-4 text-left text-xs font-black text-slate-500 uppercase tracking-widest">Agent Profile</th>
                                    <th className="px-4 sm:px-6 py-4 text-left text-xs font-black text-slate-500 uppercase tracking-widest">Contact</th>
                                    <th className="px-4 sm:px-6 py-4 text-left text-xs font-black text-slate-500 uppercase tracking-widest">Source</th>
                                    <th className="px-4 sm:px-6 py-4 text-center text-xs font-black text-slate-500 uppercase tracking-widest">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-slate-100">
                                {assignedCities.length > 0 &&
                                    assignedCities.map((cityKey) => {
                                        const [country, state, city] = cityKey.split('|');
                                        return (
                                            <tr key={cityKey} className="bg-blue-50/40">
                                                <td className="px-4 sm:px-6 py-4 font-black text-blue-600 text-xs uppercase tracking-widest">City Rule</td>
                                                <td className="px-4 sm:px-6 py-4">
                                                    <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                                                        <MapPin size={14} className="text-blue-500" />
                                                        All agents in {city}
                                                    </div>
                                                    <div className="text-[10px] font-black text-blue-500 uppercase tracking-widest mt-0.5">
                                                        Auto-Assign Enabled
                                                    </div>
                                                </td>
                                                <td className="px-4 sm:px-6 py-4 text-xs font-medium text-slate-500">
                                                    {state}, {country}
                                                </td>
                                                <td className="px-4 sm:px-6 py-4 text-xs font-medium text-slate-500">-</td>
                                                <td className="px-4 sm:px-6 py-4 text-center">
                                                    <button
                                                        type="button"
                                                        onClick={() => setConfirmDelete({ open: true, type: 'city', id: cityKey, label: `City Rule: ${city}` })}
                                                        className="p-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
                                                        title="Remove city rule"
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}

                                {paginatedAssignedAgents.length > 0 ? (
                                    paginatedAssignedAgents.map((agent, index) => (
                                        <tr key={agent._id} className="hover:bg-slate-50/70 transition-colors group">
                                            <td className="px-4 sm:px-6 py-4 whitespace-nowrap text-sm font-bold text-blue-600">
                                                <span className="text-slate-400 text-xs font-medium">#{(assignedPage - 1) * assignedLimit + index + 1}</span>
                                                <div className="font-bold">
                                                    {agent.uniqueId ? (
                                                        <Link to={`/agents/view/${agent._id}`} className="text-blue-600 hover:text-blue-800">
                                                            {agent.uniqueId}
                                                        </Link>
                                                    ) : (
                                                        '-'
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-4 sm:px-6 py-4 whitespace-nowrap">
                                                <div className="flex flex-col gap-1">
                                                    <div className="text-sm font-bold text-slate-900">
                                                        {agent.firstName} {agent.lastName}
                                                    </div>
                                                    <div className="flex items-center gap-1 text-sm text-slate-500 font-medium">
                                                        <MapPin size={12} className="text-slate-400" />
                                                        {agent.city}, {agent.state}
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-4 sm:px-6 py-4 whitespace-nowrap">
                                                <div className="flex flex-col gap-1 text-sm text-slate-700">
                                                    <div className="flex items-center gap-1.5 font-bold">
                                                        <Mail size={14} className="text-slate-400" />
                                                        {agent.email}
                                                    </div>
                                                    {(agent.phone || agent.phoneNumber || agent.phone_number || agent.mobile) && (
                                                        <div className="flex items-center gap-1.5 text-xs text-slate-500 font-bold">
                                                            <Phone size={14} className="text-slate-400" />
                                                            {(agent.countryCode || '')}
                                                            {agent.phone || agent.phoneNumber || agent.phone_number || agent.mobile}
                                                        </div>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-4 sm:px-6 py-4 whitespace-nowrap text-sm font-semibold text-slate-700">
                                                {agent.source?.name || agent.sourceName || agent.source || '-'}
                                            </td>
                                            <td className="px-4 sm:px-6 py-4 whitespace-nowrap text-center">
                                                <button
                                                    type="button"
                                                    onClick={() => setConfirmDelete({ 
                                                        open: true, 
                                                        type: 'agent', 
                                                        id: agent._id, 
                                                        label: `${agent.firstName} ${agent.lastName} (${agent.uniqueId || 'No ID'})` 
                                                    })}
                                                    className="p-2 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
                                                    title="Remove agent"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                 ) : (
                                     assignedCities.length === 0 && (
                                         <tr>
                                             <td colSpan="5" className="py-20 text-center text-slate-400 font-medium">
                                                 No agents assigned.
                                             </td>
                                         </tr>
                                     )
                                 )}
                            </tbody>
                        </table>

                        {activeTab === 'agents' && !isAdding && totalAssignedPages > 1 && (
                            <div className="px-6 py-4 bg-slate-50/50 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
                                <span className="text-xs font-bold text-slate-500">
                                    Showing {(assignedPage - 1) * assignedLimit + 1} to {Math.min(assignedPage * assignedLimit, filteredAssignedAgents.length)} of {filteredAssignedAgents.length}
                                </span>
                                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
                                    <button
                                        onClick={() => setAssignedPage(prev => Math.max(1, prev - 1))}
                                        disabled={assignedPage === 1}
                                        className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-bold bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-all shrink-0"
                                    >
                                        Prev
                                    </button>
                                    
                                    {(() => {
                                        const pages = [];
                                        const total = totalAssignedPages;
                                        const current = assignedPage;
                                        
                                        if (total <= 7) {
                                            for (let i = 1; i <= total; i++) pages.push(i);
                                        } else {
                                            if (current <= 4) {
                                                pages.push(1, 2, 3, 4, 5, '...', total);
                                            } else if (current >= total - 3) {
                                                pages.push(1, '...', total - 4, total - 3, total - 2, total - 1, total);
                                            } else {
                                                pages.push(1, '...', current - 1, current, current + 1, '...', total);
                                            }
                                        }

                                        return pages.map((p, i) => (
                                            p === '...' ? (
                                                <span key={`dots-${i}`} className="px-1 text-slate-400 font-bold shrink-0">...</span>
                                            ) : (
                                                <button
                                                    key={p}
                                                    onClick={() => setAssignedPage(p)}
                                                    className={`w-8 h-8 rounded-lg text-xs font-bold transition-all shrink-0 ${
                                                        current === p ? 'bg-blue-600 text-white shadow-sm' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                                                    }`}
                                                >
                                                    {p}
                                                </button>
                                            )
                                        ));
                                    })()}

                                    <button
                                        onClick={() => setAssignedPage(prev => Math.min(totalAssignedPages, prev + 1))}
                                        disabled={assignedPage === totalAssignedPages}
                                        className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs font-bold bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-all shrink-0"
                                    >
                                        Next
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            <div className="mt-6 p-3 bg-blue-50 border border-blue-100 rounded-xl text-xs font-medium text-blue-700 flex flex-col sm:flex-row sm:items-start gap-2">
                <Info size={14} className="mt-0.5 shrink-0" />
                <span>Changes take effect immediately in the counsellor panel. Verify assignments before saving.</span>
                <span className="sm:ml-auto inline-flex items-center gap-1 text-[11px] font-bold text-blue-600">
                    <Users size={12} /> Live access update
                </span>
            </div>

            <div className="mt-6 flex justify-end">
                <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold transition-all shadow-lg shadow-emerald-500/20 disabled:opacity-50"
                >
                    {saving ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}
                    Save Changes
                </button>
            </div>
            <AlertDialog open={confirmDelete.open} onOpenChange={(val) => !val && setConfirmDelete({ ...confirmDelete, open: false })}>
                <AlertDialogContent className="w-[calc(100vw-2rem)] max-w-lg">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-xl font-bold text-slate-900">Confirm Unassignment</AlertDialogTitle>
                        <AlertDialogDescription className="text-slate-500 font-medium">
                            Are you sure you want to remove <span className="text-red-600 font-bold">"{confirmDelete.label}"</span> from this counsellor? This action will take effect locally, and you must click "Save Changes" to persist it.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="mt-6 flex-col-reverse sm:flex-row">
                        <AlertDialogCancel className="rounded-xl font-bold border-slate-200 text-slate-600">Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={confirmRemoval} className="rounded-xl font-bold bg-red-600 hover:bg-red-700 text-white border-none transition-all">
                            Confirm Removal
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default CounsellorAssignment;
