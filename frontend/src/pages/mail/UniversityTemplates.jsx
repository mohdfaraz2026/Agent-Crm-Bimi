import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Plus, Edit2, Trash2, X, AlertCircle, Grid, Type, Check, ChevronDown, Loader2, ArrowLeft, Eye, Save, RotateCcw } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import BimiEditor from '../../components/common/BimiEditor';
import { useToast } from '../../components/ui/toast';
import mailTemplateService from '../../services/mailTemplateService';
import brochureService from '../../services/brochureService';
import apiClient from '../../services/apiClient';
import PageHeader from '../../components/layout/PageHeader';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "../../components/ui/alert-dialog";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from "../../components/ui/dialog";

// Env flag handling
const ENABLE_EXTERNAL_API = import.meta.env.VITE_ENABLE_EXTERNAL_API !== 'false';
const SEARCH_API_BASE = import.meta.env.VITE_SEARCH_API_URL || 'https://admin.educationmalaysia.in/api';

const UniversityTemplates = () => {
    const location = useLocation();
    const isTrashView = location.pathname.includes('/admin/mail-template/trash');
    // View state: 'list' or 'form'
    const [view, setView] = useState('list');
    const [isPreview, setIsPreview] = useState(false);
    
    const [templates, setTemplates] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState('program'); // 'program' or 'custom'
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [selectedTemplate, setSelectedTemplate] = useState(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isPreviewDialogOpen, setIsPreviewDialogOpen] = useState(false);
    const [templateToPreview, setTemplateToPreview] = useState(null);
    const [isRestoreDialogOpen, setIsRestoreDialogOpen] = useState(false);
    const [isPermanentDeleteDialogOpen, setIsPermanentDeleteDialogOpen] = useState(false);

    // Form states
    const [formData, setFormData] = useState({
        name: '',
        description: '',
        country: '',
        universityId: '',
        programId: '',
        customProgramName: '',
        subject: '',
        content: ''
    });

    // Cascading data states
    const [countries, setCountries] = useState([]);
    const [universities, setUniversities] = useState([]);
    const [programs, setPrograms] = useState([]);
    const [isUniLoading, setIsUniLoading] = useState(false);
    const [isProgLoading, setIsProgLoading] = useState(false);

    const toast = useToast();

    useEffect(() => {
        fetchTemplates();
        fetchCountries();
    }, [isTrashView]);

    const fetchTemplates = async () => {
        try {
            setLoading(true);
            const response = isTrashView
                ? await mailTemplateService.getTrashTemplates()
                : await mailTemplateService.getTemplates();
            setTemplates(response || []);
        } catch (error) {
            console.error('Failed to fetch templates:', error);
            toast.error('Failed to load university templates.');
        } finally {
            setLoading(false);
        }
    };

    const fetchCountries = async () => {
        try {
            const [brochureRes, customRes] = await Promise.all([
                brochureService.getBrochureCountries(),
                apiClient.get('/custom-programs/countries')
            ]);

            let brochureData = Array.isArray(brochureRes?.data) ? brochureRes.data : Array.isArray(brochureRes) ? brochureRes : [];
            if (!ENABLE_EXTERNAL_API) {
                brochureData = brochureData.filter(c => c.source !== 'api' && !c.isVirtual);
            }

            const customData = customRes.data?.data || [];
            
            // Merge unique country names
            const countrySet = new Set(brochureData.map(c => c.name));
            const merged = [...brochureData];
            
            customData.forEach(cName => {
                if (!countrySet.has(cName)) {
                    merged.push({ _id: `custom_${cName}`, name: cName, source: 'custom' });
                    countrySet.add(cName);
                }
            });

            setCountries(merged.sort((a, b) => a.name.localeCompare(b.name)));
        } catch (e) {
            console.error('Failed to fetch countries:', e);
        }
    };

    const handleCountryChange = async (countryName) => {
        setFormData(prev => ({ ...prev, country: countryName, universityId: '', programId: '' }));
        setUniversities([]);
        setPrograms([]);
        if (!countryName) return;

        try {
            setIsUniLoading(true);
            const [brochureRes, customRes] = await Promise.all([
                brochureService.getAllUniversityPrograms({ country: countryName }),
                apiClient.get('/custom-programs/universities', { params: { country: countryName } })
            ]);

            let brochureData = Array.isArray(brochureRes?.data) ? brochureRes.data : Array.isArray(brochureRes) ? brochureRes : [];
            if (!ENABLE_EXTERNAL_API) {
                brochureData = brochureData.filter(u => u.source !== 'api' && !u.isVirtual);
            }

            const customData = (customRes.data?.data || []).map(u => ({
                _id: `cuni_${u._id}`,
                name: u.university_name,
                source: 'custom_module'
            }));

            setUniversities([...brochureData, ...customData].sort((a, b) => a.name.localeCompare(b.name)));
        } catch {
            toast.error('Failed to load universities.');
        } finally {
            setIsUniLoading(false);
        }
    };

    const handleUniversityChange = async (uId) => {
        setFormData(prev => ({ ...prev, universityId: uId, programId: '' }));
        setPrograms([]);
        if (!uId) return;

        try {
            setIsProgLoading(true);

            // Check ID prefix
            if (String(uId).startsWith('vapi_')) {
                // Virtual API University
                const externalId = uId.replace('vapi_', '');
                const res = await axios.get(`${SEARCH_API_BASE}/multiple-search-and-apply/programs`, {
                    params: { university_id: externalId, per_page: 100 }
                });
                const apiData = res.data?.data || [];
                setPrograms(apiData.map(p => ({
                    _id: String(p.id || p._id || p.course_id),
                    name: p.name || p.course_name || 'Unnamed Program'
                })));
            } else if (String(uId).startsWith('cuni_')) {
                // Custom Module University
                const actualId = uId.replace('cuni_', '');
                const res = await apiClient.get('/custom-programs/programs', { params: { university_id: actualId } });
                const customProgs = res.data?.data || [];
                setPrograms(customProgs.map(p => ({
                    _id: `cpro_${p._id}`,
                    name: p.course_name
                })));
            } else {
                // Local/Standard Fetch
                const res = await brochureService.getAllPrograms(uId);
                let data = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];

                if (!data.length) {
                    const allRes = await brochureService.getAllPrograms();
                    const all = Array.isArray(allRes?.data) ? allRes.data : Array.isArray(allRes) ? allRes : [];
                    data = all.filter(p => (p.university_program_id?._id || p.university_program_id) === uId);
                }
                setPrograms(data);
            }
        } catch (error) {
            console.error('Program load error:', error);
            toast.error('Failed to load programs.');
        } finally {
            setIsProgLoading(false);
        }
    };

    const handleOpenForm = async (template = null) => {
        if (template) {
            setActiveTab(template.templateType || 'program');
            setFormData({
                name: template.name,
                description: template.description || '',
                country: template.country || '',
                universityId: template.universityId?._id || template.universityId || '',
                programId: template.programId?._id || template.programId || '',
                customProgramName: template.customProgramName || '',
                subject: template.subject || '',
                content: template.content || ''
            });
            setSelectedTemplate(template);

            if (template.templateType === 'program' && template.country) {
                try {
                    setIsUniLoading(true);
                    
                    // Re-fetch universities for the country
                    const [uRes, cRes] = await Promise.all([
                        brochureService.getAllUniversityPrograms({ country: template.country }),
                        apiClient.get('/custom-programs/universities', { params: { country: template.country } })
                    ]);

                    let brochureData = Array.isArray(uRes?.data) ? uRes.data : Array.isArray(uRes) ? uRes : [];
                    if (!ENABLE_EXTERNAL_API) brochureData = brochureData.filter(u => u.source !== 'api' && !u.isVirtual);

                    const customData = (cRes.data?.data || []).map(u => ({
                        _id: `cuni_${u._id}`,
                        name: u.university_name
                    }));

                    const mergedUnivs = [...brochureData, ...customData].sort((a, b) => a.name.localeCompare(b.name));
                    setUniversities(mergedUnivs);
                    setIsUniLoading(false);
                    
                    const uId = template.universityId?._id || template.universityId;
                    if (uId) {
                        setIsProgLoading(true);
                        if (String(uId).startsWith('vapi_')) {
                            const externalId = uId.replace('vapi_', '');
                            const res = await axios.get(`${SEARCH_API_BASE}/multiple-search-and-apply/programs`, {
                                params: { university_id: externalId, per_page: 100 }
                            });
                            const apiData = res.data?.data || [];
                            setPrograms(apiData.map(p => ({
                                _id: String(p.id || p._id || p.course_id),
                                name: p.name || p.course_name || 'Unnamed Program'
                            })));
                        } else if (String(uId).startsWith('cuni_')) {
                            const actualId = uId.replace('cuni_', '');
                            const res = await apiClient.get('/custom-programs/programs', { params: { university_id: actualId } });
                            const customProgs = res.data?.data || [];
                            setPrograms(customProgs.map(p => ({
                                _id: `cpro_${p._id}`,
                                name: p.course_name
                            })));
                        } else {
                            const pRes = await brochureService.getAllPrograms(uId);
                            setPrograms(Array.isArray(pRes?.data) ? pRes.data : Array.isArray(pRes) ? pRes : []);
                        }
                        setIsProgLoading(false);
                    }
                } catch (e) {
                    console.error('Failed to restore cascading data:', e);
                    setIsUniLoading(false);
                    setIsProgLoading(false);
                }
            }
        } else {
            setFormData({
                name: '',
                description: '',
                country: '',
                universityId: '',
                programId: '',
                customProgramName: '',
                subject: '',
                content: ''
            });
            setSelectedTemplate(null);
            setUniversities([]);
            setPrograms([]);
        }
        setView('form');
        setIsPreview(false);
        window.scrollTo(0, 0);
    };

    const handleBackToList = () => {
        setView('list');
        setSelectedTemplate(null);
        setIsPreview(false);
    };

    const handleSubmit = async (e) => {
        if (e) e.preventDefault();

        let templateName = '';
        if (activeTab === 'program') {
            if (!formData.country || !formData.universityId || !formData.programId) {
                return toast.warning('Please select Country, University, and Program.');
            }
            const selectedProg = programs.find(p => String(p._id) === String(formData.programId));
            templateName = selectedProg?.name || 'Program Template';
        } else {
            if (!formData.customProgramName.trim()) {
                return toast.warning('Program name is required.');
            }
            templateName = formData.customProgramName;
        }

        if (!formData.content.trim() || formData.content === '<p><br></p>') {
            return toast.warning('Template content is required.');
        }
        if (!formData.subject?.trim()) {
            return toast.warning('Template subject is required.');
        }

        try {
            setIsSubmitting(true);
            const payload = {
                ...formData,
                name: templateName,
                templateType: activeTab
            };

            if (selectedTemplate) {
                await mailTemplateService.updateTemplate(selectedTemplate._id, payload);
                toast.success('Template updated successfully');
            } else {
                await mailTemplateService.createTemplate(payload);
                toast.success('Template created successfully');
            }
            handleBackToList();
            fetchTemplates();
        } catch (error) {
            console.error('Save error:', error);
            toast.error(error.response?.data?.message || 'Failed to save template.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteClick = (template) => {
        setSelectedTemplate(template);
        setIsDeleteDialogOpen(true);
    };

    const confirmDelete = async () => {
        if (!selectedTemplate) return;
        try {
            await mailTemplateService.deleteTemplate(selectedTemplate._id);
            toast.success('Template deleted successfully');
            setIsDeleteDialogOpen(false);
            setSelectedTemplate(null);
            fetchTemplates();
        } catch {
            toast.error('Failed to delete template.');
        }
    };

    const confirmRestore = async () => {
        if (!selectedTemplate) return;
        try {
            await mailTemplateService.restoreTemplate(selectedTemplate._id);
            toast.success('Template restored successfully');
            setIsRestoreDialogOpen(false);
            setSelectedTemplate(null);
            fetchTemplates();
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to restore template.');
        }
    };

    const confirmPermanentDelete = async () => {
        if (!selectedTemplate) return;
        try {
            await mailTemplateService.permanentlyDeleteTemplate(selectedTemplate._id);
            toast.success('Template permanently deleted successfully');
            setIsPermanentDeleteDialogOpen(false);
            setSelectedTemplate(null);
            fetchTemplates();
        } catch (error) {
            toast.error(error.response?.data?.message || 'Failed to permanently delete template.');
        }
    };

    const renderPreviewContent = (html) => {
        if (!html) return '';
        return html
            .replace(/{{student_name}}/g, '<span class="text-primary-700 font-bold">John Doe</span>')
            .replace(/{{university_name}}/g, '<span class="text-indigo-700 font-bold">Example Global University</span>')
            .replace(/{{program_name}}/g, '<span class="text-purple-700 font-bold">Bachelor of Science in Engineering</span>')
            .replace(/{{country}}/g, '<span class="text-orange-700 font-bold">United Kingdom</span>');
    };

    const filteredTemplates = templates.filter(t => t.templateType === activeTab);

    // Render List View
    const renderListView = () => (
        <div className="max-w-7xl mx-auto space-y-4 sm:space-y-6">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Mail Templates', link: '/admin/mail-template' },
                    ...(isTrashView ? [{ label: 'Trash' }] : []),
                ]}
            />

            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-4 sm:p-5 rounded-xl border border-gray-200 shadow-sm">
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-gray-800">{isTrashView ? 'Template Trash' : 'University Templates'}</h1>
                    <p className="text-gray-500 text-sm mt-1">
                        {isTrashView
                            ? 'Restore or permanently delete removed templates.'
                            : 'Manage program-specific and custom email templates.'}
                    </p>
                </div>
                {!isTrashView && (
                    <button
                        onClick={() => handleOpenForm()}
                        className="w-full sm:w-auto flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 sm:px-6 py-2.5 sm:py-3 rounded-xl font-bold text-sm sm:text-base transition-all shadow-lg shadow-blue-100 active:scale-95"
                    >
                        <Plus className="w-5 h-5 stroke-[3]" />
                        Create {activeTab === 'program' ? 'Program' : 'Custom'} Template
                    </button>
                )}
            </div>

            <div className="flex p-1 bg-gray-100 rounded-xl w-full md:w-fit border border-gray-200 overflow-x-auto no-scrollbar">
                <button
                    onClick={() => setActiveTab('program')}
                    className={`flex-1 md:flex-none min-w-[150px] flex items-center justify-center gap-2 sm:gap-3 px-4 sm:px-8 py-2.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-all ${activeTab === 'program' ? 'bg-white text-slate-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}
                >
                    <Grid className="w-4 h-4" />
                    Program Templates
                </button>
                <button
                    onClick={() => setActiveTab('custom')}
                    className={`flex-1 md:flex-none min-w-[150px] flex items-center justify-center gap-2 sm:gap-3 px-4 sm:px-8 py-2.5 rounded-lg text-xs sm:text-sm font-bold whitespace-nowrap transition-all ${activeTab === 'custom' ? 'bg-white text-slate-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}
                >
                    <Type className="w-4 h-4" />
                    Custom Templates
                </button>
            </div>

            {loading ? (
                <div className="flex flex-col justify-center items-center py-24 space-y-4">
                    <Loader2 className="w-10 h-10 text-slate-600 animate-spin" />
                    <p className="text-gray-500 font-medium">Loading templates...</p>
                </div>
            ) : filteredTemplates.length === 0 ? (
                <div className="bg-white rounded-xl border border-gray-200 p-8 sm:p-16 text-center shadow-sm">
                    <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-6">
                        <AlertCircle className="w-10 h-10 text-slate-400" />
                    </div>
                    <h3 className="text-xl font-bold text-gray-900 mb-2">No {activeTab === 'program' ? 'Program' : 'Custom'} Templates Found</h3>
                    <p className="text-gray-500 mb-8 max-w-sm mx-auto text-sm">
                        {isTrashView
                            ? 'No deleted templates found in this category yet.'
                            : "You haven't created any templates for this category yet."}
                    </p>
                    {!isTrashView && (
                        <button
                            onClick={() => handleOpenForm()}
                            className="inline-flex items-center gap-2 bg-blue-600 text-white px-8 py-3 rounded-xl font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-100"
                        >
                            <Plus className="w-5 h-5" /> Add New Template
                        </button>
                    )}
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                    {filteredTemplates.map((template) => (
                        <div key={template._id} className="group bg-white rounded-2xl border border-gray-200 transition-all shadow-sm flex flex-col overflow-hidden hover:border-primary-300 hover:shadow-md">
                            <div className="p-4 sm:p-6 flex-1 flex flex-col">
                                <div className="flex justify-between items-start mb-4">
                                    <div className="p-2 bg-slate-50 rounded-lg shrink-0">
                                        {template.templateType === 'program' ? <Grid className="w-4 h-4 text-slate-600" /> : <Type className="w-4 h-4 text-slate-600" />}
                                    </div>
                                    <div className="flex gap-2 opacity-100">
                                        <button 
                                            onClick={() => {
                                                setTemplateToPreview(template);
                                                setIsPreviewDialogOpen(true);
                                            }} 
                                            className="cursor-pointer p-2 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-xl transition-colors border border-blue-100"
                                            title="Preview Template"
                                        >
                                            <Eye className="w-5 h-5 sm:w-6 sm:h-6" />
                                        </button>
                                        {isTrashView ? (
                                            <>
                                                <button
                                                    onClick={() => {
                                                        setSelectedTemplate(template);
                                                        setIsRestoreDialogOpen(true);
                                                    }}
                                                    className="cursor-pointer p-2 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-xl transition-colors border border-emerald-100"
                                                    title="Restore Template"
                                                >
                                                    <RotateCcw className="w-5 h-5 sm:w-6 sm:h-6" />
                                                </button>
                                                <button
                                                    onClick={() => {
                                                        setSelectedTemplate(template);
                                                        setIsPermanentDeleteDialogOpen(true);
                                                    }}
                                                    className="cursor-pointer p-2 text-red-400 hover:text-red-700 hover:bg-red-50 rounded-xl transition-colors border border-red-50"
                                                    title="Delete Permanently"
                                                >
                                                    <Trash2 className="w-5 h-5 sm:w-6 sm:h-6" />
                                                </button>
                                            </>
                                        ) : (
                                            <>
                                                <button 
                                                    onClick={() => handleOpenForm(template)} 
                                                    className="cursor-pointer p-2 text-gray-600 hover:text-slate-900 hover:bg-slate-50 rounded-xl transition-colors border border-gray-100"
                                                    title="Edit Template"
                                                >
                                                    <Edit2 className="w-5 h-5 sm:w-6 sm:h-6" />
                                                </button>
                                                <button 
                                                    onClick={() => handleDeleteClick(template)} 
                                                    className="cursor-pointer p-2 text-red-400 hover:text-red-700 hover:bg-red-50 rounded-xl transition-colors border border-red-50"
                                                    title="Delete Template"
                                                >
                                                    <Trash2 className="w-5 h-5 sm:w-6 sm:h-6" />
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>
                                <h3 className="font-bold text-gray-900 text-lg mb-2 truncate">{template.name}</h3>
                                
                                <div className="space-y-1.5 mb-5 text-[11px] font-medium text-gray-500">
                                    <div className="text-sm truncate text-slate-900">Subject: <span className="font-bold">{template.subject || 'N/A'}</span></div>
                                    {template.templateType === 'program' ? (
                                        <>
                                            <div className=" text-sm truncate text-slate-900">Country: <span className="text-gray-900">{template.country}</span></div>
                                            <div className=" text-sm truncate text-slate-900">Prog: <span className="font-bold">{template.programId?.name || 'N/A'}</span></div>
                                        </>
                                    ) : (
                                        <div className="text-sm truncate text-slate-900">Prog: <span className="font-bold">{template.customProgramName}</span></div>
                                    )}
                                </div>

                                <div className="flex-1 bg-gray-50/50 rounded-xl p-4 max-h-32 overflow-hidden relative border border-gray-100">
                                    <div 
                                        className="text-[12px] text-gray-600 leading-relaxed line-clamp-4 prose prose-sm max-w-none [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:p-1"
                                        dangerouslySetInnerHTML={{ __html: template.content }}
                                    />
                                    <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-gray-50/80 to-transparent" />
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );

    // Render Form View
    const renderFormView = () => (
        <div className="max-w-7xl mx-auto space-y-4 sm:space-y-6">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: selectedTemplate ? 'Edit Template' : 'Mail Template' }
                ]}
                onBack={handleBackToList}
            />

            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-4 sm:p-5 rounded-xl border border-gray-200 shadow-sm">
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-gray-800">
                        {selectedTemplate ? 'Edit Template' : `New ${activeTab === 'program' ? 'Program' : 'Custom'} Template`}
                    </h1>
                    <p className="text-gray-500 text-sm mt-1">Define your university email template</p>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 pb-20 sm:pb-28">
                <div className="lg:col-span-4 space-y-6">
                    <div className="bg-white p-4 sm:p-6 rounded-2xl border border-gray-200 shadow-sm space-y-6">
                            <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest flex items-center gap-2">
                                <div className="w-1.5 h-1.5 bg-slate-600 rounded-full"></div> Target Program
                            </h3>
                            {/* Name and Description removed as requested */}

                        <div className="pt-6 border-t border-gray-100 space-y-4 text-sm">
                            <div>
                                <label className="block text-[11px] font-bold text-gray-500 mb-1.5 uppercase">Email Subject</label>
                                <input
                                    type="text"
                                    value={formData.subject}
                                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none font-bold"
                                    placeholder="Enter template subject"
                                />
                            </div>
                            <h3 className="font-bold text-gray-800">Targeting</h3>
                            {activeTab === 'program' ? (
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-[11px] font-bold text-gray-500 mb-1.5 uppercase">Country</label>
                                        <select
                                            value={formData.country}
                                            onChange={(e) => handleCountryChange(e.target.value)}
                                            className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg outline-none font-bold"
                                        >
                                            <option value="">Select Country</option>
                                            {countries.map(c => <option key={c._id} value={c.name}>{c.name}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-bold text-gray-500 mb-1.5 uppercase">University</label>
                                        <div className="relative">
                                            <select
                                                disabled={!formData.country || isUniLoading}
                                                value={formData.universityId}
                                                onChange={(e) => handleUniversityChange(e.target.value)}
                                                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg outline-none font-bold disabled:opacity-50"
                                            >
                                                <option value="">{isUniLoading ? 'Loading...' : 'Select University'}</option>
                                                {universities.map(u => <option key={u._id} value={u._id}>{u.name}</option>)}
                                            </select>
                                            {isUniLoading && <Loader2 className="absolute right-3 top-2.5 w-4 h-4 text-slate-600 animate-spin" />}
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-bold text-gray-500 mb-1.5 uppercase">Program</label>
                                        <div className="relative">
                                            <select
                                                disabled={!formData.universityId || isProgLoading}
                                                value={formData.programId}
                                                onChange={(e) => setFormData({ ...formData, programId: e.target.value })}
                                                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg outline-none font-bold disabled:opacity-50"
                                            >
                                                <option value="">{isProgLoading ? 'Loading...' : 'Select Program'}</option>
                                                {programs.map(p => <option key={p._id} value={p._id}>{p.name}</option>)}
                                            </select>
                                            {isProgLoading && <Loader2 className="absolute right-3 top-2.5 w-4 h-4 text-slate-600 animate-spin" />}
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div>
                                    <label className="block text-[11px] font-bold text-gray-500 mb-1.5 uppercase">Program Name</label>
                                    <input
                                        type="text"
                                        value={formData.customProgramName}
                                        onChange={(e) => setFormData({ ...formData, customProgramName: e.target.value })}
                                        className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl outline-none font-bold"
                                        placeholder="Course name"
                                    />
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                <div className="lg:col-span-8">
                    {isPreview ? (
                        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden min-h-[420px] sm:min-h-[500px]">
                            <div className="bg-blue-600 px-4 sm:px-6 py-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-white">
                               <span className="text-sm font-bold tracking-tight uppercase flex items-center gap-2">
                                   <div className="w-2.5 h-2.5 bg-green-400 rounded-full animate-pulse shadow-[0_0_8px_rgba(74,222,128,0.5)]"></div>
                                   Live Preview Mode
                               </span>
                               <button onClick={() => setIsPreview(false)} className="text-xs font-bold text-slate-100 hover:text-white flex items-center gap-1.5"><ArrowLeft className="w-3.5 h-3.5" /> Back to Edit</button>
                           </div>
                           <div className="p-4 sm:p-8 md:p-12 bg-gray-50 min-h-[420px] sm:min-h-[500px]">
                               <div className="max-w-3xl mx-auto bg-white border border-gray-100 shadow-xl rounded-xl p-4 sm:p-8 md:p-10">
                                   <div 
                                       className="prose prose-sm max-w-none text-gray-800 email-content-preview break-words [&_table]:w-full [&_table]:border-collapse [&_table]:block [&_table]:overflow-x-auto [&_td]:border [&_td]:p-2"
                                       dangerouslySetInnerHTML={{ __html: renderPreviewContent(formData.content) || '<p class="italic text-gray-400">Empty Content</p>' }}
                                   />
                               </div>
                           </div>
                        </div>
                    ) : (
                        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden min-h-[480px] sm:min-h-[600px] flex flex-col">
                            <BimiEditor
                                value={formData.content}
                                onChange={(val) => setFormData({ ...formData, content: val })}
                                placeholder="Build your professional email template here..."
                                className="flex-1 border-none shadow-none"
                            />
                        </div>
                    )}
                    <div className="flex justify-end pt-4">
                        <div className="flex gap-3 w-full md:w-auto">
                            <button
                                onClick={() => setIsPreview(!isPreview)}
                                className={`flex-1 md:flex-none flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold border transition-all ${isPreview ? 'bg-slate-50 border-slate-200 text-slate-900 shadow-inner' : 'bg-white border-gray-200 text-gray-600 shadow-sm hover:bg-gray-50'}`}
                            >
                                <Eye className="w-4 h-4" /> {isPreview ? 'Editor' : 'Preview'}
                            </button>
                            <button
                                onClick={handleSubmit}
                                disabled={isSubmitting}
                                className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-8 py-2.5 rounded-xl font-bold shadow-lg shadow-blue-100 transition-all active:scale-95 disabled:opacity-50"
                            >
                                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                {selectedTemplate ? 'Update' : 'Publish'}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );

    return (
        <div className="university-templates-container">
            {view === 'list' ? renderListView() : renderFormView()}

            {/* Preview Dialog */}
            <Dialog open={isPreviewDialogOpen} onOpenChange={setIsPreviewDialogOpen}>
                <DialogContent className="w-[calc(100vw-1rem)] max-w-4xl max-h-[90vh] overflow-y-auto p-3 sm:p-6">
                    <DialogHeader>
                        <DialogTitle>Template Preview</DialogTitle>
                        <DialogDescription>
                            Preview of <span className="font-bold text-gray-900">{templateToPreview?.name}</span>
                        </DialogDescription>
                    </DialogHeader>
                    <div className="p-3 sm:p-6 bg-gray-50 border border-gray-100 rounded-xl mt-2 sm:mt-4">
                        <div className="max-w-3xl mx-auto bg-white border border-gray-100 shadow-sm rounded-xl p-4 sm:p-8">
                            <div 
                                className="prose prose-sm max-w-none text-gray-800 email-content-preview break-words [&_table]:w-full [&_table]:border-collapse [&_table]:block [&_table]:overflow-x-auto [&_td]:border [&_td]:p-2"
                                dangerouslySetInnerHTML={{ __html: renderPreviewContent(templateToPreview?.content) || '<p class="italic text-gray-400">No content found</p>' }}
                            />
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Global Delete Confirmation */}
            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete Template</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to permanently delete <span className="font-bold text-gray-900">"{selectedTemplate?.name}"</span>? This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={confirmDelete}
                            className="bg-red-600 hover:bg-red-700 rounded-xl"
                        >
                            Delete Template
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={isRestoreDialogOpen} onOpenChange={setIsRestoreDialogOpen}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Restore Template</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to restore <span className="font-bold text-gray-900">"{selectedTemplate?.name}"</span>?
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={confirmRestore}
                            className="bg-emerald-600 hover:bg-emerald-700 rounded-xl"
                        >
                            Restore Template
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <AlertDialog open={isPermanentDeleteDialogOpen} onOpenChange={setIsPermanentDeleteDialogOpen}>
                <AlertDialogContent className="rounded-2xl">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete Permanently</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to permanently delete <span className="font-bold text-gray-900">"{selectedTemplate?.name}"</span>? This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={confirmPermanentDelete}
                            className="bg-red-600 hover:bg-red-700 rounded-xl"
                        >
                            Delete Permanently
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
};

export default UniversityTemplates;
