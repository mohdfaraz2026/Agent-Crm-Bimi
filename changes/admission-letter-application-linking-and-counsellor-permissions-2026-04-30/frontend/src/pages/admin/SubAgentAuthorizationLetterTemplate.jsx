import React, { useDeferredValue, useState, useEffect } from 'react';
import { Save, Loader2, Upload, X, Settings2, ChevronDown, ChevronUp } from 'lucide-react';
import BimiEditor from '../../components/common/BimiEditor';
import { useToast } from '../../components/ui/toast';
import documentTemplateService from '../../services/documentTemplateService';
import PageHeader from '../../components/layout/PageHeader';
import {
    DEFAULT_LAYOUT,
    DEFAULT_TEMPLATE_FONT_COLOR,
    buildAuthorizationLetterHtml,
    normalizeAuthorizationLetterTemplate,
} from '../../utils/authorizationLetterRenderer';

const SUB_AGENT_AUTH_TEMPLATE_NAME = 'Sub-Agent Authorization Letter';
const PREVIEW_DRAFT_STORAGE_KEY = 'sub-agent-authorization-letter-preview-draft';
const VARIABLE_SUB_AGENT_NAME = 'SUB-AGENT NAME';
const VARIABLE_PARENT_AGENT_NAME = 'PARENT AGENCY NAME';

const TEMPLATE_VARIABLES = [
    {
        token: '{{DATE}}',
        label: 'Date',
        description: 'Manual date from the issuance page.',
    },
    {
        token: '{{AGENT_NAME}}',
        label: 'Sub-Agent Name',
        description: 'Selected sub-agent name.',
    },
    {
        token: '{{PARENT_AGENT_NAME}}',
        label: 'Parent Agency',
        description: 'Selected sub-agent\'s parent agency name.',
    },
    {
        token: '{{REF_NO}}',
        label: 'Ref No.',
        description: 'Manual reference number.',
    },
];

const PREVIEW_FRAME_WIDTH = 620;
const PREVIEW_FRAME_HEIGHT = 877;

const SubAgentAuthorizationLetterTemplate = () => {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving]   = useState(false);
    const [openCss, setOpenCss] = useState(null);
    const [previewScale, setPreviewScale] = useState(0.68);
    const [form, setForm] = useState({
        templateName: SUB_AGENT_AUTH_TEMPLATE_NAME,
        headerLeft: '', headerRight: '',
        body: '',
        footerLeft: '', footerRight: '',
        signature: '', logo: '', stamp: '',
        refNoLabel: 'Ref. No.',
        baseRefNo: 'BIMI19-STAFF-101',
        fontColor: DEFAULT_TEMPLATE_FONT_COLOR,
        layout: DEFAULT_LAYOUT
    });

    const toast = useToast();
    const previewVariables = {
        '{{DATE}}': 'DD.MM.YYYY',
        '{{date}}': 'DD.MM.YYYY',
        '{{AGENT_NAME}}': `<strong>${VARIABLE_SUB_AGENT_NAME}</strong>`,
        '{{agent_name}}': `<strong>${VARIABLE_SUB_AGENT_NAME}</strong>`,
        '{{PARENT_AGENT_NAME}}': VARIABLE_PARENT_AGENT_NAME,
        '{{parent_agent_name}}': VARIABLE_PARENT_AGENT_NAME,
        '{{REF_NO}}': form.baseRefNo || 'BIMI19-STAFF-101',
        '{{ref_no_var}}': form.baseRefNo || 'BIMI19-STAFF-101',
        '{{ref_no_value}}': form.baseRefNo || 'BIMI19-STAFF-101',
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

    const fetchTemplate = async () => {
        try {
            setLoading(true);
            const res = await documentTemplateService.getTemplateByName(SUB_AGENT_AUTH_TEMPLATE_NAME);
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
            <p className="text-gray-500 font-medium">Loading Template...</p>
        </div>
    );

    return (
        <div className="max-w-screen-2xl mx-auto px-3 sm:px-4 xl:px-0 space-y-5 pb-10">
            <PageHeader breadcrumbs={[{ label: 'Dashboard', link: '/dashboard' }, { label: 'Authorization For Sub-Agent Template' }]} />

            {/* Top Bar */}
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 bg-white p-4 sm:p-5 rounded-xl border border-gray-200 shadow-sm">
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-gray-800">Sub-Agent Authorization Letter Builder</h1>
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
                        </div>
                        <div className="space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                                <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 flex-1">
                                    <div className="flex-1">
                                        <p className="text-[11px] font-black uppercase tracking-widest text-gray-500">Initial Reference Number</p>
                                        <input
                                            type="text"
                                            value={form.baseRefNo || ''}
                                            onChange={setField('baseRefNo')}
                                            className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-2 py-1 text-sm font-semibold text-gray-700 outline-none focus:border-primary-400"
                                            placeholder="e.g. BIMI19-STAFF-101"
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Padding Controls (Omitted for brevity, using CssPanel pattern) */}
                    <CssPanel label="Document Padding (Content Inset)" open={openCss === 'padding'} onToggle={() => setOpenCss(v => v === 'padding' ? null : 'padding')}>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {['top','right','bottom','left'].map(side => (
                                <NumInput key={side} label={side} value={L.padding?.[side] ?? 50}
                                    onChange={v => setLayout('padding', side, v)} />
                            ))}
                        </div>
                    </CssPanel>

                    {/* Body (BimiEditor) */}
                    <div className="bg-white p-4 sm:p-5 rounded-xl border border-gray-200 shadow-sm space-y-3">
                        <div className="flex items-center justify-between">
                            <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest">Letter Body</p>
                        </div>
                        <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4 space-y-3">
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
                                    </div>
                                ))}
                            </div>
                        </div>
                        <div className="border border-gray-200 rounded-lg overflow-hidden min-h-[220px] flex flex-col">
                            <BimiEditor
                                value={form.body}
                                onChange={(val) => setField('body')(val)}
                                placeholder="This is to certify that {{AGENT_NAME}} is an authorized member of {{PARENT_AGENT_NAME}}..."
                                className="flex-1 border-none shadow-none"
                            />
                        </div>
                    </div>
                </div>

                {/* ══ RIGHT: Live Preview ══ */}
                <div className="xl:sticky xl:top-6">
                    <p className="text-[11px] font-black text-gray-400 uppercase tracking-widest mb-3">Live Preview</p>
                    <div className="bg-gray-100 rounded-xl border border-gray-200 shadow-lg overflow-hidden"
                        style={{ height: `${previewViewportHeight}px`, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: '16px' }}>
                        <div style={{ transform: `scale(${previewScale})`, transformOrigin: 'top center', width: `${PREVIEW_FRAME_WIDTH}px`, flexShrink: 0 }}>
                            <iframe
                                title="Sub-Agent Authorization Letter Live Preview"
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

// Simplified sub-components for the template builder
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

const NumInput = ({ label, value, onChange }) => (
    <div>
        <label className="block text-[10px] font-bold text-gray-400 mb-0.5 uppercase">{label} (px)</label>
        <input type="number" value={value}
            onChange={e => onChange(e.target.value)}
            className="w-full px-2 py-1 text-xs font-bold bg-white border border-gray-200 rounded-lg outline-none focus:border-primary-400 transition-colors text-gray-700"
        />
    </div>
);

export default SubAgentAuthorizationLetterTemplate;
