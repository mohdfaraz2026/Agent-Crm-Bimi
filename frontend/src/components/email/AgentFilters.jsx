import React, { useState, useEffect } from 'react';
import { Search, Filter, Loader2 } from 'lucide-react';
import EmailSchedulerService from '../../services/emailSchedulerService';

const DEFAULT_FILTERS = {
    search: '',
    source: '',
    country: '',
    state: '',
    city: '',
    alphabet: ''
};

const AgentFilters = ({ onApply, onReset, loading, initialFilters = DEFAULT_FILTERS }) => {
    const [stats, setStats] = useState({ countries: [], states: [], cities: [], alphabets: [] });
    const [statsLoading, setStatsLoading] = useState(false);
    const [filters, setFilters] = useState(initialFilters);

    useEffect(() => {
        setFilters(initialFilters);
    }, [initialFilters]);

    useEffect(() => {
        const fetchStats = async () => {
            try {
                setStatsLoading(true);
                const data = await EmailSchedulerService.getStats({
                    source: filters.source,
                    country: filters.country,
                    state: filters.state,
                    city: filters.city
                });
                setStats(data);
            } catch (error) {
                console.error('Failed to fetch filter stats');
            } finally {
                setStatsLoading(false);
            }
        };
        fetchStats();
    }, [filters.source, filters.country, filters.state, filters.city]);

    const handleFieldChange = (e) => {
        const { name, value } = e.target;
        const newFilters = { ...filters, [name]: value };

        if (name === 'source') {
            newFilters.country = '';
            newFilters.state = '';
            newFilters.city = '';
            newFilters.alphabet = '';
        }

        if (name === 'country') {
            newFilters.state = '';
            newFilters.city = '';
            newFilters.alphabet = '';
        }

        if (name === 'state') {
            newFilters.city = '';
            newFilters.alphabet = '';
        }

        if (name === 'city') {
            newFilters.alphabet = '';
        }

        setFilters(newFilters);
    };

    const handleApply = () => {
        onApply(filters);
    };

    const handleReset = () => {
        setFilters(DEFAULT_FILTERS);
        onReset(DEFAULT_FILTERS);
    };

    const hasAnySelection = Object.values(filters).some((value) => value !== '');
    const hasScopedFilters = Boolean(filters.source || filters.country || filters.state || filters.city || filters.alphabet);

    return (
        <div className="bg-white rounded-2xl p-4 sm:p-6 shadow-sm border border-gray-100 mb-6">
            <div className="flex items-center justify-between mb-4 gap-3">
                <div className="flex items-center space-x-2">
                    <Filter className="w-5 h-5 text-indigo-600" />
                    <h2 className="text-lg font-semibold text-gray-900">Search reciepients</h2>
                </div>
                {(loading || statsLoading) && <Loader2 className="w-5 h-5 animate-spin text-indigo-600" />}
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4 sm:gap-6 pt-2 border-t border-gray-50">
                <div>
                    <label className="block text-[11px] font-bold text-gray-400 mb-2 uppercase tracking-tighter">Source</label>
                    <select
                        name="source"
                        value={filters.source}
                        onChange={handleFieldChange}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer font-medium text-gray-900"
                    >
                        <option value="">All Sources</option>
                        {(stats.sources || []).map((item) => (
                            <option key={item.id} value={item.id}>
                                {item.name} ({item.count})
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label className="block text-[11px] font-bold text-gray-400 mb-2 uppercase tracking-tighter">Country</label>
                    <select 
                        name="country" 
                        value={filters.country} 
                        onChange={handleFieldChange}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer font-medium text-gray-900"
                    >
                        <option value="">All Countries</option>
                        {stats.countries.map(item => (
                            <option key={item.name} value={item.name}>
                                {item.name} ({item.count})
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label className="block text-[11px] font-bold text-gray-400 mb-2 uppercase tracking-tighter">State</label>
                    <select 
                        name="state" 
                        value={filters.state} 
                        onChange={handleFieldChange}
                        disabled={!filters.country}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer font-medium text-gray-900 disabled:opacity-60 disabled:cursor-not-allowed"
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
                    <label className="block text-[11px] font-bold text-gray-400 mb-2 uppercase tracking-tighter">City</label>
                    <select 
                        name="city" 
                        value={filters.city} 
                        onChange={handleFieldChange}
                        disabled={!filters.state}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer font-medium text-gray-900 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                        <option value="">All Cities</option>
                        {stats.cities.map(item => (
                            <option key={item.name} value={item.name}>
                                {item.name} ({item.count})
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label className="block text-[11px] font-bold text-gray-400 mb-2 uppercase tracking-tighter">By Name Alphabet</label>
                    <select 
                        name="alphabet" 
                        value={filters.alphabet} 
                        onChange={handleFieldChange}
                        disabled={!filters.city}
                        className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer font-medium text-gray-900 disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                        <option value="">All Agents</option>
                        {stats.alphabets.map(item => (
                            <option key={item.char} value={item.char}>
                                {item.char} ({item.count})
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            <div className="mt-6">
                <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                        <Search className="h-5 w-5 text-gray-400 group-focus-within:text-indigo-500 transition-colors" />
                    </div>
                    <input
                        type="text"
                        name="search"
                        value={filters.search}
                        onChange={handleFieldChange}
                        autoComplete="off"
                        placeholder="Search by ID, Name, Email or Phone Number..."
                        className="block w-full pl-11 pr-4 py-4 bg-gray-50 border-2 border-gray-100 rounded-2xl text-base font-medium text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 focus:bg-white transition-all shadow-sm"
                    />
                    <div className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none">
                        <span className="text-[10px] font-bold text-gray-400 border border-gray-200 px-1.5 py-0.5 rounded-lg uppercase tracking-tight bg-white">Global Search</span>
                    </div>
                </div>
            </div>

            <div className="mt-4 flex flex-col sm:flex-row sm:flex-wrap gap-3">
                <button
                    type="button"
                    onClick={handleApply}
                    disabled={loading || statsLoading}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                >
                    Apply Filters
                </button>
                <button
                    type="button"
                    onClick={handleReset}
                    disabled={!hasAnySelection || loading}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-gray-300 bg-white text-gray-700 text-sm font-semibold hover:bg-gray-50 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                >
                    Reset Filters
                </button>
            </div>

            <div className="mt-4 p-3 bg-indigo-50 rounded-xl border border-indigo-100 flex items-start text-indigo-700 text-sm">
                <Search className="w-4 h-4 mr-2 mt-0.5 shrink-0" />
                <span>
                    {hasScopedFilters
                        ? 'Global search will work only within the selected Source/Country/State/City/Alphabet scope.'
                        : 'If no scope filter is active, global search will run across all agents.'}
                </span>
            </div>
        </div>
    );
};

export default AgentFilters;
