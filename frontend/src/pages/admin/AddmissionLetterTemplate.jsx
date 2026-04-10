import React, { useDeferredValue, useState, useEffect } from 'react';
import { Save, Loader2, Upload, X, Settings2, ChevronDown, ChevronUp } from 'lucide-react';
import BimiEditor from '../../components/common/BimiEditor';
import { useToast } from '../../components/ui/toast';
import documentTemplateService from '../../services/documentTemplateService';
import PageHeader from '../../components/layout/PageHeader';
import {
    ADDMISSION_LETTER_TEMPLATE_NAME,
    DEFAULT_ADDMISSION_LAYOUT,
    DEFAULT_ADDMISSION_FONT_COLOR,
    buildAddmissionLetterHtml,
    normalizeAddmissionLetterTemplate,
} from '../../utils/addmissionLetterRenderer';

const PREVIEW_DRAFT_STORAGE_KEY = 'addmission-letter-preview-draft';
const DEFAULT_HEADER_LEFT = '';
const DEFAULT_HEADER_RIGHT = '';
const DEFAULT_FOOTER_LEFT = '';
const DEFAULT_FOOTER_RIGHT = '';
const DEFAULT_ADDMISSION_BODY = '';
const DEFAULT_TOP_CONTENT = {
    instituteName: '',
    contactLine1: '',
    contactLine2: '',
    refLabel: '',
    issuedOnLabel: '',
    issuedOnSuffix: '',
    letterTitle: '',
};
const TEMPLATE_VARIABLES = [
    {
        token: '{{REF_NO}}',
        label: 'Ref. No',
        description: 'Admission letter reference number.',
    },
    {
        token: '{{TO_DATE}}',
        label: 'To Date',
        description: 'Admission letter issue/target date.',
    },
    {
        token: '{{STUDENT_NAME}}',
        label: 'Student Name',
        description: 'Student full name.',
    },
    {
        token: '{{STUDENT_DOB}}',
        label: 'Student DOB',
        description: 'Student date of birth.',
    },
    {
        token: '{{STUDENT_PASPORT_NO}}',
        label: 'Student Passport No',
        description: 'Student passport number.',
    },
];
const PREVIEW_FRAME_WIDTH = 620;
const PREVIEW_FRAME_HEIGHT = 877;

const AddmissionLetterTemplate = () => {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving]   = useState(false);
    const [openCss, setOpenCss] = useState(null); // which element's CSS panel is open
    const [previewScale, setPreviewScale] = useState(0.68);
    const [form, setForm] = useState({
        templateName: ADDMISSION_LETTER_TEMPLATE_NAME,
        headerLeft: DEFAULT_HEADER_LEFT, headerRight: DEFAULT_HEADER_RIGHT,
        body: DEFAULT_ADDMISSION_BODY,
        footerLeft: DEFAULT_FOOTER_LEFT, footerRight: DEFAULT_FOOTER_RIGHT,
        signature: '', logo: '', stamp: '',
        fontColor: DEFAULT_ADDMISSION_FONT_COLOR,
        layout: DEFAULT_ADDMISSION_LAYOUT,
        refNoLabel: '',
        baseRefNo: 'BIMI19-TS-101'
    });

    const toast = useToast();
    const previewVariables = {
        '{{REF_NO}}': form.baseRefNo || '[REF_NO]',
        '{{ref_no}}': form.baseRefNo || '[REF_NO]',
        '{{HEX_NO}}': form.baseRefNo || '[REF_NO]',
        '{{hex_no}}': form.baseRefNo || '[REF_NO]',
        '{{TO_DATE}}': '[TO_DATE]',
        '{{to_date}}': '[TO_DATE]',
        '{{STUDENT_NAME}}': '<strong>[STUDENT_NAME]</strong>',
        '{{student_name}}': '<strong>[STUDENT_NAME]</strong>',
        '{{STUDENT_DOB}}': '[STUDENT_DOB]',
        '{{student_dob}}': '[STUDENT_DOB]',
        '{{STUDENT_PASPORT_NO}}': '[STUDENT_PASPORT_NO]',
        '{{student_pasport_no}}': '[STUDENT_PASPORT_NO]',
    };

    useEffect(() => { fetchTemplate(); }, []);
    useEffect(() => {
        const updatePreviewScale = () => {
            const width = window.innerWidth;
            if (width < 420) setPreviewScale(0.42);
            else if (width < 640) setPreviewScale(0.5);
            else if (width < 1024) setPreviewScale(0.58);
            else if (width < 1440) setPreviewScale(0.64);
            else setPreviewScale(0.68);
        };
        updatePreviewScale();
        window.addEventListener('resize', updatePreviewScale);
        return () => window.removeEventListener('resize', updatePreviewScale);
    }, []);

    useEffect(() => {
        if (loading) return;

        try {
            localStorage.setItem(PREVIEW_DRAFT_STORAGE_KEY, JSON.stringify({
                ...form,
                __draftUpdatedAt: Date.now(),
            }));
        } catch (error) {
            console.error('Failed to cache addmission letter draft:', error);
        }
    }, [form, loading]);

    const fetchTemplate = async () => {
        try {
            setLoading(true);
            const res = await documentTemplateService.getTemplateByName(ADDMISSION_LETTER_TEMPLATE_NAME);
            if (res.success && res.data) {
                const normalized = normalizeAddmissionLetterTemplate(res.data);
                setForm({
                    ...normalized,
                    templateName: ADDMISSION_LETTER_TEMPLATE_NAME,
                    headerLeft: res.data.headerLeft || DEFAULT_HEADER_LEFT,
                    headerRight: res.data.headerRight || DEFAULT_HEADER_RIGHT,
                    body: res.data.body || DEFAULT_ADDMISSION_BODY,
                    footerLeft: res.data.footerLeft || DEFAULT_FOOTER_LEFT,
                    footerRight: res.data.footerRight || DEFAULT_FOOTER_RIGHT,
                    layout: {
                        ...normalized.layout,
                        topContent: {
                            ...DEFAULT_TOP_CONTENT,
                            ...(res.data.layout?.topContent || {}),
                        },
                    },
                    refNoLabel: res.data.refNoLabel || res.data.layout?.topContent?.refLabel || '',
                    baseRefNo: res.data.baseRefNo || 'BIMI19-TS-101'
                });
            }
        } catch (e) {
            if (e.response?.status !== 404) toast.error('Failed to load template');
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
        if (!form.body.trim() || form.body === '<p><br></p>') return toast.warning('Body content is required');
        try {
            setSaving(true);
            await documentTemplateService.upsertTemplate(form);
            toast.success('Template saved successfully');
        } catch {
            toast.error('Failed to save template');
        } finally {
            setSaving(false);
        }
    };

    const handleImage = (field, e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onloadend = () => setForm(p => ({ ...p, [field]: reader.result }));
        reader.readAsDataURL(file);
    };

    const setField = (field) => (e) => setForm(p => ({ ...p, [field]: typeof e === 'string' ? e : e.target.value }));
    const insertVariable = (token) => {
        setForm((prev) => {
            const currentBody = prev.body?.trim();
            const isEmpty = !currentBody || currentBody === '<p><br></p>';
            return {
                ...prev,
                body: isEmpty ? `<p>${token}</p>` : `${prev.body}<p>${token}</p>`,
            };
        });
    };

    const setLayout = (section, prop, value) => {
        setForm(p => ({
            ...p,
            layout: {
                ...p.layout,
                [section]: { ...(p.layout[section] || {}), [prop]: Number(value) }
            }
        }));
    };
    const setTopContentField = (field) => (e) => {
        const value = typeof e === 'string' ? e : e.target.value;
        setForm((prev) => ({
            ...prev,
            layout: {
                ...prev.layout,
                topContent: {
                    ...DEFAULT_TOP_CONTENT,
                    ...(prev.layout?.topContent || {}),
                    [field]: value,
                },
            },
        }));
    };

    const L = form.layout;
    const templateTextColor = form.fontColor || DEFAULT_ADDMISSION_FONT_COLOR;
    const previewHtml = buildAddmissionLetterHtml(form, previewVariables);
    const deferredPreviewHtml = useDeferredValue(previewHtml);
    const previewViewportHeight = Math.max(400, Math.round(PREVIEW_FRAME_HEIGHT * previewScale) + 32);

    if (loading) return (
        <div className="flex flex-col justify-center items-center py-24 space-y-4">
            <Loader2 className="w-10 h-10 text-slate-600 animate-spin" />
            <p className="text-gray-500 font-medium">Loading...</p>
        </div>
    );

    return (
        <div className="max-w-screen-2xl mx-auto px-3 sm:px-4 xl:px-0 space-y-5 pb-10">
            <PageHeader breadcrumbs={[{ label: 'Dashboard', link: '/dashboard' }, { label: 'Addmission Letter Template' }]} />

            {/* Top Bar */}
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 bg-white p-4 sm:p-5 rounded-xl border border-gray-200 shadow-sm">
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-gray-800">Addmission Letter Builder</h1>
                    <p className="text-gray-500 text-sm mt-0.5">Edit left, preview right — updates live</p>
                </div>
                <button onClick={handleSave} disabled={saving}
                    className="w-full sm:w-auto justify-center flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-6 sm:px-8 py-2.5 rounded-xl font-bold transition-all disabled:opacity-50">
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    Save Template
                </button>
            </div>

            {/* Split Layout */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">

                {/* ══ LEFT: Controls ══ */}
                <div className="space-y-4">
                    <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-200 shadow-sm space-y-4">
                        <div>
                            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Global Typography</p>
                            <p className="text-xs text-gray-500 mt-1">One color setting for the entire addmission letter text.</p>
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                            <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2">
                                <input
                                    type="color"
                                    value={templateTextColor}
                                    onChange={(e) => setForm((prev) => ({ ...prev, fontColor: e.target.value }))}
                                    className="h-10 w-12 cursor-pointer rounded-lg border border-gray-200 bg-white p-1"
                                />
                                <div>
                                    <p className="text-[11px] font-black uppercase tracking-widest text-gray-500">Font Color</p>
                                    <input
                                        type="text"
                                        value={templateTextColor}
                                        onChange={(e) => setForm((prev) => ({ ...prev, fontColor: e.target.value }))}
                                        className="mt-1 w-28 rounded-lg border border-gray-200 bg-white px-2 py-1 text-sm font-semibold text-gray-700 outline-none focus:border-primary-400"
                                    />
                                </div>
                            </div>
                            <div className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
                                <p className="text-xs text-gray-500">Header, date row, title, body content, and footer labels will all use this color.</p>
                            </div>
                        </div>
                    </div>

                    {/* Root Padding */}
                    <CssPanel label="Document Padding (Content Inset)" open={openCss === 'padding'} onToggle={() => setOpenCss(v => v === 'padding' ? null : 'padding')}>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {['top','right','bottom','left'].map(side => (
                                <NumInput key={side} label={side} value={L.padding?.[side] ?? 50}
                                    onChange={v => setLayout('padding', side, v)} />
                            ))}
                        </div>
                    </CssPanel>

                    {/* Header */}
                    <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-200 shadow-sm space-y-4">
                        <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Header</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1">
                                <label className="block text-[11px] font-bold text-gray-500 uppercase">Left Text</label>
                                <textarea rows={2} value={form.headerLeft} onChange={setField('headerLeft')}
                                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg outline-none text-sm text-gray-800 placeholder:text-gray-300 focus:border-primary-400 focus:bg-white transition-colors resize-none font-bold"
                                    placeholder="Institution name (left)" />
                                <CssToggleInline label="headerLeft" open={openCss==='headerLeft'} onToggle={() => setOpenCss(v => v==='headerLeft'?null:'headerLeft')}>
                                    <NumInput label="fontSize"     value={L.headerLeft?.fontSize??11}    onChange={v=>setLayout('headerLeft','fontSize',v)} />
                                    <NumInput label="width"        value={L.headerLeft?.width??160}       onChange={v=>setLayout('headerLeft','width',v)} />
                                    <NumInput label="height"       value={L.headerLeft?.height??0}         onChange={v=>setLayout('headerLeft','height',v)} />
                                    <NumInput label="marginTop"    value={L.headerLeft?.marginTop??0}      onChange={v=>setLayout('headerLeft','marginTop',v)} />
                                    <NumInput label="marginBottom" value={L.headerLeft?.marginBottom??0}   onChange={v=>setLayout('headerLeft','marginBottom',v)} />
                                    <NumInput label="left"         value={L.headerLeft?.left??0}           onChange={v=>setLayout('headerLeft','left',v)} />
                                    <NumInput label="right"        value={L.headerLeft?.right??0}          onChange={v=>setLayout('headerLeft','right',v)} />
                                </CssToggleInline>
                            </div>
                            <div className="space-y-1">
                                <label className="block text-[11px] font-bold text-gray-500 uppercase">Right Text</label>
                                <textarea rows={2} value={form.headerRight} onChange={setField('headerRight')}
                                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg outline-none text-sm text-gray-800 placeholder:text-gray-300 focus:border-primary-400 focus:bg-white transition-colors resize-none font-bold"
                                    placeholder="Institution name (right)" />
                                <CssToggleInline label="headerRight" open={openCss==='headerRight'} onToggle={() => setOpenCss(v => v==='headerRight'?null:'headerRight')}>
                                    <NumInput label="fontSize"     value={L.headerRight?.fontSize??11}   onChange={v=>setLayout('headerRight','fontSize',v)} />
                                    <NumInput label="width"        value={L.headerRight?.width??160}      onChange={v=>setLayout('headerRight','width',v)} />
                                    <NumInput label="height"       value={L.headerRight?.height??0}        onChange={v=>setLayout('headerRight','height',v)} />
                                    <NumInput label="marginTop"    value={L.headerRight?.marginTop??0}     onChange={v=>setLayout('headerRight','marginTop',v)} />
                                    <NumInput label="marginBottom" value={L.headerRight?.marginBottom??0}  onChange={v=>setLayout('headerRight','marginBottom',v)} />
                                    <NumInput label="left"         value={L.headerRight?.left??0}          onChange={v=>setLayout('headerRight','left',v)} />
                                    <NumInput label="right"        value={L.headerRight?.right??0}         onChange={v=>setLayout('headerRight','right',v)} />
                                </CssToggleInline>
                            </div>
                        </div>

                        {/* Logo */}
                        <div className="space-y-1">
                            <ImageUploadField label="Logo (center)" field="logo" value={form.logo}
                                onChange={(e) => handleImage('logo', e)} onRemove={() => setForm(p=>({...p,logo:''}))} />
                            <CssToggleInline label="logo" open={openCss==='logo'} onToggle={() => setOpenCss(v => v==='logo'?null:'logo')}>
                                <NumInput label="width"        value={L.logo?.width??78}        onChange={v=>setLayout('logo','width',v)} />
                                <NumInput label="height"       value={L.logo?.height??78}       onChange={v=>setLayout('logo','height',v)} />
                                <NumInput label="marginTop"    value={L.logo?.marginTop??0}     onChange={v=>setLayout('logo','marginTop',v)} />
                                <NumInput label="marginBottom" value={L.logo?.marginBottom??0}  onChange={v=>setLayout('logo','marginBottom',v)} />
                                <NumInput label="left"         value={L.logo?.left??0}          onChange={v=>setLayout('logo','left',v)} />
                                <NumInput label="right"        value={L.logo?.right??0}         onChange={v=>setLayout('logo','right',v)} />
                            </CssToggleInline>
                        </div>
                    </div>

                    <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-200 shadow-sm space-y-4">
                        <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Top Dynamic Content</p>

                        <div className="grid grid-cols-1 gap-4">
                            <div className="space-y-1">
                                <label className="block text-[11px] font-bold text-gray-500 uppercase">Institute Name</label>
                                <textarea
                                    rows={2}
                                    value={L.topContent?.instituteName || ''}
                                    onChange={setTopContentField('instituteName')}
                                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg outline-none text-sm text-gray-800 placeholder:text-gray-300 focus:border-primary-400 focus:bg-white transition-colors resize-none font-bold"
                                    placeholder="Enter institute name"
                                />
                                <CssToggleInline label="instituteNameStyle" open={openCss==='instituteNameStyle'} onToggle={() => setOpenCss(v => v==='instituteNameStyle'?null:'instituteNameStyle')}>
                                    <NumInput label="fontSize" value={L.instituteNameStyle?.fontSize ?? 14} onChange={v => setLayout('instituteNameStyle', 'fontSize', v)} />
                                    <NumInput label="letterSpacing" value={L.instituteNameStyle?.letterSpacing ?? 0} onChange={v => setLayout('instituteNameStyle', 'letterSpacing', v)} />
                                    <NumInput label="marginTop" value={L.instituteNameStyle?.marginTop ?? 8} onChange={v => setLayout('instituteNameStyle', 'marginTop', v)} />
                                    <NumInput label="marginBottom" value={L.instituteNameStyle?.marginBottom ?? 0} onChange={v => setLayout('instituteNameStyle', 'marginBottom', v)} />
                                </CssToggleInline>
                            </div>

                            <div className="space-y-1">
                                <label className="block text-[11px] font-bold text-gray-500 uppercase">Contact Line 1</label>
                                <textarea
                                    rows={2}
                                    value={L.topContent?.contactLine1 || ''}
                                    onChange={setTopContentField('contactLine1')}
                                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg outline-none text-sm text-gray-800 placeholder:text-gray-300 focus:border-primary-400 focus:bg-white transition-colors resize-none font-bold"
                                    placeholder="Enter contact line 1"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="block text-[11px] font-bold text-gray-500 uppercase">Contact Line 2</label>
                                <textarea
                                    rows={2}
                                    value={L.topContent?.contactLine2 || ''}
                                    onChange={setTopContentField('contactLine2')}
                                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg outline-none text-sm text-gray-800 placeholder:text-gray-300 focus:border-primary-400 focus:bg-white transition-colors resize-none font-bold"
                                    placeholder="Enter contact line 2"
                                />
                                <CssToggleInline label="contactStyle" open={openCss==='contactStyle'} onToggle={() => setOpenCss(v => v==='contactStyle'?null:'contactStyle')}>
                                    <NumInput label="fontSize" value={L.contactStyle?.fontSize ?? 10} onChange={v => setLayout('contactStyle', 'fontSize', v)} />
                                    <NumInput label="lineHeight x10" value={L.contactStyle?.lineHeight ?? 12} onChange={v => setLayout('contactStyle', 'lineHeight', v)} />
                                    <NumInput label="marginTop" value={L.contactStyle?.marginTop ?? 4} onChange={v => setLayout('contactStyle', 'marginTop', v)} />
                                    <NumInput label="marginBottom" value={L.contactStyle?.marginBottom ?? 0} onChange={v => setLayout('contactStyle', 'marginBottom', v)} />
                                </CssToggleInline>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1">
                                        <label className="block text-[11px] font-bold text-gray-500 uppercase text-nowrap">Ref Label</label>
                                        <input
                                            value={form.refNoLabel}
                                            onChange={(e) => {
                                                const val = e.target.value;
                                                setForm(prev => ({
                                                    ...prev,
                                                    refNoLabel: val,
                                                    layout: {
                                                        ...prev.layout,
                                                        topContent: {
                                                            ...prev.layout.topContent,
                                                            refLabel: val
                                                        }
                                                    }
                                                }));
                                            }}
                                            className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg outline-none text-sm text-gray-800 placeholder:text-gray-300 focus:border-primary-400 focus:bg-white transition-colors font-bold"
                                            placeholder="e.g. Исх. №"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="block text-[11px] font-bold text-gray-500 uppercase text-nowrap">Hex. No. (Base)</label>
                                        <input
                                            value={form.baseRefNo}
                                            onChange={setField('baseRefNo')}
                                            className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg outline-none text-sm text-gray-800 placeholder:text-gray-300 focus:border-primary-400 focus:bg-white transition-colors font-bold"
                                            placeholder="e.g. 101"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1">
                                        <label className="block text-[11px] font-bold text-gray-500 uppercase text-nowrap">Date Prefix</label>
                                        <input
                                            value={L.topContent?.issuedOnLabel || ''}
                                            onChange={setTopContentField('issuedOnLabel')}
                                            className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg outline-none text-sm text-gray-800 placeholder:text-gray-300 focus:border-primary-400 focus:bg-white transition-colors font-bold"
                                            placeholder="e.g. от"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <label className="block text-[11px] font-bold text-gray-500 uppercase text-nowrap">Date Suffix</label>
                                        <input
                                            value={L.topContent?.issuedOnSuffix || ''}
                                            onChange={setTopContentField('issuedOnSuffix')}
                                            className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg outline-none text-sm text-gray-800 placeholder:text-gray-300 focus:border-primary-400 focus:bg-white transition-colors font-bold"
                                            placeholder="e.g. г."
                                        />
                                    </div>
                                </div>
                            </div>
                            <CssToggleInline label="metaStyle" open={openCss==='metaStyle'} onToggle={() => setOpenCss(v => v==='metaStyle'?null:'metaStyle')}>
                                <NumInput label="fontSize" value={L.metaStyle?.fontSize ?? 17} onChange={v => setLayout('metaStyle', 'fontSize', v)} />
                                <NumInput label="lineHeight x10" value={L.metaStyle?.lineHeight ?? 10} onChange={v => setLayout('metaStyle', 'lineHeight', v)} />
                                <NumInput label="marginTop" value={L.metaStyle?.marginTop ?? 24} onChange={v => setLayout('metaStyle', 'marginTop', v)} />
                                <NumInput label="marginBottom" value={L.metaStyle?.marginBottom ?? 0} onChange={v => setLayout('metaStyle', 'marginBottom', v)} />
                            </CssToggleInline>

                            <div className="space-y-1">
                                <label className="block text-[11px] font-bold text-gray-500 uppercase">Letter Title</label>
                                <input
                                    value={L.topContent?.letterTitle || ''}
                                    onChange={setTopContentField('letterTitle')}
                                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg outline-none text-sm text-gray-800 placeholder:text-gray-300 focus:border-primary-400 focus:bg-white transition-colors font-bold"
                                    placeholder="e.g. ADMISSION LETTER"
                                />
                                <CssToggleInline label="titleStyle" open={openCss==='titleStyle'} onToggle={() => setOpenCss(v => v==='titleStyle'?null:'titleStyle')}>
                                    <NumInput label="fontSize" value={L.titleStyle?.fontSize ?? 40} onChange={v => setLayout('titleStyle', 'fontSize', v)} />
                                    <NumInput label="letterSpacing" value={L.titleStyle?.letterSpacing ?? 0} onChange={v => setLayout('titleStyle', 'letterSpacing', v)} />
                                    <NumInput label="marginTop" value={L.titleStyle?.marginTop ?? 72} onChange={v => setLayout('titleStyle', 'marginTop', v)} />
                                    <NumInput label="marginBottom" value={L.titleStyle?.marginBottom ?? 32} onChange={v => setLayout('titleStyle', 'marginBottom', v)} />
                                </CssToggleInline>
                            </div>
                        </div>
                    </div>

                    {/* Body (BimiEditor) */}
                    <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-200 shadow-sm space-y-3">
                        <div className="flex items-center justify-between">
                            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Letter Body</p>
                            <CssToggleInline label="body" open={openCss==='body'} onToggle={() => setOpenCss(v=>v==='body'?null:'body')}>
                                <NumInput label="fontSize"     value={L.body?.fontSize??16}       onChange={v=>setLayout('body','fontSize',v)} />
                                <NumInput label="width"        value={L.body?.width??0}         onChange={v=>setLayout('body','width',v)} />
                                <NumInput label="height"       value={L.body?.height??0}        onChange={v=>setLayout('body','height',v)} />
                                <NumInput label="marginTop"    value={L.body?.marginTop??14}    onChange={v=>setLayout('body','marginTop',v)} />
                                <NumInput label="marginBottom" value={L.body?.marginBottom??0}  onChange={v=>setLayout('body','marginBottom',v)} />
                                <NumInput label="left"         value={L.body?.left??0}          onChange={v=>setLayout('body','left',v)} />
                                <NumInput label="right"        value={L.body?.right??0}         onChange={v=>setLayout('body','right',v)} />
                            </CssToggleInline>
                        </div>
                        <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4 space-y-3">
                            <div className="flex items-center justify-between gap-3">
                                <div>
                                    <p className="text-[11px] font-black uppercase tracking-widest text-blue-700">Available Variables</p>
                                    <p className="text-xs text-blue-900/70 mt-1">Use these placeholders in the template body. Actual values will be assigned later.</p>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {TEMPLATE_VARIABLES.map((variable) => (
                                    <div key={variable.token} className="rounded-xl border border-blue-100 bg-white p-3 shadow-sm">
                                    <div className="flex flex-col sm:flex-row items-start justify-between gap-3">
                                            <div>
                                                <p className="text-sm font-bold text-gray-900">{variable.label}</p>
                                                <code className="mt-1 inline-flex rounded-md bg-blue-100 px-2 py-1 text-[11px] font-bold text-blue-800">
                                                    {variable.token}
                                                </code>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => insertVariable(variable.token)}
                                                className="shrink-0 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-blue-700"
                                            >
                                                Insert
                                            </button>
                                        </div>
                                        <p className="mt-2 text-xs leading-5 text-gray-500">{variable.description}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                        <div className="border border-gray-200 rounded-lg overflow-hidden min-h-[220px] flex flex-col">
                            <BimiEditor
                                value={form.body}
                                onChange={(val) => setField('body')(val)}
                                placeholder="Use {{REF_NO}}, {{TO_DATE}}, {{STUDENT_NAME}}, {{STUDENT_DOB}}, {{STUDENT_PASPORT_NO}} in body..."
                                className="flex-1 border-none shadow-none"
                            />
                        </div>
                        <p className="text-[11px] text-gray-400">
                            Variables supported in this template:
                            {' '}
                            <code className="bg-gray-100 px-1 rounded">{'{{REF_NO}}'}</code>
                            {' '}
                            <code className="bg-gray-100 px-1 rounded">{'{{TO_DATE}}'}</code>
                            {' '}
                            <code className="bg-gray-100 px-1 rounded">{'{{STUDENT_NAME}}'}</code>
                            {' '}
                            <code className="bg-gray-100 px-1 rounded">{'{{STUDENT_DOB}}'}</code>
                            {' '}
                            <code className="bg-gray-100 px-1 rounded">{'{{STUDENT_PASPORT_NO}}'}</code>
                        </p>
                    </div>

                    {/* Footer */}
                    <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-200 shadow-sm space-y-4">
                        <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Footer</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1">
                                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Left Label</label>
                                <textarea rows={2} value={form.footerLeft} onChange={setField('footerLeft')}
                                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg outline-none text-sm text-gray-800 placeholder:text-gray-300 focus:border-primary-400 focus:bg-white transition-colors resize-none font-bold"
                                    placeholder={"First Vice-Rector\nProfessor"} />
                                <CssToggleInline label="footerLeft" open={openCss==='footerLeft'} onToggle={() => setOpenCss(v => v==='footerLeft'?null:'footerLeft')}>
                                    <NumInput label="fontSize"     value={L.footerLeft?.fontSize??17}    onChange={v=>setLayout('footerLeft','fontSize',v)} />
                                    <NumInput label="width"        value={L.footerLeft?.width??0}        onChange={v=>setLayout('footerLeft','width',v)} />
                                    <NumInput label="height"       value={L.footerLeft?.height??0}       onChange={v=>setLayout('footerLeft','height',v)} />
                                    <NumInput label="marginTop"    value={L.footerLeft?.marginTop??0}    onChange={v=>setLayout('footerLeft','marginTop',v)} />
                                    <NumInput label="marginBottom" value={L.footerLeft?.marginBottom??0} onChange={v=>setLayout('footerLeft','marginBottom',v)} />
                                    <NumInput label="left"         value={L.footerLeft?.left??0}         onChange={v=>setLayout('footerLeft','left',v)} />
                                    <NumInput label="right"        value={L.footerLeft?.right??0}        onChange={v=>setLayout('footerLeft','right',v)} />
                                </CssToggleInline>
                            </div>
                            <div className="space-y-1">
                                <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">Right Label</label>
                                <textarea rows={2} value={form.footerRight} onChange={setField('footerRight')}
                                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg outline-none text-sm text-gray-800 placeholder:text-gray-300 focus:border-primary-400 focus:bg-white transition-colors resize-none font-bold"
                                    placeholder="D.U. Apezova" />
                                <CssToggleInline label="footerRight" open={openCss==='footerRight'} onToggle={() => setOpenCss(v => v==='footerRight'?null:'footerRight')}>
                                    <NumInput label="fontSize"     value={L.footerRight?.fontSize??17}   onChange={v=>setLayout('footerRight','fontSize',v)} />
                                    <NumInput label="width"        value={L.footerRight?.width??0}        onChange={v=>setLayout('footerRight','width',v)} />
                                    <NumInput label="height"       value={L.footerRight?.height??0}       onChange={v=>setLayout('footerRight','height',v)} />
                                    <NumInput label="marginTop"    value={L.footerRight?.marginTop??0}    onChange={v=>setLayout('footerRight','marginTop',v)} />
                                    <NumInput label="marginBottom" value={L.footerRight?.marginBottom??0} onChange={v=>setLayout('footerRight','marginBottom',v)} />
                                    <NumInput label="left"         value={L.footerRight?.left??0}         onChange={v=>setLayout('footerRight','left',v)} />
                                    <NumInput label="right"        value={L.footerRight?.right??0}        onChange={v=>setLayout('footerRight','right',v)} />
                                </CssToggleInline>
                            </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1">
                            <ImageUploadField label="Stamp / Seal" field="stamp" value={form.stamp}
                                onChange={(e) => handleImage('stamp', e)} onRemove={() => setForm(p=>({...p,stamp:''}))} />
                            <CssToggleInline label="stamp" open={openCss==='stamp'} onToggle={() => setOpenCss(v=>v==='stamp'?null:'stamp')}>
                                <NumInput label="width"        value={L.stamp?.width??96}        onChange={v=>setLayout('stamp','width',v)} />
                                <NumInput label="height"       value={L.stamp?.height??96}       onChange={v=>setLayout('stamp','height',v)} />
                                <NumInput label="marginTop"    value={L.stamp?.marginTop??0}     onChange={v=>setLayout('stamp','marginTop',v)} />
                                <NumInput label="marginBottom" value={L.stamp?.marginBottom??0}  onChange={v=>setLayout('stamp','marginBottom',v)} />
                                <NumInput label="left"         value={L.stamp?.left??0}          onChange={v=>setLayout('stamp','left',v)} />
                                <NumInput label="right"        value={L.stamp?.right??0}         onChange={v=>setLayout('stamp','right',v)} />
                            </CssToggleInline>
                            </div>
                            <div className="space-y-1">
                            <ImageUploadField label="Signature" field="signature" value={form.signature}
                                onChange={(e) => handleImage('signature', e)} onRemove={() => setForm(p=>({...p,signature:''}))} />
                            <CssToggleInline label="signature" open={openCss==='signature'} onToggle={() => setOpenCss(v=>v==='signature'?null:'signature')}>
                                <NumInput label="width"        value={L.signature?.width??190}       onChange={v=>setLayout('signature','width',v)} />
                                <NumInput label="height"       value={L.signature?.height??56}       onChange={v=>setLayout('signature','height',v)} />
                                <NumInput label="marginTop"    value={L.signature?.marginTop??16}    onChange={v=>setLayout('signature','marginTop',v)} />
                                <NumInput label="marginBottom" value={L.signature?.marginBottom??0}  onChange={v=>setLayout('signature','marginBottom',v)} />
                                <NumInput label="left"         value={L.signature?.left??-50}        onChange={v=>setLayout('signature','left',v)} />
                                <NumInput label="right"        value={L.signature?.right??0}         onChange={v=>setLayout('signature','right',v)} />
                            </CssToggleInline>
                            </div>
                        </div>
                    </div>
                </div>

                {/* ══ RIGHT: Live Preview (scaled to fit) ══ */}
                <div className="xl:sticky xl:top-6">
                    <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest mb-3">
                        Live Preview
                    </p>
                    {/* Scaled wrapper — preview is 620px wide, scale down to ~430px */}
                    <div
                        className="bg-gray-100 rounded-xl border border-gray-200 shadow-lg overflow-hidden"
                        style={{ height: `${previewViewportHeight}px`, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: '16px' }}
                    >
                        <div style={{ transform: `scale(${previewScale})`, transformOrigin: 'top center', width: `${PREVIEW_FRAME_WIDTH}px`, flexShrink: 0 }}>
                            <iframe
                                title="Addmission Letter Live Preview"
                                srcDoc={deferredPreviewHtml}
                                scrolling="auto"
                                className="block border-0 bg-white"
                                style={{ width: `${PREVIEW_FRAME_WIDTH}px`, height: `${PREVIEW_FRAME_HEIGHT}px` }}
                            />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

// ─── Sub-Components ───

const CssPanel = ({ label, open, onToggle, children }) => (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <button onClick={onToggle} className="w-full flex items-center justify-between px-5 py-3 text-left hover:bg-gray-50 transition-colors">
            <span className="flex items-center gap-2 text-[11px] font-black text-gray-500 uppercase tracking-widest">
                <Settings2 className="w-3.5 h-3.5" /> {label}
            </span>
            {open ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
        </button>
        {open && <div className="px-5 pb-4 pt-1 border-t border-gray-100">{children}</div>}
    </div>
);

const CssToggleInline = ({ label, open, onToggle, children }) => (
    <div>
        <button onClick={onToggle}
            className="flex items-center gap-1 text-[10px] font-bold text-gray-500 hover:text-gray-700 uppercase tracking-wider mt-1">
            <Settings2 className="w-3 h-3" /> Apply Style {open ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
        </button>
        {open && (
            <div className="mt-2 p-3 bg-gray-50 rounded-lg border border-gray-200 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {children}
            </div>
        )}
    </div>
);

const NumInput = ({ label, value, onChange }) => (
    <div>
        <label className="block text-[10px] font-bold text-gray-400 mb-0.5 uppercase">{label} (px)</label>
        <input type="number" value={value}
            onChange={e => onChange(e.target.value)}
            className="w-full px-2 py-1 text-xs font-bold bg-white border border-gray-200 rounded-lg outline-none focus:border-primary-400 transition-colors text-gray-700"
        />
    </div>
);

const ImageUploadField = ({ label, field, value, onChange, onRemove }) => (
    <div>
        <label className="block text-[11px] font-bold text-gray-500 mb-1 uppercase">{label}</label>
        <input type="file" accept="image/*" onChange={onChange} className="hidden" id={`up-${field}`} />
        <label htmlFor={`up-${field}`}
            className="flex flex-col items-center justify-center border border-dashed border-gray-200 rounded-lg p-3 cursor-pointer hover:bg-gray-50 transition-all">
            {value ? (
                <div className="relative group">
                    <img src={value} alt={label} className="max-h-10 object-contain rounded" />
                    <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 rounded flex items-center justify-center transition-opacity">
                        <Upload className="w-3 h-3 text-white" />
                    </div>
                </div>
            ) : (
                <>
                    <Upload className="w-5 h-5 text-gray-300 mb-1" />
                    <span className="text-[11px] font-bold text-gray-400">{label}</span>
                </>
            )}
        </label>
        {value && (
            <button onClick={onRemove} className="mt-0.5 text-[10px] text-red-400 hover:text-red-600 font-bold w-full text-center flex items-center justify-center gap-1">
                <X className="w-3 h-3" /> Remove
            </button>
        )}
    </div>
);

export default AddmissionLetterTemplate;
