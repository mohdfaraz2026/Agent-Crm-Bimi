import React from 'react';
import { User, Mail, MapPin, Hash, CheckSquare, Square } from 'lucide-react';

const AgentTable = ({ agents, selectedIds, onToggleSelect, onSelectAll }) => {
    const isAllSelected = agents.length > 0 && agents.every(agent => selectedIds.includes(agent._id));

    return (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mb-6">
            <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-gray-50/50">
                <div className="flex items-center space-x-2 min-w-0">
                    <User className="w-5 h-5 text-gray-400" />
                    <h3 className="font-bold text-gray-900 truncate">Found {agents.length} Agents</h3>
                </div>
                <button
                    onClick={onSelectAll}
                    className="flex items-center text-sm font-bold text-indigo-600 hover:text-indigo-700 transition-colors self-start sm:self-auto"
                >
                    {isAllSelected ? (
                        <CheckSquare className="w-5 h-5 mr-1" />
                    ) : (
                        <Square className="w-5 h-5 mr-1" />
                    )}
                    Select All Visible
                </button>
            </div>

            <div className="md:hidden divide-y divide-gray-100">
                {agents.map((agent) => (
                    <div
                        key={agent._id}
                        className={`p-4 cursor-pointer transition-colors ${selectedIds.includes(agent._id) ? 'bg-indigo-50/50' : 'bg-white'}`}
                        onClick={() => onToggleSelect(agent._id)}
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start space-x-3 min-w-0">
                                <div className="bg-gray-200 text-gray-600 w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs shrink-0">
                                    {agent.firstName.charAt(0)}
                                </div>
                                <div className="min-w-0">
                                    <div className="font-bold text-gray-900 text-base truncate">{agent.firstName} {agent.lastName}</div>
                                    <div className="text-xs text-gray-400 uppercase tracking-tighter">Verified Agent</div>
                                </div>
                            </div>
                            <div className="shrink-0">
                                {selectedIds.includes(agent._id) ? (
                                    <CheckSquare className="w-5 h-5 text-indigo-600" />
                                ) : (
                                    <Square className="w-5 h-5 text-gray-300" />
                                )}
                            </div>
                        </div>

                        <div className="mt-3 grid grid-cols-1 gap-2 text-sm">
                            <div className="flex items-center text-gray-600 min-w-0">
                                <Hash className="w-3 h-3 mr-1 text-gray-400 shrink-0" />
                                <span className="font-mono text-sm bg-gray-100/70 px-2 py-0.5 rounded border border-gray-200 truncate">{agent.uniqueId || 'NO_ID'}</span>
                            </div>
                            <div className="flex items-center text-gray-600 min-w-0">
                                <Mail className="w-3 h-3 mr-2 text-gray-400 shrink-0" />
                                <span className="truncate">{agent.email}</span>
                            </div>
                            <div className="flex items-center text-gray-600 min-w-0">
                                <MapPin className="w-3 h-3 mr-1 text-gray-400 shrink-0" />
                                <span className="truncate">{agent.state}, {agent.country}</span>
                            </div>
                        </div>
                    </div>
                ))}
                {agents.length === 0 && (
                    <div className="px-6 py-10 text-center text-gray-400 italic text-sm">
                        No agents found matching the filters.
                    </div>
                )}
            </div>

            <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[800px]">
                    <thead className="bg-gray-50/50 text-gray-500 text-xs uppercase tracking-widest font-bold">
                        <tr>
                            <th className="px-6 py-4 w-12 text-center whitespace-nowrap">Select</th>
                            <th className="px-6 py-4 whitespace-nowrap">Agent Name</th>
                            <th className="px-6 py-4 whitespace-nowrap">Unique ID</th>
                            <th className="px-6 py-4 whitespace-nowrap">Contact Info</th>
                            <th className="px-6 py-4 text-right whitespace-nowrap">Location</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {agents.map((agent) => (
                            <tr 
                                key={agent._id} 
                                className={`hover:bg-indigo-50/30 transition-colors cursor-pointer ${
                                    selectedIds.includes(agent._id) ? 'bg-indigo-50/50' : ''
                                }`}
                                onClick={() => onToggleSelect(agent._id)}
                            >
                                <td className="px-6 py-4 text-center">
                                    <div className="flex justify-center">
                                        {selectedIds.includes(agent._id) ? (
                                            <CheckSquare className="w-5 h-5 text-indigo-600" />
                                        ) : (
                                            <Square className="w-5 h-5 text-gray-300" />
                                        )}
                                    </div>
                                </td>
                                <td className="px-6 py-4">
                                    <div className="flex items-center space-x-3">
                                        <div className="bg-gray-200 text-gray-600 w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs">
                                            {agent.firstName.charAt(0)}
                                        </div>
                                        <div>
                                            <div className="font-bold text-gray-900 text-sm">{agent.firstName} {agent.lastName}</div>
                                            <div className="text-[11px] text-gray-400 uppercase tracking-tighter">Verified Agent</div>
                                        </div>
                                    </div>
                                </td>
                                <td className="px-6 py-4">
                                    <div className="flex items-center text-xs font-mono bg-gray-100/50 w-fit px-2 py-1 rounded text-gray-600 border border-gray-200">
                                        <Hash className="w-3 h-3 mr-1 text-gray-400" />
                                        {agent.uniqueId || 'NO_ID'}
                                    </div>
                                </td>
                                <td className="px-6 py-4">
                                    <div className="flex items-center text-sm text-gray-600">
                                        <Mail className="w-3 h-3 mr-2 text-gray-400" />
                                        {agent.email}
                                    </div>
                                </td>
                                <td className="px-6 py-4 text-right">
                                    <div className="flex items-center justify-end text-sm text-gray-600">
                                        <MapPin className="w-3 h-3 mr-1 text-gray-400" />
                                        {agent.state}, {agent.country}
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {agents.length === 0 && (
                            <tr>
                                <td colSpan="5" className="px-6 py-12 text-center text-gray-400 italic">
                                    No agents found matching the filters.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
            
            {agents.length > 0 && (
                <div className="p-4 bg-gray-50 border-t border-gray-100 flex items-center justify-between">
                    <div className="text-sm font-medium text-gray-600">
                        <span className="text-indigo-600 font-bold">{selectedIds.length}</span> of <span className="font-bold">{agents.length}</span> agents selected for scheduling.
                    </div>
                </div>
            )}
        </div>
    );
};

export default AgentTable;
