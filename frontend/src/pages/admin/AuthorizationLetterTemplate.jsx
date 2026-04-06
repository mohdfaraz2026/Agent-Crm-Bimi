import React, { useDeferredValue, useState, useEffect } from 'react';
import { Save, Loader2, Upload, X, Settings2, ChevronDown, ChevronUp } from 'lucide-react';
import BimiEditor from '../../components/common/BimiEditor';
import { useToast } from '../../components/ui/toast';
import documentTemplateService from '../../services/documentTemplateService';
import PageHeader from '../../components/layout/PageHeader';
import {
    AUTHORIZATION_LETTER_TEMPLATE_NAME,
    DEFAULT_LAYOUT,
    DEFAULT_TEMPLATE_FONT_COLOR,
    buildAuthorizationLetterHtml,
    normalizeAuthorizationLetterTemplate,
} from '../../utils/authorizationLetterRenderer';

const PREVIEW_DRAFT_STORAGE_KEY = 'authorization-letter-preview-draft';
const VARIABLE_AGENT_NAME = 'AGENT NAME';
const VARIABLE_AGENT_COMPANY = 'AGENT COMPANY';
const TEMPLATE_VARIABLES = [
    {
        token: '{{DATE}}',
        label: 'Date',
        description: 'Manual date from the assignment page. That entered value will render here.',
    },
    {
        token: '{{AGENT_NAME}}',
        label: 'Agent Name',
        description: 'Selected agent name from the assignment page. That value will render here.',
    },
    {
        token: '{{AGENT_COMPANY}}',
        label: 'Agent Company',
        description: 'Selected agent company name from the assignment page. That value will render here.',
    },
    {
        token: '{{REF_NO}}',
        label: 'Ref No.',
        description: 'Manual reference number from the assignment page. That entered value will render here.',
    },
];
const PREVIEW_FRAME_WIDTH = 620;
const PREVIEW_FRAME_HEIGHT = 877;

const AuthorizationLetterTemplate = () => {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving]   = useState(false);
    const [openCss, setOpenCss] = useState(null); // which element's CSS panel is open
    const [previewScale, setPreviewScale] = useState(0.68);
    const [form, setForm] = useState({
        templateName: AUTHORIZATION_LETTER_TEMPLATE_NAME,
        headerLeft: '', headerRight: '',
        body: '',
        footerLeft: '', footerRight: '',
        signature: '', logo: '', stamp: '',
        refNoLabel: 'Ref. No.',
        baseRefNo: 'BIMI19-TS-101',
        fontColor: DEFAULT_TEMPLATE_FONT_COLOR,
        layout: DEFAULT_LAYOUT
    });

    const toast = useToast();
    const previewVariables = {
        '{{DATE}}': 'DD.MM.YYYY',
        '{{date}}': 'DD.MM.YYYY',
        '{{AGENT_NAME}}': `<strong>${VARIABLE_AGENT_NAME}</strong>`,
        '{{agent_name}}': `<strong>${VARIABLE_AGENT_NAME}</strong>`,
        '{{AGENT_COMPANY}}': VARIABLE_AGENT_COMPANY,
        '{{agent_company}}': VARIABLE_AGENT_COMPANY,
        '{{REF_NO}}': form.baseRefNo || 'BIMI19-TS-101',
        '{{ref_no_var}}': form.baseRefNo || 'BIMI19-TS-101',
        '{{ref_no_value}}': form.baseRefNo || 'BIMI19-TS-101',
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
            console.error('Failed to cache authorization letter draft:', error);
        }
    }, [form, loading]);

    const fetchTemplate = async () => {
        try {
            setLoading(true);
            const res = await documentTemplateService.getTemplateByName(AUTHORIZATION_LETTER_TEMPLATE_NAME);
            if (res.success && res.data) {
                setForm(normalizeAuthorizationLetterTemplate(res.data));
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

    const L = form.layout;
    const templateTextColor = form.fontColor || DEFAULT_TEMPLATE_FONT_COLOR;
    const previewHtml = buildAuthorizationLetterHtml(form, previewVariables);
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
            <PageHeader breadcrumbs={[{ label: 'Dashboard', link: '/dashboard' }, { label: 'Authorization Letter Template' }]} />

            {/* Top Bar */}
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 bg-white p-4 sm:p-5 rounded-xl border border-gray-200 shadow-sm">
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-gray-800">Authorization Letter Builder</h1>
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
                            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Global Documents Settings</p>
                            <p className="text-xs text-gray-500 mt-1">Configure global document variables and styles.</p>
                        </div>
                        <div className="space-y-4">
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
                            
                            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                                <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 flex-1">
                                    <div className="flex-1">
                                        <p className="text-[11px] font-black uppercase tracking-widest text-gray-500">Reference Number Label</p>
                                        <input
                                            type="text"
                                            value={form.refNoLabel}
                                            onChange={setField('refNoLabel')}
                                            className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-2 py-1 text-sm font-semibold text-gray-700 outline-none focus:border-primary-400"
                                            placeholder="e.g. Ref No."
                                        />
                                    </div>
                                </div>
                                <div className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
                                    <p className="text-xs text-gray-500">This label will appear above the Date in the issued authorization letter.</p>
                                </div>
                            </div>

                            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                                <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 flex-1">
                                    <div className="flex-1">
                                        <p className="text-[11px] font-black uppercase tracking-widest text-gray-500">Initial Reference Number</p>
                                        <input
                                            type="text"
                                            value={form.baseRefNo || ''}
                                            onChange={setField('baseRefNo')}
                                            className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-2 py-1 text-sm font-semibold text-gray-700 outline-none focus:border-primary-400"
                                            placeholder="e.g. BIMI19-TS-101"
                                        />
                                    </div>
                                </div>
                                <div className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
                                    <p className="text-xs text-gray-500">Set the starting reference number. Future letters will auto-increment from this value (e.g. 101 → 102).</p>
                                </div>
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
                                <NumInput label="width"        value={L.logo?.width??65}        onChange={v=>setLayout('logo','width',v)} />
                                <NumInput label="height"       value={L.logo?.height??65}       onChange={v=>setLayout('logo','height',v)} />
                                <NumInput label="marginTop"    value={L.logo?.marginTop??0}     onChange={v=>setLayout('logo','marginTop',v)} />
                                <NumInput label="marginBottom" value={L.logo?.marginBottom??0}  onChange={v=>setLayout('logo','marginBottom',v)} />
                                <NumInput label="left"         value={L.logo?.left??0}          onChange={v=>setLayout('logo','left',v)} />
                                <NumInput label="right"        value={L.logo?.right??0}         onChange={v=>setLayout('logo','right',v)} />
                            </CssToggleInline>
                        </div>
                    </div>

                    {/* Body (BimiEditor) */}
                    <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-200 shadow-sm space-y-3">
                        <div className="flex items-center justify-between">
                            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Letter Body</p>
                            <CssToggleInline label="body" open={openCss==='body'} onToggle={() => setOpenCss(v=>v==='body'?null:'body')}>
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
                                placeholder="This is to certify that {{AGENT_NAME}} from {{AGENT_COMPANY}}..."
                                className="flex-1 border-none shadow-none"
                            />
                        </div>
                        <p className="text-[11px] text-gray-400">
                            Variables supported in this template:
                            {' '}
                            <code className="bg-gray-100 px-1 rounded">{'{{AGENT_NAME}}'}</code>
                            {' '}
                            <code className="bg-gray-100 px-1 rounded">{'{{AGENT_COMPANY}}'}</code>
                            {' '}
                            <code className="bg-gray-100 px-1 rounded">{'{{DATE}}'}</code>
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
                                    <NumInput label="width"        value={L.stamp?.width??80}        onChange={v=>setLayout('stamp','width',v)} />
                                    <NumInput label="height"       value={L.stamp?.height??80}       onChange={v=>setLayout('stamp','height',v)} />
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
                                    <NumInput label="width"        value={L.signature?.width??110}       onChange={v=>setLayout('signature','width',v)} />
                                    <NumInput label="height"       value={L.signature?.height??40}       onChange={v=>setLayout('signature','height',v)} />
                                    <NumInput label="marginTop"    value={L.signature?.marginTop??0}     onChange={v=>setLayout('signature','marginTop',v)} />
                                    <NumInput label="marginBottom" value={L.signature?.marginBottom??0}  onChange={v=>setLayout('signature','marginBottom',v)} />
                                    <NumInput label="left"         value={L.signature?.left??0}          onChange={v=>setLayout('signature','left',v)} />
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
                    <div className="bg-gray-100 rounded-xl border border-gray-200 shadow-lg overflow-hidden"
                        style={{ height: `${previewViewportHeight}px`, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: '16px' }}>
                        <div style={{ transform: `scale(${previewScale})`, transformOrigin: 'top center', width: `${PREVIEW_FRAME_WIDTH}px`, flexShrink: 0 }}>
                            <iframe
                                title="Authorization Letter Live Preview"
                                srcDoc={deferredPreviewHtml}
                                className="pointer-events-none block border-0 bg-white"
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

export default AuthorizationLetterTemplate;
