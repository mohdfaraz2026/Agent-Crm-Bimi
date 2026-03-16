import React, { useState, useEffect } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
    DialogDescription,
} from "../../../components/ui/dialog";
import { Search, Check, User, Mail, Shield, X, Users } from 'lucide-react';
import axios from 'axios';
import apiClient from '../../../services/apiClient';
import { useToast } from '../../../components/ui/toast';

const AgentAssignmentModal = ({ open, onOpenChange, selectedUniversityIds, onAssignmentComplete }) => {
    const toast = useToast();
    const [agents, setAgents] = useState([]);
    const [loading, setLoading] = useState(false);
    const [search, setSearch] = useState('');
    const [selectedAgentIds, setSelectedAgentIds] = useState([]);
    const [initiallyAssignedIds, setInitiallyAssignedIds] = useState([]);
    const [assigning, setAssigning] = useState(false);
    const [activeTab, setActiveTab] = useState('unassigned'); // 'unassigned' | 'assigned'

    const isEditMode = selectedUniversityIds?.length === 1;

    useEffect(() => {
        if (open) {
            fetchAgents();
            if (isEditMode) {
                fetchExistingAssignments();
            } else {
                setSelectedAgentIds([]);
                setInitiallyAssignedIds([]);
                setActiveTab('unassigned');
            }
        }
    }, [open, selectedUniversityIds]);

    const fetchAgents = async () => {
        setLoading(true);
        try {
            // Fetching all approved agents for selection
            const response = await apiClient.get('/agents?limit=1000&status=approved');
            setAgents(response.data.data || []);
        } catch (error) {
            console.error('Error fetching agents:', error);
            toast.error('Failed to load agents');
        } finally {
            if (!isEditMode) setLoading(false);
        }
    };

    const fetchExistingAssignments = async () => {
        try {
            const universityId = selectedUniversityIds[0];
            const response = await apiClient.get(`/agent-university/university/${universityId}/agents`);
            const assignedAgentIds = (response.data.data || []).map(a =>
                typeof a.agentId === 'object' ? String(a.agentId._id) : String(a.agentId)
            );
            setSelectedAgentIds(assignedAgentIds);
            setInitiallyAssignedIds(assignedAgentIds);
            if (assignedAgentIds.length > 0) setActiveTab('assigned');
        } catch (error) {
            console.error('Error fetching existing assignments:', error);
            toast.error('Failed to load existing assignments');
        } finally {
            setLoading(false);
        }
    };

    const toggleAgent = (id) => {
        const sid = String(id);
        setSelectedAgentIds(prev =>
            prev.includes(sid) ? prev.filter(aid => aid !== sid) : [...prev, sid]
        );
    };

    const handleSelectAll = () => {
        const filteredAgentIds = filteredAgents.map(a => String(a._id));
        const allSelected = filteredAgentIds.every(id => selectedAgentIds.includes(id));

        if (allSelected) {
            setSelectedAgentIds(prev => prev.filter(id => !filteredAgentIds.includes(id)));
        } else {
            setSelectedAgentIds(prev => Array.from(new Set([...prev, ...filteredAgentIds])));
        }
    };

    const handleAssign = async () => {
        setAssigning(true);
        try {
            if (isEditMode) {
                // Sync specific university agents
                await apiClient.post(`/agent-university/university/${selectedUniversityIds[0]}/sync-agents`, {
                    agentIds: selectedAgentIds
                });
                toast.success('Agent assignments updated successfully');
            } else {
                // Bulk assign to multiple universities
                if (selectedAgentIds.length === 0) {
                    toast.error('Please select at least one agent');
                    setAssigning(false);
                    return;
                }
                await apiClient.post('/agent-university/univerity-broucher-bulk-assign', {
                    universityIds: selectedUniversityIds,
                    agentIds: selectedAgentIds
                });
                toast.success('Assignment completed successfully');
            }
            onAssignmentComplete();
            onOpenChange(false);
        } catch (error) {
            console.error('Assignment error:', error);
            toast.error(error.response?.data?.message || 'Failed to update assignments');
        } finally {
            setAssigning(false);
        }
    };

    const filteredAgents = agents.filter(agent => {
        const name = `${agent.firstName} ${agent.lastName}`.toLowerCase();
        const email = agent.email.toLowerCase();
        const company = (agent.companyName || '').toLowerCase();
        const query = search.toLowerCase();
        const matchesSearch = name.includes(query) || email.includes(query) || company.includes(query);

        if (!matchesSearch) return false;

        const isInitiallyAssigned = initiallyAssignedIds.includes(String(agent._id));
        return activeTab === 'assigned' ? isInitiallyAssigned : !isInitiallyAssigned;
    });

    const unassignedCount = agents.filter(a => !initiallyAssignedIds.includes(String(a._id))).length;
    const assignedCount = initiallyAssignedIds.length;

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[700px] h-[80vh] flex flex-col p-0">
                <DialogHeader className="p-6 pb-2">
                    <DialogTitle className="flex items-center gap-2">
                        <Users className="h-5 w-5 text-indigo-600" />
                        {isEditMode ? 'Manage Assignments' : 'Assign to Agents'}
                    </DialogTitle>
                    <DialogDescription className="text-sm text-gray-500">
                        {isEditMode
                            ? 'Update agent access for this university. Deselecting an agent will revoke their access.'
                            : `Assign ${selectedUniversityIds.length} universities to selected agents.`
                        }
                    </DialogDescription>
                </DialogHeader>

                <div className="px-6 py-2">
                    <div className="flex border-b border-gray-200 mb-4">
                        <button
                            onClick={() => setActiveTab('unassigned')}
                            className={`px-4 py-2 text-sm font-bold transition-all relative ${activeTab === 'unassigned'
                                ? 'text-indigo-600'
                                : 'text-gray-500 hover:text-gray-700'
                                }`}
                        >
                            Un-assigned ({unassignedCount})
                            {activeTab === 'unassigned' && (
                                <div className="absolute bottom-0 left-0 w-full h-0.5 bg-indigo-600 rounded-t-full"></div>
                            )}
                        </button>
                        <button
                            onClick={() => setActiveTab('assigned')}
                            className={`px-4 py-2 text-sm font-bold transition-all relative ${activeTab === 'assigned'
                                ? 'text-indigo-600'
                                : 'text-gray-500 hover:text-gray-700'
                                }`}
                        >
                            Assigned ({assignedCount})
                            {activeTab === 'assigned' && (
                                <div className="absolute bottom-0 left-0 w-full h-0.5 bg-indigo-600 rounded-t-full"></div>
                            )}
                        </button>
                    </div>

                    <div className="flex items-center gap-4">
                        <div className="relative flex-1">
                            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                            <input
                                type="text"
                                placeholder={`Search ${activeTab} agents...`}
                                className="w-full pl-10 pr-4 py-2 border border-gray-300 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm rounded-lg"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                        <button
                            type="button"
                            onClick={handleSelectAll}
                            className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors cursor-pointer whitespace-nowrap"
                        >
                            {filteredAgents.length > 0 && filteredAgents.every(a => selectedAgentIds.includes(a._id)) ? 'Deselect All' : 'Select All'}
                        </button>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto px-6 py-4">
                    {loading ? (
                        <div className="flex justify-center items-center h-full">
                            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
                        </div>
                    ) : filteredAgents.length > 0 ? (
                        <div className="border border-gray-200 rounded-xl overflow-hidden shadow-sm">
                            <div className="overflow-x-auto min-w-full">
                                <table className="w-full text-left border-collapse table-auto">
                                    <thead className="bg-gray-50 text-[10px] font-bold text-gray-400 uppercase tracking-widest border-b border-gray-200">
                                        <tr>
                                            <th className="px-4 py-3 w-12 text-center">Select</th>
                                            <th className="px-4 py-3 min-w-[150px]">Agent Name</th>
                                            <th className="px-4 py-3 min-w-[120px]">Company</th>
                                            <th className="px-4 py-3 min-w-[180px]">Email</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 bg-white">
                                        {filteredAgents.map(agent => (
                                            <tr
                                                key={agent._id}
                                                onClick={() => toggleAgent(agent._id)}
                                                className={`
                                                    cursor-pointer transition-colors
                                                    ${selectedAgentIds.includes(agent._id)
                                                        ? 'bg-indigo-50/50 hover:bg-indigo-50'
                                                        : 'hover:bg-gray-50'
                                                    }
                                                `}
                                            >
                                                <td className="px-4 py-3 text-center">
                                                    <input
                                                        type="checkbox"
                                                        className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                                                        checked={selectedAgentIds.includes(agent._id)}
                                                        readOnly // Handled by tr onClick
                                                    />
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="flex items-center gap-3">
                                                        <div className={`p-1.5 rounded-full ${selectedAgentIds.includes(agent._id) ? 'bg-indigo-100' : 'bg-gray-100'}`}>
                                                            <User className={`h-3.5 w-3.5 ${selectedAgentIds.includes(agent._id) ? 'text-indigo-600' : 'text-gray-500'}`} />
                                                        </div>
                                                        <span className="font-bold text-gray-900 text-sm whitespace-nowrap">
                                                            {agent.firstName} {agent.lastName}
                                                        </span>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="flex items-center gap-1.5 text-xs text-gray-600 font-medium whitespace-nowrap">
                                                        <Shield size={12} className="text-gray-400" />
                                                        {agent.companyName || 'N/A'}
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="flex items-center gap-1.5 text-xs text-gray-500 whitespace-nowrap">
                                                        <Mail size={12} className="text-gray-400" />
                                                        {agent.email}
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    ) : (
                        <div className="flex flex-col items-center justify-center h-full text-gray-500">
                            <Users className="h-10 w-10 mb-2 opacity-20" />
                            <p>No agents found matching your search.</p>
                        </div>
                    )}
                </div>

                <DialogFooter className="p-6 border-t bg-gray-50 rounded-b-lg">
                    <div className="flex items-center justify-between w-full">
                        <div className="text-sm font-medium text-gray-600">
                            {selectedAgentIds.length} Agents Selected
                        </div>
                        <div className="flex gap-3">
                            <button
                                type="button"
                                onClick={() => onOpenChange(false)}
                                className="px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition-colors cursor-pointer"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleAssign}
                                disabled={assigning || (!isEditMode && selectedAgentIds.length === 0)}
                                className={`cursor-pointer px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium min-w-[140px] flex items-center justify-center transition-all ${assigning || (!isEditMode && selectedAgentIds.length === 0) ? 'opacity-50 cursor-not-allowed' : 'hover:bg-indigo-700'}`}
                            >
                                {assigning ? (
                                    <>
                                        <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent mr-2"></div>
                                        {isEditMode ? 'Updating...' : 'Assigning...'}
                                    </>
                                ) : (
                                    isEditMode ? 'Update Assignments' : 'Assign Selected'
                                )}
                            </button>
                        </div>
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};

export default AgentAssignmentModal;
