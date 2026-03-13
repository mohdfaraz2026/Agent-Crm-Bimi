import React, { useState, useEffect } from 'react';
import { Search, Filter, Loader2 } from 'lucide-react';
import EmailSchedulerService from '../../services/emailSchedulerService';

const AgentFilters = ({ onSearch, onChange, loading }) => {
    const [stats, setStats] = useState({ states: [], alphabets: [] });
    const [filters, setFilters] = useState({
        search: '',
        alphabet: '',
        state: '',
        country: 'India'
    });

    useEffect(() => {
        const fetchStats = async () => {
            try {
                const data = await EmailSchedulerService.getStats();
                setStats(data);
            } catch (error) {
                console.error('Failed to fetch filter stats');
            }
        };
        fetchStats();
    }, []);

    const handleChange = (e) => {
        const { name, value } = e.target;
        const newFilters = { ...filters, [name]: value };
        setFilters(newFilters);
        // Real-time search
        onChange(newFilters);
    };

    return (
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 mb-6">
            <div className="flex items-center justify-between mb-4">
                <div className="flex items-center space-x-2">
                    <Filter className="w-5 h-5 text-indigo-600" />
                    <h2 className="text-lg font-semibold text-gray-900">Search reciepients</h2>
                </div>
                {loading && <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />}
            </div>

            <div className="mb-6">
                <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                        <Search className="h-5 w-5 text-gray-400 group-focus-within:text-indigo-500 transition-colors" />
                    </div>
                    <input
                        type="text"
                        name="search"
                        value={filters.search}
                        onInput={handleChange}
                        autoComplete="off"
                        placeholder="Search by ID, Name, Email or Phone Number..."
                        className="block w-full pl-11 pr-4 py-4 bg-gray-50 border-2 border-gray-100 rounded-2xl text-base font-medium text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 focus:bg-white transition-all shadow-sm"
                    />
                    <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none">
                        <span className="text-[10px] font-bold text-gray-400 border border-gray-200 px-1.5 py-0.5 rounded-lg uppercase tracking-tight bg-white">Global Search</span>
                    </div>
                </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2 border-t border-gray-50">
                <div>
                    <label className="block text-[11px] font-bold text-gray-400 mb-2 uppercase tracking-tighter">By Name Alphabet</label>
                    <select 
                        name="alphabet" 
                        value={filters.alphabet} 
                        onChange={handleChange}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer font-medium text-gray-900"
                    >
                        <option value="">All Agents</option>
                        {stats.alphabets.map(item => (
                            <option key={item.char} value={item.char}>
                                {item.char} ({item.count})
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label className="block text-[11px] font-bold text-gray-400 mb-2 uppercase tracking-tighter">By State</label>
                    <select 
                        name="state" 
                        value={filters.state} 
                        onChange={handleChange}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer font-medium text-gray-900"
                    >
                        <option value="">All States</option>
                        {stats.states.map(item => (
                            <option key={item.name} value={item.name}>
                                {item.name} ({item.count})
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label className="block text-[11px] font-bold text-gray-400 mb-2 uppercase tracking-tighter">Country Scope</label>
                    <select 
                        name="country" 
                        value={filters.country} 
                        onChange={handleChange}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer font-medium text-gray-900"
                    >
                        <option value="India">India</option>
                    </select>
                </div>
            </div>

            <div className="mt-4 p-3 bg-indigo-50 rounded-xl border border-indigo-100 flex items-center text-indigo-700 text-sm">
                <Search className="w-4 h-4 mr-2" />
                Select any filter to search agents. You can select specific agents from the list below.
            </div>
        </div>
    );
};

export default AgentFilters;
