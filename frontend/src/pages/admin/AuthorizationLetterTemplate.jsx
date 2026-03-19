import React, { useState, useEffect, useRef } from 'react';
import { Save, Loader2, Upload, X, Settings2, ChevronDown, ChevronUp } from 'lucide-react';
import BimiEditor from '../../components/common/BimiEditor';
import { useToast } from '../../components/ui/toast';
import documentTemplateService from '../../services/documentTemplateService';
import PageHeader from '../../components/layout/PageHeader';

const TEMPLATE_NAME = 'Authorization Letter';
const PREVIEW_DRAFT_STORAGE_KEY = 'authorization-letter-preview-draft';
const DEFAULT_TEMPLATE_FONT_COLOR = '#1a3a6e';
const VARIABLE_AGENT_NAME = 'Agent Name';
const TEMPLATE_VARIABLES = [
    {
        token: '{{date}}',
        label: 'Date',
        description: 'Manual date from the assignment page. That entered value will render here.',
    },
    {
        token: '{{agent_name}}',
        label: 'Agent Name',
        description: 'Selected agent name from the assignment page. That value will render here.',
    },
];

const defaultLayout = {
    padding:     { top: 75, right: 70, bottom: 50, left: 78 },
    logo:        { width: 65,  height: 65,  marginTop: 0, marginBottom: 0, left: 0, right: 0 },
    stamp:       { width: 80,  height: 80,  marginTop: 0, marginBottom: 0, left: 0, right: 0 },
    signature:   { width: 80,  height: 80,  marginTop: 0, marginBottom: 0, left: 0, right: 0 },
    headerLeft:  { width: 160, height: 0,   marginTop: 0, marginBottom: 0, left: 0, right: 0 },
    headerRight: { width: 160, height: 0,   marginTop: 0, marginBottom: 0, left: 0, right: 0 },
    body:        { width: 0,   height: 0,   marginTop: 14, marginBottom: 0, left: 0, right: 0 },
    footerLeft:  { width: 0,   height: 0,   marginTop: 0, marginBottom: 0, left: 0, right: 0 },
    footerRight: { width: 0,   height: 0,   marginTop: 0, marginBottom: 0, left: 0, right: 0 },
};

const AuthorizationLetterTemplate = () => {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving]   = useState(false);
    const [openCss, setOpenCss] = useState(null); // which element's CSS panel is open
    const [form, setForm] = useState({
        templateName: TEMPLATE_NAME,
        headerLeft: '', headerRight: '',
        body: '',
        footerLeft: '', footerRight: '',
        signature: '', logo: '', stamp: '',
        fontColor: DEFAULT_TEMPLATE_FONT_COLOR,
        layout: defaultLayout
    });

    const toast = useToast();
    const previewRef = useRef();
    const previewVariables = {
        '{{date}}': 'DD.MM.YYYY',
        '{{agent_name}}': VARIABLE_AGENT_NAME,
    };

    useEffect(() => { fetchTemplate(); }, []);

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
            const res = await documentTemplateService.getTemplateByName(TEMPLATE_NAME);
            if (res.success && res.data) {
                setForm(prev => ({
                    ...prev,
                    ...res.data,
                    layout: { ...defaultLayout, ...(res.data.layout || {}) }
                }));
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

    const replacePreviewVariables = (html) => {
        if (!html) {
            return '<span style="color:#ccc;font-style:italic">Letter body will appear here...</span>';
        }

        return TEMPLATE_VARIABLES.reduce((content, variable) => {
            const previewValue = previewVariables[variable.token];
            const replacement = variable.token === '{{agent_name}}'
                ? `<strong>${previewValue}</strong>`
                : previewValue;
            return content.replaceAll(variable.token, replacement);
        }, html);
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

    if (loading) return (
        <div className="flex flex-col justify-center items-center py-24 space-y-4">
            <Loader2 className="w-10 h-10 text-slate-600 animate-spin" />
            <p className="text-gray-500 font-medium">Loading...</p>
        </div>
    );

    return (
        <div className="max-w-screen-2xl mx-auto space-y-5 pb-10">
            <PageHeader breadcrumbs={[{ label: 'Dashboard', link: '/dashboard' }, { label: 'Authorization Letter Template' }]} />

            {/* Top Bar */}
            <div className="flex justify-between items-center bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
                <div>
                    <h1 className="text-2xl font-bold text-gray-800">Authorization Letter Builder</h1>
                    <p className="text-gray-500 text-sm mt-0.5">Edit left, preview right — updates live</p>
                </div>
                <button onClick={handleSave} disabled={saving}
                    className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-8 py-2.5 rounded-xl font-bold transition-all disabled:opacity-50">
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    Save Template
                </button>
            </div>

            {/* Split Layout */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">

                {/* ══ LEFT: Controls ══ */}
                <div className="space-y-4">
                    <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm space-y-4">
                        <div>
                            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Global Typography</p>
                            <p className="text-xs text-gray-500 mt-1">One color setting for the entire authorization letter text.</p>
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
                        <div className="grid grid-cols-4 gap-2">
                            {['top','right','bottom','left'].map(side => (
                                <NumInput key={side} label={side} value={L.padding?.[side] ?? 50}
                                    onChange={v => setLayout('padding', side, v)} />
                            ))}
                        </div>
                    </CssPanel>

                    {/* Header */}
                    <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm space-y-4">
                        <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Header</p>
                        <div className="grid grid-cols-2 gap-4">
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
                    <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm space-y-3">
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
                                        <div className="flex items-start justify-between gap-3">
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
                                placeholder="This is to certify that {{agent_name}}..."
                                className="flex-1 border-none shadow-none"
                            />
                        </div>
                        <p className="text-[11px] text-gray-400">
                            Variables supported in this template:
                            {' '}
                            <code className="bg-gray-100 px-1 rounded">{'{{agent_name}}'}</code>
                            {' '}
                            <code className="bg-gray-100 px-1 rounded">{'{{date}}'}</code>
                        </p>
                    </div>

                    {/* Footer */}
                    <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm space-y-4">
                        <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Footer</p>
                        <div className="grid grid-cols-2 gap-4">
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
                        <div className="grid grid-cols-2 gap-4">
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
                <div className="sticky top-6">
                    <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest mb-3">
                        Live Preview
                    </p>
                    {/* Scaled wrapper — preview is 620px wide, scale down to ~430px */}
                    <div className="bg-gray-100 rounded-xl border border-gray-200 shadow-lg overflow-hidden"
                        style={{ height: '680px', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: '16px' }}>
                        <div style={{ transform: 'scale(0.68)', transformOrigin: 'top center', width: '620px', flexShrink: 0 }}>
                            {/* Actual document */}
                            <div ref={previewRef} className="bg-white relative overflow-hidden mx-auto"
                                style={{ width: '620px', minHeight: '877px', fontFamily: 'Times New Roman, serif' }}>
                                <img src="http://localhost:5050/public/docs/auth-letter/frame.png"
                                    className="absolute inset-0 w-full h-full object-fill pointer-events-none z-0" alt=""
                                    onError={e => { e.target.style.display = 'none'; }} />

                                <div className="relative z-10 flex flex-col h-full" style={{
                                    paddingTop: L.padding?.top ?? 50,
                                    paddingRight: L.padding?.right ?? 55,
                                    paddingBottom: L.padding?.bottom ?? 50,
                                    paddingLeft: L.padding?.left ?? 55
                                }}>
                                    {/* Header */}
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
                                        <div style={{ width: L.headerLeft?.width ?? 160, fontSize: '11px', fontWeight: '700', color: templateTextColor, lineHeight: '1.5', textAlign: 'center', whiteSpace: 'pre-line', marginTop: L.headerLeft?.marginTop ?? 0 }}>
                                            {form.headerLeft || <span style={{ color: '#ccc' }}>Left header text</span>}
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: L.logo?.marginTop ?? 0, marginBottom: L.logo?.marginBottom ?? 0 }}>
                                            {form.logo
                                                ? <img src={form.logo} alt="Logo" style={{ width: L.logo?.width ?? 65, height: L.logo?.height ?? 65, objectFit: 'contain' }} />
                                                : <div style={{ width: 65, height: 65, border: '2px dashed #ccc', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, color: '#ccc' }}>LOGO</div>}
                                        </div>
                                        <div style={{ width: L.headerRight?.width ?? 160, fontSize: '11px', fontWeight: '700', color: templateTextColor, lineHeight: '1.5', textAlign: 'center', whiteSpace: 'pre-line', marginTop: L.headerRight?.marginTop ?? 0 }}>
                                            {form.headerRight || <span style={{ color: '#ccc' }}>Right header text</span>}
                                        </div>
                                    </div>

                                    {/* Separator */}
                                    <div style={{ height: 2, background: templateTextColor, opacity: 0.35, marginBottom: 16 }} />

                                    {/* Date */}
                                    <div style={{ fontSize: 12, fontWeight: 700, color: templateTextColor, marginBottom: 12 }}>
                                        Date: {previewVariables['{{date}}']}
                                    </div>

                                    {/* Title */}
                                    <div style={{ textAlign: 'center', fontSize: 14, fontWeight: 900, color: templateTextColor, letterSpacing: 1, marginBottom: 18, textTransform: 'uppercase' }}>
                                        Letter of Authorization
                                    </div>

                                    {/* Body */}
                                    <div style={{
                                        fontSize: 12,
                                        color: templateTextColor,
                                        lineHeight: 1.75,
                                        textAlign: 'justify',
                                        width: L.body?.width ? `${L.body.width}px` : 'auto',
                                        minHeight: L.body?.height ? `${L.body.height}px` : 'auto',
                                        marginTop: L.body?.marginTop ?? 14,
                                        marginBottom: L.body?.marginBottom ?? 0,
                                        marginLeft: L.body?.left ?? 0,
                                        marginRight: L.body?.right ?? 0,
                                        '--tw-prose-body': templateTextColor,
                                        '--tw-prose-headings': templateTextColor,
                                        '--tw-prose-bold': templateTextColor,
                                        '--tw-prose-links': templateTextColor,
                                        '--tw-prose-counters': templateTextColor,
                                        '--tw-prose-bullets': templateTextColor,
                                    }}
                                        className="prose prose-sm max-w-none [&_strong]:font-black [&_p]:mb-3"
                                        dangerouslySetInnerHTML={{ __html: replacePreviewVariables(form.body) }}
                                    />

                                    {/* Footer */}
                                    <div style={{ marginTop: 40, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>

                                        {/* Left label */}
                                        <div style={{ textAlign: 'left', minWidth: 140, marginTop: L.footerLeft?.marginTop ?? 0, marginBottom: L.footerLeft?.marginBottom ?? 0, marginLeft: L.footerLeft?.left ?? 0, marginRight: L.footerLeft?.right ?? 0 }}>
                                            <div style={{ fontSize: 11, fontWeight: 700, color: templateTextColor, whiteSpace: 'pre-line' }}>
                                                {form.footerLeft || <span style={{ color: '#ccc' }}>Left label</span>}
                                            </div>
                                        </div>

                                        {/* Stamp + Signature overlapping (relative container) */}
                                        <div style={{ position: 'relative', minWidth: L.stamp?.width ?? 80, height: L.stamp?.height ?? 80, marginTop: L.stamp?.marginTop ?? 0, marginBottom: L.stamp?.marginBottom ?? 0, marginLeft: L.stamp?.left ?? 0, marginRight: L.stamp?.right ?? 0 }}>
                                            {/* Stamp */}
                                            {form.stamp
                                                ? <img src={form.stamp} alt="Stamp" style={{ width: L.stamp?.width ?? 80, height: L.stamp?.height ?? 80, objectFit: 'contain', opacity: 0.85, display: 'block' }} />
                                                : <div style={{ width: L.stamp?.width ?? 80, height: L.stamp?.height ?? 80, border: '2px dashed #ccc', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, color: '#ccc' }}>STAMP</div>}
                                            {/* Signature — absolutely on top of stamp */}
                                            {form.signature
                                                ? <img src={form.signature} alt="Sig" style={{ position: 'absolute', top: L.signature?.marginTop ?? 0, left: L.signature?.left ?? 0, right: L.signature?.right ?? 0, width: L.signature?.width ?? 110, height: L.signature?.height ?? 40, objectFit: 'contain' }} />
                                                : <div style={{ position: 'absolute', top: L.signature?.marginTop ?? 0, left: L.signature?.left ?? 0, width: L.signature?.width ?? 110, height: L.signature?.height ?? 40, border: '1px dashed #ccc', borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, color: '#ccc' }}>Signature</div>}
                                        </div>

                                        {/* Right label */}
                                        <div style={{ textAlign: 'right', minWidth: 140, marginTop: L.footerRight?.marginTop ?? 0, marginBottom: L.footerRight?.marginBottom ?? 0, marginLeft: L.footerRight?.left ?? 0, marginRight: L.footerRight?.right ?? 0 }}>
                                            <div style={{ fontSize: 11, fontWeight: 700, color: templateTextColor, whiteSpace: 'pre-line' }}>
                                                {form.footerRight || <span style={{ color: '#ccc' }}>Right label</span>}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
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
            <div className="mt-2 p-3 bg-gray-50 rounded-lg border border-gray-200 grid grid-cols-2 gap-2">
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
