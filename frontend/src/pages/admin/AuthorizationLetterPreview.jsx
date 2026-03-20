import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Printer, ArrowLeft } from 'lucide-react';
import documentTemplateService from '../../services/documentTemplateService';
import {
    AUTHORIZATION_LETTER_TEMPLATE_NAME,
    buildAuthorizationLetterHtml,
    normalizeAuthorizationLetterTemplate,
} from '../../utils/authorizationLetterRenderer';

const PREVIEW_DRAFT_STORAGE_KEY = 'authorization-letter-preview-draft';
const PREVIEW_VARIABLES = {
    '{{DATE}}': 'DD.MM.YYYY',
    '{{date}}': 'DD.MM.YYYY',
    '{{AGENT_NAME}}': '<strong>AGENT NAME</strong>',
    '{{agent_name}}': '<strong>AGENT NAME</strong>',
    '{{AGENT_COMPANY}}': 'AGENT COMPANY',
    '{{agent_company}}': 'AGENT COMPANY',
};

const AuthorizationLetterPreview = () => {
    const [loading, setLoading] = useState(true);
    const [template, setTemplate] = useState(null);
    const previewFrameRef = useRef(null);

    useEffect(() => {
        fetchTemplate();
    }, []);

    const getDraftTemplate = () => {
        try {
            const rawDraft = localStorage.getItem(PREVIEW_DRAFT_STORAGE_KEY);
            if (!rawDraft) return null;

            const parsedDraft = JSON.parse(rawDraft);
            if (parsedDraft?.templateName !== AUTHORIZATION_LETTER_TEMPLATE_NAME) return null;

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
            const res = await documentTemplateService.getTemplateByName(AUTHORIZATION_LETTER_TEMPLATE_NAME);
            const savedTemplate = res.success && res.data ? res.data : null;

            const savedUpdatedAt = savedTemplate?.updatedAt ? new Date(savedTemplate.updatedAt).getTime() : 0;
            const draftUpdatedAt = draftTemplate?.__draftUpdatedAt || 0;
            const preferredTemplate = draftTemplate && draftUpdatedAt >= savedUpdatedAt ? draftTemplate : savedTemplate;

            if (preferredTemplate) {
                setTemplate(normalizeAuthorizationLetterTemplate(preferredTemplate));
            }
        } catch (error) {
            if (draftTemplate) {
                setTemplate(normalizeAuthorizationLetterTemplate(draftTemplate));
            } else {
                console.error('Error fetching template for preview:', error);
            }
        } finally {
            setLoading(false);
        }
    };

    const handlePrint = () => {
        const previewWindow = previewFrameRef.current?.contentWindow;
        if (!previewWindow) return;

        previewWindow.focus();
        previewWindow.print();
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

    const previewHtml = buildAuthorizationLetterHtml(template, PREVIEW_VARIABLES);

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
                    onClick={handlePrint}
                    className="flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-100 transition-all hover:bg-blue-700 active:scale-95"
                >
                    <Printer className="h-4 w-4" />
                    Print Document
                </button>
            </div>

            <div className="authorization-letter-print-shell mx-auto w-full max-w-[860px] rounded-2xl border border-gray-200 bg-gray-50 p-6 shadow-xl print:border-0 print:bg-white print:p-0 print:shadow-none">
                <iframe
                    ref={previewFrameRef}
                    title="Authorization Letter Preview"
                    srcDoc={previewHtml}
                    className="mx-auto block border-0 bg-white"
                    style={{ width: '620px', height: '877px' }}
                />
            </div>
        </div>
    );
};

export default AuthorizationLetterPreview;
