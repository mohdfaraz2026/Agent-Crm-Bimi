import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { ArrowLeft, Save, Loader2 } from 'lucide-react';
import PageHeader from '../components/layout/PageHeader';
import SearchableSelect from '../components/ui/SearchableSelect';
import apiClient from '../services/apiClient';
import { useToast } from '../components/ui/toast';

const API_BASE = import.meta.env.VITE_SEARCH_API_URL || 'https://admin.educationmalaysia.in/api';
const ENABLE_EXTERNAL_API = import.meta.env.VITE_ENABLE_EXTERNAL_API !== 'false';

const FeeStructureCreate = () => {
    const navigate = useNavigate();
    const { success, showError } = useToast();
    
    const [countries, setCountries] = useState([]);
    const [universities, setUniversities] = useState([]); 
    const [filteredUniversities, setFilteredUniversities] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    
    const [selectedCountry, setSelectedCountry] = useState('');
    const [selectedUniId, setSelectedUniId] = useState('');

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            try {
                const customUnisRes = await apiClient.get('/custom-programs/universities');
                const customUnis = (customUnisRes.data?.data || []).map(u => ({ 
                    label: u.university_name, 
                    value: u._id, 
                    country: u.country, 
                    isCustom: true 
                }));
                
                let allUnis = [...customUnis];
                let apiCountryList = [];

                if (ENABLE_EXTERNAL_API) {
                    try {
                        const cRes = await axios.get(`${API_BASE}/search-and-apply/countries`);
                        const rawCountries = cRes.data?.data || [];
                        apiCountryList = rawCountries.map(c => c.name);

                        const uniPromises = rawCountries.map(c => 
                            axios.get(`${API_BASE}/search-and-apply/universities`, { params: { website: c.website } })
                                .then(res => (res.data?.data || []).map(u => ({
                                    label: u.name,
                                    value: u.id.toString(),
                                    country: c.name,
                                    isCustom: false
                                })))
                                .catch(() => [])
                        );

                        const apiUnisNested = await Promise.all(uniPromises);
                        const apiUnis = apiUnisNested.flat();

                        apiUnis.forEach(au => {
                            if (!allUnis.some(u => u.label.toLowerCase() === au.label.toLowerCase())) {
                                allUnis.push(au);
                            }
                        });
                    } catch (e) {
                        console.error("External API fetch failed", e);
                    }
                }

                const customCountries = Array.from(new Set(customUnis.map(u => u.country))).filter(Boolean);
                const allUniqueCountries = Array.from(new Set([...apiCountryList, ...customCountries])).sort();
                
                setCountries(allUniqueCountries.map(c => ({ label: c, value: c })));
                setUniversities(allUnis.sort((a, b) => a.label.localeCompare(b.label)));
            } catch (err) {
                showError('Failed to load data');
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    useEffect(() => {
        let filtered = [];
        if (!selectedCountry) {
            filtered = universities;
        } else {
            filtered = universities.filter(u => u.country === selectedCountry);
        }
        setFilteredUniversities(filtered);
        
        if (selectedUniId && !filtered.find(u => u.value === selectedUniId)) {
            setSelectedUniId('');
        }
    }, [selectedCountry, universities]);

    const handleSave = async (e) => {
        e.preventDefault();
        const uni = universities.find(u => u.value === selectedUniId);
        if (!uni) {
            showError('Please select a university');
            return;
        }

        setSaving(true);
        try {
            // Save to Managed Universities list
            await apiClient.post('/fee-structures/universities', {
                universityId: uni.value,
                name: uni.label,
                country: uni.country
            });
            
            success('University added to fee management');
            navigate('/fee-structures');
        } catch (err) {
            showError(err.response?.data?.message || 'Failed to add university');
            // If already exists, we can still navigate
            if (err.response?.data?.message === 'University already added') {
                navigate('/fee-structures');
            }
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="p-4 sm:p-6 max-w-[800px] mx-auto space-y-6 pb-20">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Fee Structures', link: '/fee-structures' },
                    { label: 'Create', link: '/fee-structures/create' },
                ]}
            />

            <div className="flex items-center gap-4">
                <button onClick={() => navigate('/fee-structures')} className="p-2 hover:bg-gray-100 rounded-full transition-colors">
                    <ArrowLeft size={20} />
                </button>
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">Add University to Fee Management</h1>
                    <p className="text-sm text-gray-500 mt-1">Select a university to begin managing its B2B and B2C fee structures.</p>
                </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm space-y-6">
                {loading ? (
                    <div className="py-20 text-center flex flex-col items-center gap-4">
                        <Loader2 className="animate-spin text-primary-600" size={48} />
                        <p className="text-sm text-gray-500 font-medium">Loading all universities...</p>
                    </div>
                ) : (
                    <div className="space-y-4 animate-in fade-in duration-500">
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">Select Country</label>
                            <SearchableSelect
                                options={[{ label: 'All Countries', value: '' }, ...countries]}
                                value={selectedCountry}
                                onChange={setSelectedCountry}
                                placeholder="Choose country (optional)..."
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">Select University *</label>
                            <SearchableSelect
                                options={filteredUniversities}
                                value={selectedUniId}
                                onChange={setSelectedUniId}
                                placeholder="Search university..."
                            />
                        </div>
                    </div>
                )}

                <div className="pt-4 flex justify-end">
                    <button 
                        onClick={handleSave}
                        disabled={!selectedUniId || loading || saving}
                        className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 disabled:bg-primary-400 text-white px-8 py-2.5 rounded-xl text-sm font-bold transition-all shadow-sm"
                    >
                        {saving ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}
                        {saving ? 'Saving...' : 'Add to List'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default FeeStructureCreate;
