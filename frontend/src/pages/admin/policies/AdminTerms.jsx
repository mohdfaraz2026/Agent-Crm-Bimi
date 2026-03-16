import React, { useState, useEffect } from 'react';
import { Editor } from '@tinymce/tinymce-react';
import { Save, FileText, Loader2, CheckCircle, AlertTriangle } from 'lucide-react';
import termService from '../../../services/termService';
import { useToast } from '../../../components/ui/toast';
import PageHeader from '../../../components/layout/PageHeader';

const AdminTerms = () => {
    const [title, setTitle] = useState('Terms and Conditions');
    const [content, setContent] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [exists, setExists] = useState(false);
    const toast = useToast();

    useEffect(() => {
        const fetchTerms = async () => {
            try {
                setLoading(true);
                const response = await termService.getTerms();
                if (response.success && response.data) {
                    setTitle(response.data.title || 'Terms and Conditions');
                    setContent(response.data.content || '');
                    setExists(true);
                }
            } catch (error) {
                console.error('Error fetching terms:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchTerms();
    }, []);

    const handleSave = async () => {
        if (!title.trim() || !content.trim()) {
            toast.warning('Title and content are required.');
            return;
        }

        try {
            setSaving(true);
            const response = await termService.updateTerms({ title, content });
            if (response.success) {
                toast.success(exists ? 'Terms updated successfully!' : 'Terms created successfully!');
                setExists(true);
            }
        } catch (error) {
            console.error('Error saving terms:', error);
            toast.error(error.response?.data?.message || 'Failed to save terms.');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[400px] gap-4">
                <Loader2 className="w-10 h-10 text-indigo-600 animate-spin" />
                <p className="text-gray-500 font-medium animate-pulse">Loading terms editor...</p>
            </div>
        );
    }

    return (
        <div className="w-full space-y-6 animate-in fade-in duration-500 pb-20">
            <PageHeader
                breadcrumbs={[
                    { label: 'Dashboard', link: '/dashboard' },
                    { label: 'Policies', link: '#' },
                    { label: 'Terms & Conditions' }
                ]}
            />

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                {/* Header Section */}
                <div className="p-6 border-b border-gray-100 flex items-center gap-4">
                    <div className="p-2.5 bg-indigo-50 rounded-xl text-indigo-600">
                        <FileText className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-xl font-bold text-gray-900">Terms Management</h1>
                        <p className="text-gray-500 text-xs mt-0.5">Edit and manage your platform's Terms and Conditions.</p>
                    </div>
                </div>

                {/* Editor Section */}
                <div className="p-6 space-y-6">
                    <div className="space-y-1.5">
                        <label className="text-sm font-semibold text-gray-700">Document Title</label>
                        <input
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="e.g. Terms and Conditions"
                            className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500/10 focus:border-indigo-500 focus:bg-white transition-all outline-none text-gray-800"
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-sm font-semibold text-gray-700">Content Editor</label>
                        <div className="rounded-lg border border-gray-200 overflow-hidden">
                            <Editor
                                tinymceScriptSrc="https://cdnjs.cloudflare.com/ajax/libs/tinymce/6.7.0/tinymce.min.js"
                                value={content}
                                onEditorChange={(newContent) => setContent(newContent)}
                                init={{
                                    height: 500,
                                    menubar: true,
                                    plugins: [
                                        'advlist', 'autolink', 'lists', 'link', 'image', 'charmap', 'preview',
                                        'anchor', 'searchreplace', 'visualblocks', 'code', 'fullscreen',
                                        'insertdatetime', 'media', 'table', 'code', 'help', 'wordcount'
                                    ],
                                    toolbar: 'undo redo | blocks | ' +
                                        'bold italic forecolor | alignleft aligncenter ' +
                                        'alignright alignjustify | bullist numlist outdent indent | ' +
                                        'table | removeformat | help',
                                    content_style: 'body { font-family:Inter,Helvetica,Arial,sans-serif; font-size:14px }',
                                    branding: false,
                                    promotion: false,
                                    skin: 'oxide',
                                    content_css: 'default'
                                }}
                            />
                        </div>
                    </div>
                </div>

                {/* Action Footer */}
                <div className="p-6 bg-gray-50 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3 text-gray-500">
                        <AlertTriangle className="w-5 h-5 shrink-0 text-amber-500" />
                        <p className="text-xs">
                            Changes saved here will be immediately visible to all users on the public <span className="underline cursor-pointer font-medium hover:text-indigo-600" onClick={() => window.open('/terms', '_blank')}>/terms</span> page.
                        </p>
                    </div>

                    <button
                        onClick={handleSave}
                        disabled={saving}
                        className={`min-w-[180px] flex items-center justify-center gap-2 px-6 py-3 rounded-lg font-bold text-white shadow-sm transition-all active:scale-[0.98] ${
                            saving 
                            ? 'bg-indigo-400 cursor-not-allowed' 
                            : 'bg-indigo-600 hover:bg-white hover:text-indigo-600 hover:border-indigo-600 border border-transparent'
                        }`}
                    >
                        {saving ? (
                            <>
                                <Loader2 className="w-5 h-5 animate-spin" />
                                Saving...
                            </>
                        ) : (
                            <>
                                <Save className="w-5 h-5" />
                                {exists ? 'Update Terms' : 'Create Terms'}
                            </>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AdminTerms;
