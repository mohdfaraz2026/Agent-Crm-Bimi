import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { FiGlobe, FiArrowRight, FiSearch, FiInbox } from 'react-icons/fi';
import { MdSchool } from 'react-icons/md';
import PageHeader from '../../components/layout/PageHeader';
import apiClient from '../../services/apiClient';
import { useToast } from '../../components/ui/toast';
import { ROLES } from '../../utils/constants';

const AgentFeeUniversities = () => {
    const navigate = useNavigate();
    const toast = useToast();
    const { user } = useSelector((state) => state.auth);
    const [universities, setUniversities] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');

    const isAgent = user?.role === ROLES.AGENT || user?.role === ROLES.AGENT_STAFF;

    useEffect(() => {
        const fetchUniversities = async () => {
            try {
                setLoading(true);
                const res = await apiClient.get('/fee-structures/my-universities');
                if (res.data.success) setUniversities(res.data.data || []);
            } catch {
                toast.error('Failed to load universities');
            } finally {
                setLoading(false);
            }
        };
        fetchUniversities();
    }, []);

    const filtered = useMemo(() => {
        const q = search.toLowerCase();
        return universities.filter(
            (u) => u.name?.toLowerCase().includes(q) || u.country?.toLowerCase().includes(q)
        );
    }, [universities, search]);

    // Group by country
    const grouped = useMemo(() => {
        const map = {};
        filtered.forEach((u) => {
            const key = u.country || 'Other';
            if (!map[key]) map[key] = [];
            map[key].push(u);
        });
        return map;
    }, [filtered]);

    return (
        <div className="min-h-screen bg-gray-50">
            <div className="p-4 sm:p-6">
                <PageHeader
                    breadcrumbs={[
                        { label: 'Dashboard', link: '/dashboard' },
                        { label: 'Fee Structure' }
                    ]}
                />

                {/* Title row + search */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight uppercase">Fee Structure</h1>
                        <p className="text-gray-500 text-sm font-medium mt-1">
                            {loading ? 'Loading…' : `${universities.length} universit${universities.length === 1 ? 'y' : 'ies'} assigned`}
                        </p>
                    </div>
                    <div className="relative w-full sm:w-72">
                        <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                        <input
                            type="text"
                            placeholder="Search university or country…"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="w-full pl-9 pr-4 py-2.5 text-sm border border-gray-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-sm"
                        />
                    </div>
                </div>

                {/* Stats strip */}
                {!loading && universities.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-7">
                        <StatCard
                            label="Total Universities"
                            value={universities.length}
                            color="blue"
                        />
                        <StatCard
                            label="Type"
                            value={isAgent ? 'B2B' : 'B2C'}
                            color={isAgent ? 'purple' : 'green'}
                        />
                        <StatCard
                            label="Countries"
                            value={[...new Set(universities.map((u) => u.country).filter(Boolean))].length}
                            color="orange"
                            className="col-span-2 sm:col-span-1"
                        />
                    </div>
                )}

                {loading ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {Array.from({ length: 6 }).map((_, i) => (
                            <div key={i} className="bg-white rounded-2xl border border-gray-100 p-5 animate-pulse">
                                <div className="flex items-center gap-3 mb-4">
                                    <div className="w-12 h-12 bg-gray-100 rounded-xl" />
                                    <div className="flex-1">
                                        <div className="h-4 bg-gray-200 rounded w-3/4 mb-2" />
                                        <div className="h-3 bg-gray-100 rounded w-1/2" />
                                    </div>
                                </div>
                                <div className="h-9 bg-gray-100 rounded-xl" />
                            </div>
                        ))}
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-28 text-center">
                        <div className="w-16 h-16 rounded-2xl bg-gray-100 flex items-center justify-center mb-4">
                            <FiInbox className="w-8 h-8 text-gray-300" />
                        </div>
                        <p className="text-gray-700 font-semibold text-base">
                            {universities.length === 0 ? 'No universities assigned yet' : 'No results found'}
                        </p>
                        <p className="text-gray-400 text-sm mt-1">
                            {universities.length === 0
                                ? 'Contact your admin to get universities assigned to you'
                                : 'Try a different search term'}
                        </p>
                    </div>
                ) : (
                    <div className="space-y-7">
                        {Object.entries(grouped).map(([country, univList]) => (
                            <div key={country}>
                                {/* Country heading */}
                                <div className="flex items-center gap-2 mb-3">
                                    <FiGlobe className="w-4 h-4 text-gray-400" />
                                    <span className="text-xs font-bold text-gray-500 uppercase tracking-widest">{country}</span>
                                    <span className="text-xs text-gray-400">({univList.length})</span>
                                    <div className="flex-1 h-px bg-gray-100 ml-1" />
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {univList.map((univ) => (
                                        <UniversityCard
                                            key={univ._id}
                                            university={univ}
                                            isAgent={isAgent}
                                            onView={() => navigate(`/agent/fee-structures/${univ.university_id}`)}
                                        />
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

/* ── Stat Card ── */
const colorMap = {
    blue:   { bg: 'bg-blue-50',   text: 'text-blue-700',   val: 'text-blue-900' },
    purple: { bg: 'bg-purple-50', text: 'text-purple-600', val: 'text-purple-900' },
    green:  { bg: 'bg-emerald-50',text: 'text-emerald-600',val: 'text-emerald-900' },
    orange: { bg: 'bg-orange-50', text: 'text-orange-600', val: 'text-orange-900' },
};
const StatCard = ({ label, value, color = 'blue', className = '' }) => {
    const c = colorMap[color];
    return (
        <div className={`${c.bg} rounded-2xl px-5 py-4 ${className}`}>
            <p className={`text-xs font-semibold uppercase tracking-wide ${c.text}`}>{label}</p>
            <p className={`text-2xl font-black mt-1 ${c.val}`}>{value}</p>
        </div>
    );
};

/* ── University Card ── */
const UniversityCard = ({ university, isAgent, onView }) => (
    <div
        onClick={onView}
        className="group bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md hover:border-blue-100 transition-all duration-200 cursor-pointer overflow-hidden"
    >
        {/* Accent top bar */}
        <div className={`h-1 w-full ${isAgent ? 'bg-linear-to-r from-purple-400 to-purple-600' : 'bg-linear-to-r from-emerald-400 to-emerald-600'}`} />

        <div className="p-5">
            <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-blue-50 flex items-center justify-center shrink-0 group-hover:bg-blue-100 transition-colors">
                    <MdSchool className="w-5 h-5 text-blue-600" />
                </div>
                <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-bold text-gray-900 leading-snug line-clamp-2 group-hover:text-blue-700 transition-colors">
                        {university.name}
                    </h3>
                    <div className="flex items-center gap-1.5 mt-1">
                        <FiGlobe className="w-3 h-3 text-gray-400 shrink-0" />
                        <span className="text-xs text-gray-400">{university.country}</span>
                    </div>
                </div>
                <span className={`shrink-0 text-xs font-bold px-2 py-0.5 rounded-full ${isAgent ? 'bg-purple-50 text-purple-700' : 'bg-emerald-50 text-emerald-700'}`}>
                    {isAgent ? 'B2B' : 'B2C'}
                </span>
            </div>

            <div className="mt-4 flex items-center justify-between">
                <span className="text-xs text-gray-400 font-medium">View fee details</span>
                <div className="w-7 h-7 rounded-full bg-blue-50 group-hover:bg-blue-600 flex items-center justify-center transition-colors">
                    <FiArrowRight className="w-3.5 h-3.5 text-blue-600 group-hover:text-white transition-colors" />
                </div>
            </div>
        </div>
    </div>
);

export default AgentFeeUniversities;
