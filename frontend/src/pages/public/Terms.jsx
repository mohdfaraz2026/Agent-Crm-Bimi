import React, { useState, useEffect, useRef } from 'react';
import { Loader2, ShieldCheck, Clock, ArrowLeft, Menu, X, BookOpen, ExternalLink } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectSettings } from '../../store/slices/settingsSlice';
import termService from '../../services/termService';

const Terms = () => {
    const navigate = useNavigate();
    const settings = useSelector(selectSettings);
    const [terms, setTerms] = useState(null);
    const [loading, setLoading] = useState(true);
    const [sections, setSections] = useState([]);
    const [activeSection, setActiveSection] = useState('');
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const contentRef = useRef(null);

    useEffect(() => {
        const fetchTerms = async () => {
            try {
                const response = await termService.getTerms();
                if (response.success && response.data.content) {
                    const tempDiv = document.createElement('div');
                    tempDiv.innerHTML = response.data.content;
                    const headerNodes = Array.from(tempDiv.querySelectorAll('h2, h3'));
                    
                    const headers = headerNodes.map((header, index) => {
                        const id = `section-${index}`;
                        header.setAttribute('id', id);
                        return {
                            id,
                            text: header.innerText,
                            level: header.tagName.toLowerCase()
                        };
                    });
                    
                    setSections(headers);
                    setTerms({
                        ...response.data,
                        content: tempDiv.innerHTML
                    });
                }
            } catch (error) {
                console.error('Failed to fetch terms:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchTerms();
    }, []);

    // Handle scroll to highlight active section
    useEffect(() => {
        const handleScroll = () => {
            const headingElements = sections.map(s => document.getElementById(s.id)).filter(el => el !== null);
            const scrollPosition = window.scrollY + 100;

            for (let i = headingElements.length - 1; i >= 0; i--) {
                if (scrollPosition >= headingElements[i].offsetTop) {
                    setActiveSection(headingElements[i].id);
                    break;
                }
            }
        };

        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, [sections]);

    const scrollToSection = (id) => {
        const element = document.getElementById(id);
        if (element) {
            const offset = 80;
            const elementPosition = element.getBoundingClientRect().top;
            const offsetPosition = elementPosition + window.pageYOffset - offset;

            window.scrollTo({
                top: offsetPosition,
                behavior: 'smooth'
            });
            setMobileMenuOpen(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center bg-white gap-4">
                <Loader2 className="w-10 h-10 text-slate-900 animate-spin" />
                <p className="text-slate-500 font-medium tracking-tight">Loading documentation...</p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-white font-sans text-slate-900 selection:bg-slate-900 selection:text-white">
            {/* Professional Header */}
            <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-slate-200">
                <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-6">
                        <button 
                            onClick={() => {
                                if (window.history.length > 1) {
                                    navigate(-1);
                                } else {
                                    navigate('/');
                                }
                            }}
                            className="p-2 hover:bg-slate-100 rounded-lg transition-colors text-slate-500 hover:text-slate-900"
                            title="Go Back"
                        >
                            <ArrowLeft className="w-5 h-5" />
                        </button>
                        <div className="h-6 w-px bg-slate-200 hidden sm:block" />
                        <div className="flex items-center gap-3">
                            {settings?.logo_light && (
                                <img src={settings.logo_light} alt="Platform Logo" className="h-8 w-auto object-contain" />
                            )}
                            <span className="font-bold text-slate-900 tracking-tight hidden sm:block">
                                {settings?.platform_name || 'Terms & Conditions'}
                            </span>
                        </div>
                    </div>

                    <div className="flex items-center gap-4">
                        <div className="hidden md:flex items-center gap-2 text-slate-500 text-sm">
                            <Clock className="w-4 h-4" />
                            <span>Updated: {terms ? new Date(terms.updatedAt).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' }) : 'N/A'}</span>
                        </div>
                        <button 
                            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                            className="md:hidden p-2 hover:bg-slate-100 rounded-lg transition-colors"
                        >
                            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                        </button>
                    </div>
                </div>
            </header>

            <main className="max-w-7xl mx-auto px-4 py-12 flex flex-col md:flex-row gap-12">
                {/* Table of Contents - Desktop Sidebar */}
                <aside className="hidden md:block w-72 shrink-0">
                    <div className="sticky top-28">
                        <div className="flex items-center gap-2 text-slate-400 font-bold text-[10px] uppercase tracking-[0.2em] mb-6">
                            <BookOpen className="w-3.5 h-3.5" />
                            Table of Contents
                        </div>
                        <nav className="space-y-1 border-l border-slate-100 ml-1.5">
                            {sections.length > 0 ? (
                                sections.map((sec) => (
                                    <button
                                        key={sec.id}
                                        onClick={() => scrollToSection(sec.id)}
                                        className={`
                                            w-full text-left py-2 px-4 text-sm transition-all relative
                                            ${sec.level === 'h3' ? 'pl-8 text-[13px] opacity-70' : 'font-semibold'}
                                            ${activeSection === sec.id 
                                                ? 'text-slate-900 bg-slate-50/50 border-l-2 border-slate-900 -ml-[2px]' 
                                                : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50/30 border-l-2 border-transparent -ml-[2px]'
                                            }
                                        `}
                                    >
                                        {sec.text}
                                    </button>
                                ))
                            ) : (
                                <p className="text-slate-400 text-xs px-4 italic">No sections found</p>
                            )}
                        </nav>
                    </div>
                </aside>

                {/* Main Content Area */}
                <article className="flex-1 min-w-0">
                    <div className="mb-12">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-50 border border-slate-100 text-slate-500 text-[10px] font-bold uppercase tracking-wider mb-4">
                            <ShieldCheck className="w-3 h-3 text-slate-800" />
                            Official Policy
                        </div>
                        <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight mb-6">
                            {terms?.title || 'Terms & Conditions'}
                        </h1>
                        <p className="text-slate-500 text-lg leading-relaxed max-w-2xl">
                            Please review the terms and conditions carefully. These policies govern your use of the platform and our partnership.
                        </p>
                    </div>

                    <div className="bg-slate-50/50 border border-slate-200 rounded-2xl p-1 mb-12">
                        <div className="bg-white rounded-[calc(1rem-2px)] border border-slate-100 p-8 sm:p-12 shadow-sm">
                            {terms?.content ? (
                                <div 
                                    ref={contentRef}
                                    className="prose prose-slate max-w-none 
                                        prose-headings:text-slate-900 prose-headings:font-bold prose-headings:tracking-tight
                                        prose-h2:text-2xl prose-h2:mt-12 prose-h2:mb-6 prose-h2:pb-4 prose-h2:border-b prose-h2:border-slate-100
                                        prose-h3:text-xl prose-h3:mt-8 prose-h3:mb-4
                                        prose-p:text-slate-600 prose-p:leading-[1.8] prose-p:mb-6
                                        prose-strong:text-slate-900 prose-strong:font-bold
                                        prose-ul:list-disc prose-ul:marker:text-slate-300
                                        prose-li:text-slate-600 prose-li:mb-2
                                        [&_table]:w-full [&_table]:border-collapse [&_table]:my-10 [&_table]:text-sm
                                        [&_th]:bg-slate-50 [&_th]:text-slate-900 [&_th]:p-4 [&_th]:border [&_th]:border-slate-200 [&_th]:text-left [&_th]:font-bold
                                        [&_td]:p-4 [&_td]:border [&_td]:border-slate-100 [&_td]:text-slate-600
                                        [&_a]:text-slate-900 [&_a]:underline [&_a]:underline-offset-4 [&_a]:font-bold hover:[&_a]:bg-slate-50
                                    "
                                    dangerouslySetInnerHTML={{ __html: terms.content }}
                                />
                            ) : (
                                <div className="text-center py-20 bg-slate-50/50 rounded-xl border-2 border-dashed border-slate-200">
                                    <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-4" />
                                    <p className="text-slate-400 font-bold text-sm uppercase tracking-widest">
                                        No content has been published yet.
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Full Page Width Footer Information */}
                    <div className="border-t border-slate-100 pt-12 mt-12 grid grid-cols-1 sm:grid-cols-2 gap-8 pb-12">
                        <div>
                            <h4 className="font-bold text-slate-900 mb-2">Need clarification?</h4>
                            <p className="text-slate-500 text-sm leading-relaxed mb-4">
                                If you have questions regarding these terms, please contact our legal department or your account manager.
                            </p>
                            <a 
                                href={`mailto:${settings?.contact_email || 'legal@yourdomain.com'}`}
                                className="inline-flex items-center gap-2 text-slate-900 font-bold text-sm underline underline-offset-4 hover:opacity-70 transition-opacity"
                            >
                                Contact Legal Support
                                <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                        </div>
                        <div className="bg-slate-50 rounded-2xl p-6 flex items-start gap-4">
                            <ShieldCheck className="w-6 h-6 text-slate-900 shrink-0 mt-1" />
                            <div>
                                <h4 className="font-bold text-slate-900 mb-1">Secure & Binding</h4>
                                <p className="text-slate-500 text-xs leading-relaxed">
                                    By using this platform, you agree to these binding terms. Unauthorized use is prohibited and subject to legal action.
                                </p>
                            </div>
                        </div>
                    </div>
                </article>
            </main>

            {/* Institutional Footer */}
            <footer className="bg-slate-50 border-t border-slate-200 py-12">
                <div className="max-w-7xl mx-auto px-4 flex flex-col md:flex-row justify-between items-center gap-6">
                    <div className="flex items-center gap-3">
                        {settings?.logo_light && (
                            <img src={settings.logo_light} alt="University Logo" className="h-6 w-auto grayscale opacity-50" />
                        )}
                        <span className="text-xs font-bold text-slate-400 tracking-[0.1em] uppercase">
                            BIMI University Official Documentation
                        </span>
                    </div>
                    <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest text-center md:text-right">
                        © {new Date().getFullYear()} BIMI University. All Rights Reserved. Protected by International IP Law.
                    </p>
                </div>
            </footer>

            {/* Mobile Navigation Drawer */}
            {mobileMenuOpen && (
                <div className="fixed inset-0 z-[60] md:hidden">
                    <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)} />
                    <div className="absolute top-0 right-0 h-full w-80 bg-white shadow-2xl p-6 overflow-y-auto">
                        <div className="flex items-center justify-between mb-8">
                            <span className="font-bold uppercase tracking-widest text-xs text-slate-400">Navigation</span>
                            <button onClick={() => setMobileMenuOpen(false)} className="p-2 hover:bg-slate-100 rounded-lg">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <nav className="space-y-2">
                            {sections.map((sec) => (
                                <button
                                    key={sec.id}
                                    onClick={() => scrollToSection(sec.id)}
                                    className={`
                                        w-full text-left py-3 px-4 rounded-xl text-sm transition-all
                                        ${sec.level === 'h3' ? 'pl-8 opacity-70' : 'font-bold'}
                                        ${activeSection === sec.id 
                                            ? 'bg-slate-900 text-white' 
                                            : 'text-slate-600 hover:bg-slate-50'
                                        }
                                    `}
                                >
                                    {sec.text}
                                </button>
                            ))}
                        </nav>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Terms;
