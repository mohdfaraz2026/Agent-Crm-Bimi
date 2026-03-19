import React, { useEffect, useState } from 'react';
import { Loader2, Printer, ArrowLeft } from 'lucide-react';
import documentTemplateService from '../../services/documentTemplateService';

const TEMPLATE_NAME = 'Authorization Letter';
const PREVIEW_DRAFT_STORAGE_KEY = 'authorization-letter-preview-draft';
const DEFAULT_TEMPLATE_FONT_COLOR = '#1a3a6e';
const DEFAULT_LAYOUT = {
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
const PREVIEW_VARIABLES = {
    '{{date}}': 'DD.MM.YYYY',
    '{{agent_name}}': 'Agent Name',
};

const AuthorizationLetterPreview = () => {
    const [loading, setLoading] = useState(true);
    const [template, setTemplate] = useState(null);

    useEffect(() => {
        fetchTemplate();
    }, []);

    const getDraftTemplate = () => {
        try {
            const rawDraft = localStorage.getItem(PREVIEW_DRAFT_STORAGE_KEY);
            if (!rawDraft) return null;

            const parsedDraft = JSON.parse(rawDraft);
            if (parsedDraft?.templateName !== TEMPLATE_NAME) return null;

            return parsedDraft;
        } catch (error) {
            console.error('Failed to parse authorization letter preview draft:', error);
            return null;
        }
    };

    const fetchTemplate = async () => {
        const draftTemplate = getDraftTemplate();

        try {
            setLoading(true);
            const res = await documentTemplateService.getTemplateByName(TEMPLATE_NAME);
            const savedTemplate = res.success && res.data ? res.data : null;

            const savedUpdatedAt = savedTemplate?.updatedAt ? new Date(savedTemplate.updatedAt).getTime() : 0;
            const draftUpdatedAt = draftTemplate?.__draftUpdatedAt || 0;
            const preferredTemplate = draftTemplate && draftUpdatedAt >= savedUpdatedAt ? draftTemplate : savedTemplate;

            if (preferredTemplate) {
                setTemplate({
                    ...preferredTemplate,
                    layout: { ...DEFAULT_LAYOUT, ...(preferredTemplate.layout || {}) },
                });
            }
        } catch (error) {
            if (draftTemplate) {
                setTemplate({
                    ...draftTemplate,
                    layout: { ...DEFAULT_LAYOUT, ...(draftTemplate.layout || {}) },
                });
            } else {
                console.error('Error fetching template for preview:', error);
            }
        } finally {
            setLoading(false);
        }
    };

    const replacePlaceholders = (html) => {
        if (!html) {
            return '<span style="color:#ccc;font-style:italic">Letter body will appear here...</span>';
        }

        return Object.entries(PREVIEW_VARIABLES).reduce((content, [token, value]) => {
            const replacement = token === '{{agent_name}}'
                ? `<strong>${value}</strong>`
                : value;
            return content.replaceAll(token, replacement);
        }, html);
    };

    if (loading) {
        return (
            <div className="flex h-screen flex-col items-center justify-center space-y-4 bg-gray-50 py-24">
                <Loader2 className="h-10 w-10 animate-spin text-slate-600" />
                <p className="font-medium text-gray-500">Generating Document Preview...</p>
            </div>
        );
    }

    if (!template) {
        return (
            <div className="flex h-screen flex-col items-center justify-center bg-gray-50 p-8 text-center">
                <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-slate-100">
                    <span className="text-xl font-black text-slate-400">!</span>
                </div>
                <h1 className="mb-2 text-xl font-bold text-gray-900">No Template Found</h1>
                <p className="mb-6 max-w-sm text-sm text-gray-500">
                    Please create and save an "Authorization Letter" template in the builder page first.
                </p>
                <button
                    onClick={() => window.location.href = '/templates/authorization-letter'}
                    className="rounded-xl bg-blue-600 px-6 py-2.5 font-bold text-white shadow-lg transition-all hover:bg-blue-700"
                >
                    Back to Builder
                </button>
            </div>
        );
    }

    const L = template.layout || DEFAULT_LAYOUT;
    const templateTextColor = template.fontColor || DEFAULT_TEMPLATE_FONT_COLOR;

    return (
        <div className="authorization-letter-preview-page min-h-screen bg-gray-100 px-4 py-10">
            <div className="mx-auto mb-6 flex w-full max-w-[860px] items-center justify-between no-print">
                <button
                    onClick={() => window.close()}
                    className="flex items-center gap-2 text-sm font-bold text-gray-500 transition-all hover:text-gray-900"
                >
                    <ArrowLeft className="h-4 w-4" />
                    Close Preview
                </button>
                <button
                    onClick={() => window.print()}
                    className="flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-100 transition-all hover:bg-blue-700 active:scale-95"
                >
                    <Printer className="h-4 w-4" />
                    Print Document
                </button>
            </div>

            <div className="authorization-letter-print-shell mx-auto w-full max-w-[860px] rounded-2xl border border-gray-200 bg-gray-50 p-6 shadow-xl print:border-0 print:bg-white print:p-0 print:shadow-none">
                <div
                    className="authorization-letter-print-document mx-auto bg-white relative overflow-hidden"
                    style={{ width: '620px', minHeight: '877px', fontFamily: 'Times New Roman, serif' }}
                >
                    <img
                        src="http://localhost:5050/public/docs/auth-letter/frame.png"
                        className="absolute inset-0 z-0 h-full w-full object-fill pointer-events-none"
                        alt="Frame"
                        onError={(e) => { e.target.style.display = 'none'; }}
                    />

                    <div
                        className="authorization-letter-print-content relative z-10 flex h-full flex-col"
                        style={{
                            paddingTop: L.padding?.top ?? 50,
                            paddingRight: L.padding?.right ?? 55,
                            paddingBottom: L.padding?.bottom ?? 50,
                            paddingLeft: L.padding?.left ?? 55,
                        }}
                    >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
                            <div
                                style={{
                                    width: L.headerLeft?.width ?? 160,
                                    fontSize: '11px',
                                    fontWeight: '700',
                                    color: templateTextColor,
                                    lineHeight: '1.5',
                                    textAlign: 'center',
                                    whiteSpace: 'pre-line',
                                    marginTop: L.headerLeft?.marginTop ?? 0,
                                }}
                            >
                                {template.headerLeft || <span style={{ color: '#ccc' }}>Left header text</span>}
                            </div>

                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: L.logo?.marginTop ?? 0, marginBottom: L.logo?.marginBottom ?? 0 }}>
                                {template.logo
                                    ? <img src={template.logo} alt="Logo" style={{ width: L.logo?.width ?? 65, height: L.logo?.height ?? 65, objectFit: 'contain' }} />
                                    : <div style={{ width: 65, height: 65, border: '2px dashed #ccc', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, color: '#ccc' }}>LOGO</div>}
                            </div>

                            <div
                                style={{
                                    width: L.headerRight?.width ?? 160,
                                    fontSize: '11px',
                                    fontWeight: '700',
                                    color: templateTextColor,
                                    lineHeight: '1.5',
                                    textAlign: 'center',
                                    whiteSpace: 'pre-line',
                                    marginTop: L.headerRight?.marginTop ?? 0,
                                }}
                            >
                                {template.headerRight || <span style={{ color: '#ccc' }}>Right header text</span>}
                            </div>
                        </div>

                        <div style={{ height: 2, background: templateTextColor, opacity: 0.35, marginBottom: 16 }} />

                        <div style={{ fontSize: 12, fontWeight: 700, color: templateTextColor, marginBottom: 12 }}>
                            Date: {PREVIEW_VARIABLES['{{date}}']}
                        </div>

                        <div style={{ textAlign: 'center', fontSize: 14, fontWeight: 900, color: templateTextColor, letterSpacing: 1, marginBottom: 18, textTransform: 'uppercase' }}>
                            Letter of Authorization
                        </div>

                        <div
                            style={{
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
                            dangerouslySetInnerHTML={{ __html: replacePlaceholders(template.body) }}
                        />

                        <div style={{ marginTop: 40, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
                            <div
                                style={{
                                    textAlign: 'left',
                                    minWidth: 140,
                                    marginTop: L.footerLeft?.marginTop ?? 0,
                                    marginBottom: L.footerLeft?.marginBottom ?? 0,
                                    marginLeft: L.footerLeft?.left ?? 0,
                                    marginRight: L.footerLeft?.right ?? 0,
                                }}
                            >
                                <div style={{ fontSize: 11, fontWeight: 700, color: templateTextColor, whiteSpace: 'pre-line' }}>
                                    {template.footerLeft || <span style={{ color: '#ccc' }}>Left label</span>}
                                </div>
                            </div>

                            <div
                                style={{
                                    position: 'relative',
                                    minWidth: L.stamp?.width ?? 80,
                                    height: L.stamp?.height ?? 80,
                                    marginTop: L.stamp?.marginTop ?? 0,
                                    marginBottom: L.stamp?.marginBottom ?? 0,
                                    marginLeft: L.stamp?.left ?? 0,
                                    marginRight: L.stamp?.right ?? 0,
                                }}
                            >
                                {template.stamp
                                    ? <img src={template.stamp} alt="Stamp" style={{ width: L.stamp?.width ?? 80, height: L.stamp?.height ?? 80, objectFit: 'contain', opacity: 0.85, display: 'block' }} />
                                    : <div style={{ width: L.stamp?.width ?? 80, height: L.stamp?.height ?? 80, border: '2px dashed #ccc', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, color: '#ccc' }}>STAMP</div>}

                                {template.signature
                                    ? <img src={template.signature} alt="Signature" style={{ position: 'absolute', top: L.signature?.marginTop ?? 0, left: L.signature?.left ?? 0, right: L.signature?.right ?? 0, width: L.signature?.width ?? 110, height: L.signature?.height ?? 40, objectFit: 'contain' }} />
                                    : <div style={{ position: 'absolute', top: L.signature?.marginTop ?? 0, left: L.signature?.left ?? 0, width: L.signature?.width ?? 110, height: L.signature?.height ?? 40, border: '1px dashed #ccc', borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, color: '#ccc' }}>Signature</div>}
                            </div>

                            <div
                                style={{
                                    textAlign: 'right',
                                    minWidth: 140,
                                    marginTop: L.footerRight?.marginTop ?? 0,
                                    marginBottom: L.footerRight?.marginBottom ?? 0,
                                    marginLeft: L.footerRight?.left ?? 0,
                                    marginRight: L.footerRight?.right ?? 0,
                                }}
                            >
                                <div style={{ fontSize: 11, fontWeight: 700, color: templateTextColor, whiteSpace: 'pre-line' }}>
                                    {template.footerRight || <span style={{ color: '#ccc' }}>Right label</span>}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <style dangerouslySetInnerHTML={{ __html: `
                @media print {
                    @page {
                        margin: 0;
                        size: A4 portrait;
                    }
                    html, body {
                        background: white !important;
                        margin: 0 !important;
                        padding: 0 !important;
                    }
                    body * {
                        visibility: hidden !important;
                    }
                    .no-print { display: none !important; }
                    .authorization-letter-print-document,
                    .authorization-letter-print-document * {
                        visibility: visible !important;
                    }
                    .authorization-letter-print-document {
                        position: relative !important;
                        top: 0 !important;
                        left: 0 !important;
                        transform: none !important;
                        margin: 0 auto !important;
                        width: 196mm !important;
                        min-height: 277mm !important;
                        max-width: 196mm !important;
                        box-shadow: none !important;
                        border: none !important;
                        overflow: visible !important;
                        page-break-after: avoid !important;
                    }
                    .authorization-letter-print-content {
                        box-sizing: border-box !important;
                        min-height: 277mm !important;
                    }
                    .authorization-letter-preview-page,
                    .authorization-letter-print-shell {
                        background: white !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        border: none !important;
                        box-shadow: none !important;
                    }
                    .authorization-letter-print-shell {
                        width: 100% !important;
                        max-width: none !important;
                        display: flex !important;
                        justify-content: center !important;
                    }
                }
            `}} />
        </div>
    );
};

export default AuthorizationLetterPreview;
