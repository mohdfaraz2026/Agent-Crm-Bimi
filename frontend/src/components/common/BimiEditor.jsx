import React, { useState, useEffect, useRef, useCallback } from 'react';
import apiClient from '../../services/apiClient';
import { 
    Bold, Italic, Underline, Strikethrough, AlignLeft, AlignCenter, AlignRight, 
    List, ListOrdered, Link, Image as ImageIcon, Table as TableIcon,
    Code, Type, Palette, Highlighter, ChevronDown, Check, Undo, Redo, 
    Trash2, Maximize2, Minimize2, MoreVertical, Subscript, Superscript,
    Heading1, Heading2, Heading3, TextQuote, Eraser, Columns, Rows, Plus,
    X, Save, FileCode, GripVertical, Search, Languages, HelpCircle,
    RotateCcw, RotateCw, Move, Minus, Hash, Smile, FileImage, Download,
    Upload, Monitor, Globe, BookOpen, Terminal, Quote, SeparatorHorizontal,
    Superscript as SuperscriptIcon, Subscript as SubscriptIcon,
    History, AlertTriangle, Moon, Sun, DownloadCloud, Eye,
    Paperclip, Lock, PenLine, IndentDecrease, Triangle, Sparkles
} from 'lucide-react';

const BLOCK_SELECTOR = 'p, div, li, blockquote, h1, h2, h3, h4, h5, h6, pre, td, th';
const LINE_SPACING_OPTIONS = ['1', '1.15', '1.3', '1.5', '1.75', '2', '2.5', '3'];

const clampFontSizeValue = (rawSize) => {
    const parsed = parseInt(String(rawSize).replace('px', '').trim(), 10);
    const safe = Number.isFinite(parsed) ? Math.max(8, Math.min(120, parsed)) : 16;
    return `${safe}px`;
};

const normalizeHexColor = (rawColor) => {
    if (!rawColor) return null;
    const color = String(rawColor).trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/i.test(color)) return color;
    if (/^#[0-9a-f]{3}$/i.test(color)) {
        return `#${color[1]}${color[1]}${color[2]}${color[2]}${color[3]}${color[3]}`;
    }
    return null;
};

const rgbStringToHex = (rawColor) => {
    const normalizedHex = normalizeHexColor(rawColor);
    if (normalizedHex) return normalizedHex;
    if (!rawColor) return null;
    const matches = String(rawColor).match(/\d+(\.\d+)?/g);
    if (!matches || matches.length < 3) return null;
    const [r, g, b] = matches.slice(0, 3).map((value) => {
        const parsed = Number.parseFloat(value);
        if (!Number.isFinite(parsed)) return 0;
        return Math.max(0, Math.min(255, Math.round(parsed)));
    });
    return `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
};

/**
 * Editor V4.1 - Ultra-advanced rich text editor.
 * Features: version history, media embeds, dark mode, export to PDF, accessibility checker,
 * drag-drop image upload, enhanced table controls, and customizable primary color.
 */
const BimiEditor = ({ 
    value, 
    onChange, 
    placeholder = "Start typing your masterpiece...", 
    className = "",
    primaryColor = "#4b5563", // default slate gray (was blue)
    onFileAttach
}) => {
    const editorRef = useRef(null);
    const containerRef = useRef(null);
    const toolbarRef = useRef(null);
    const resizeOverlayRef = useRef(null);
    const fileInputRef = useRef(null);
    const attachmentInputRef = useRef(null);
    const savedRangeRef = useRef(null);
    const dropZoneRef = useRef(null);
    
    const [htmlMode, setHtmlMode] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const darkMode = false;
    const [activeStyles, setActiveStyles] = useState({});
    const [isFocused, setIsFocused] = useState(false);
    const [stats, setStats] = useState({ words: 0, chars: 0, readingTime: 0 });
    const [activeColor, setActiveColor] = useState('#000000');
    const [activeFont, setActiveFont] = useState('Arial');
    const [activeFontSize, setActiveFontSize] = useState('16px');
    const [showFormattingBar, setShowFormattingBar] = useState(
        () => (typeof window !== 'undefined' ? window.innerWidth >= 768 : true)
    );
    const [confidentialMode, setConfidentialMode] = useState(false);
    const [signatureText, setSignatureText] = useState('Best regards,\nBIMI Team');
    
    // Version history
    const [history, setHistory] = useState([]);
    const [historyIndex, setHistoryIndex] = useState(-1);
    const [showHistorySlider, setShowHistorySlider] = useState(false);
    const [isUndoingRedoing, setIsUndoingRedoing] = useState(false);

    const [showColorPicker, setShowColorPicker] = useState(false);
    const [showFontPicker, setShowFontPicker] = useState(false);
    const [showFontSizePicker, setShowFontSizePicker] = useState(false);
    const [showHeadingPicker, setShowHeadingPicker] = useState(false);
    const [showSpecialChars, setShowSpecialChars] = useState(false);
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);
    const [showAlignMenu, setShowAlignMenu] = useState(false);
    const [showMoreMenu, setShowMoreMenu] = useState(false);
    const [showComposeMoreMenu, setShowComposeMoreMenu] = useState(false);
    const [showLineSpacingMenu, setShowLineSpacingMenu] = useState(false);
    const [lineSpacing, setLineSpacing] = useState('1.5');
    const [customFontSizeInput, setCustomFontSizeInput] = useState('16');

    const closeAllPopups = useCallback(() => {
        setShowColorPicker(false);
        setShowFontPicker(false);
        setShowFontSizePicker(false);
        setShowHeadingPicker(false);
        setShowSpecialChars(false);
        setShowEmojiPicker(false);
        setShowAlignMenu(false);
        setShowMoreMenu(false);
        setShowComposeMoreMenu(false);
        setShowLineSpacingMenu(false);
    }, []);
    const [showTableTools, setShowTableTools] = useState(false);
    const [showHelp, setShowHelp] = useState(false);
    const [showEmbedModal, setShowEmbedModal] = useState(false);
    const [embedUrl, setEmbedUrl] = useState('');
    const [embedType, setEmbedType] = useState('youtube');
    const [accessibilityWarnings, setAccessibilityWarnings] = useState([]);
    const [showAccessibilityPanel, setShowAccessibilityPanel] = useState(false);
    
    const [selectedElement, setSelectedElement] = useState(null);
    const [resizing, setResizing] = useState(false);

    // Available fonts
    const fonts = [
        'Arial', 'Verdana', 'Helvetica', 'Times New Roman', 'Georgia', 
        'Courier New', 'Tahoma', 'Trebuchet MS', 'Impact', 'Comic Sans MS'
    ];

    // Font sizes (in px)
    const fontSizes = ['12px', '14px', '16px', '18px', '20px', '24px', '30px', '36px', '48px', '60px', '72px'];
    const lineSpacingOptions = LINE_SPACING_OPTIONS;

    // Common special characters
    const specialChars = [
        '©', '®', '™', '€', '£', '¥', '¢', '§', '¶', '•', '·', '†', '‡', '±',
        '≠', '≈', '∞', '≤', '≥', '÷', '×', '√', '∫', '∑', '∏', '∂', '∆', 'Ω',
        'π', 'μ', 'α', 'β', 'γ', 'θ', 'λ', '←', '→', '↑', '↓', '↔', '⌘', '⌥'
    ];

    // Emojis (common set)
    const emojis = [
        '😀', '😁', '😂', '🤣', '😃', '😄', '😅', '😆', '😉', '😊',
        '😋', '😎', '😍', '😘', '🥰', '😗', '😙', '😚', '🙂', '🤗',
        '🤔', '😐', '😑', '😶', '🙄', '😏', '😣', '😥', '😮', '🤐',
        '😯', '😪', '😫', '😴', '😌', '😛', '😜', '😝', '🤤', '😒',
        '😓', '😔', '😕', '🙃', '🤑', '😲', '☹️', '🙁', '😖', '😞',
        '😟', '😤', '😢', '😭', '😦', '😧', '😨', '😩', '🤯', '😬'
    ];

    // Keyboard shortcuts help
    const shortcuts = [
        { keys: 'Ctrl+B', desc: 'Bold' },
        { keys: 'Ctrl+I', desc: 'Italic' },
        { keys: 'Ctrl+U', desc: 'Underline' },
        { keys: 'Ctrl+Z', desc: 'Undo' },
        { keys: 'Ctrl+Y', desc: 'Redo' },
        { keys: 'Ctrl+K', desc: 'Insert Link' },
        { keys: 'Ctrl+Shift+7', desc: 'Numbered List' },
        { keys: 'Ctrl+Shift+8', desc: 'Bullet List' },
        { keys: 'Ctrl+Shift+9', desc: 'Blockquote' },
        { keys: 'Ctrl+Shift+C', desc: 'Code Block' },
        { keys: 'Ctrl+Shift+H', desc: 'Horizontal Rule' },
        { keys: 'Ctrl+Shift+F', desc: 'Find' },
        { keys: 'Ctrl+Shift+S', desc: 'Save to History' },
        { keys: 'Ctrl+Shift+Z', desc: 'Redo' },
    ];

    // Color Palette
    const colors = [
        '#000000', '#4b5563', '#9ca3af', '#ffffff', 
        '#ef4444', '#f97316', '#f59e0b', '#10b981', 
        '#3b82f6', '#6366f1', '#8b5cf6', '#d946ef',
        '#fecaca', '#fed7aa', '#fef08a', '#bbf7d0',
        '#bfdbfe', '#c7d2fe', '#ddd6fe', '#fae8ff'
    ];

    // Sync editor content with value prop (External → Internal)
    useEffect(() => {
        if (editorRef.current) {
            const currentHtml = editorRef.current.innerHTML;
            if (value !== undefined && value !== currentHtml) {
                editorRef.current.innerHTML = value || '';
                // Update stats and history if it's a significant change (like template load)
                if (value && Math.abs(value.length - currentHtml.length) > 20) {
                    updateStats();
                }
            }
        }
    }, [value]);

    // Initial value setup (run once)
    useEffect(() => {
        if (editorRef.current) {
            const initialHtml = value || '';
            editorRef.current.innerHTML = initialHtml;
            // Save initial state to history
            setHistory([initialHtml]);
            setHistoryIndex(0);
            updateStats();
        }
    }, []);

    // Save to history when content changes (debounced)
    useEffect(() => {
        if (!editorRef.current || isUndoingRedoing) return;
        const timer = setTimeout(() => {
            const currentHtml = editorRef.current.innerHTML;
            // Avoid duplicate if same as last
            if (history[historyIndex] !== currentHtml) {
                const newHistory = history.slice(0, historyIndex + 1);
                newHistory.push(currentHtml);
                setHistory(newHistory);
                setHistoryIndex(newHistory.length - 1);
            }
        }, 500);
        return () => clearTimeout(timer);
    }, [value, history, historyIndex, isUndoingRedoing]);

    // Selection/Resizer logic & Click-Outside popups
    useEffect(() => {
        const handleDocClick = (e) => {
            // Handle element selection (images/tables)
            if (editorRef.current?.contains(e.target)) {
                if (e.target.tagName === 'IMG' || e.target.tagName === 'TABLE') {
                    setSelectedElement(e.target);
                    // No return here, let it continue to handle popups
                }
            }
            if (selectedElement && !resizeOverlayRef.current?.contains(e.target)) {
                setSelectedElement(null);
            }

            // Close all popups when clicking outside the toolbar,
            // including clicks inside the editor body.
            if (!containerRef.current?.contains(e.target)) {
                closeAllPopups();
                return;
            }
            if (!toolbarRef.current?.contains(e.target)) {
                closeAllPopups();
            }
        };

        const handleWindowResize = () => {
            setSelectedElement(null);
            closeAllPopups();
        };

        document.addEventListener('mousedown', handleDocClick);
        window.addEventListener('resize', handleWindowResize);
        return () => {
            document.removeEventListener('mousedown', handleDocClick);
            window.removeEventListener('resize', handleWindowResize);
        };
    }, [closeAllPopups, selectedElement]);

    useEffect(() => {
        const handleEscapeClose = (e) => {
            if (e.key === 'Escape') {
                closeAllPopups();
            }
        };
        document.addEventListener('keydown', handleEscapeClose);
        return () => document.removeEventListener('keydown', handleEscapeClose);
    }, [closeAllPopups]);

    const updateStats = () => {
        if (!editorRef.current) return;
        const text = editorRef.current.innerText || '';
        const words = text.trim() ? text.trim().split(/\s+/).length : 0;
        const chars = text.length;
        const readingTime = Math.ceil(words / 200);
        setStats({ words, chars, readingTime });
    };

    const getSelectionElement = useCallback(() => {
        if (!editorRef.current) return null;
        const selection = window.getSelection();
        if (!selection?.rangeCount) return editorRef.current;

        let node = selection.getRangeAt(0).startContainer;
        if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;

        while (node && node !== editorRef.current) {
            if (node.nodeType === Node.ELEMENT_NODE && editorRef.current.contains(node)) {
                return node;
            }
            node = node.parentElement;
        }

        return editorRef.current;
    }, []);

    const updateActiveStyles = useCallback(() => {
        const styles = {
            bold: document.queryCommandState('bold'),
            italic: document.queryCommandState('italic'),
            underline: document.queryCommandState('underline'),
            strikethrough: document.queryCommandState('strikethrough'),
            justifyLeft: document.queryCommandState('justifyLeft'),
            justifyCenter: document.queryCommandState('justifyCenter'),
            justifyRight: document.queryCommandState('justifyRight'),
            insertUnorderedList: document.queryCommandState('insertUnorderedList'),
            insertOrderedList: document.queryCommandState('insertOrderedList'),
            subscript: document.queryCommandState('subscript'),
            superscript: document.queryCommandState('superscript'),
        };
        setActiveStyles(styles);

        const activeElement = getSelectionElement();
        if (!activeElement) return;

        const computed = window.getComputedStyle(activeElement);

        const derivedFontFamily = computed.fontFamily
            ?.split(',')[0]
            ?.replace(/["']/g, '')
            ?.trim();
        if (derivedFontFamily) {
            setActiveFont(derivedFontFamily);
        }

        const derivedFontSize = clampFontSizeValue(computed.fontSize);
        setActiveFontSize(derivedFontSize);
        setCustomFontSizeInput(String(parseInt(derivedFontSize, 10)));

        const derivedColor = rgbStringToHex(computed.color);
        if (derivedColor) {
            setActiveColor(derivedColor);
        }

        const rawLineHeight = computed.lineHeight;
        if (rawLineHeight && rawLineHeight !== 'normal') {
            let ratio = rawLineHeight;
            const fontPx = Number.parseFloat(computed.fontSize);
            const linePx = Number.parseFloat(rawLineHeight);
            if (Number.isFinite(fontPx) && fontPx > 0 && Number.isFinite(linePx)) {
                ratio = (linePx / fontPx).toFixed(2);
            }
            const nearest = lineSpacingOptions.reduce((best, option) => {
                return Math.abs(Number(option) - Number(ratio)) < Math.abs(Number(best) - Number(ratio))
                    ? option
                    : best;
            }, lineSpacingOptions[0]);
            setLineSpacing(nearest);
        }
    }, [getSelectionElement, lineSpacingOptions]);

    const detectTable = () => {
        const selection = window.getSelection();
        if (!selection.rangeCount) return;
        let node = selection.getRangeAt(0).startContainer;
        while (node && node !== editorRef.current) {
            if (node.nodeName === 'TABLE') {
                setShowTableTools(true);
                return;
            }
            node = node.parentNode;
        }
        setShowTableTools(false);
    };

    const saveSelection = useCallback(() => {
        const selection = window.getSelection();
        if (!selection.rangeCount || !editorRef.current) return;
        const range = selection.getRangeAt(0);
        if (editorRef.current.contains(range.commonAncestorContainer)) {
            savedRangeRef.current = range.cloneRange();
        }
    }, []);

    const restoreSelection = useCallback(() => {
        const selection = window.getSelection();
        if (!selection || !savedRangeRef.current) return;
        selection.removeAllRanges();
        selection.addRange(savedRangeRef.current);
    }, []);

    useEffect(() => {
        const handleSelectionChange = () => {
            const selection = window.getSelection();
            if (!selection.rangeCount || !editorRef.current) return;
            const range = selection.getRangeAt(0);
            if (editorRef.current.contains(range.commonAncestorContainer)) {
                savedRangeRef.current = range.cloneRange();
                updateActiveStyles();
                detectTable();
            }
        };

        document.addEventListener('selectionchange', handleSelectionChange);
        return () => document.removeEventListener('selectionchange', handleSelectionChange);
    }, [updateActiveStyles]);

    const normalizeBoldToStrong = useCallback(() => {
        if (!editorRef.current) return;
        const boldNodes = editorRef.current.querySelectorAll('b');
        if (!boldNodes.length) return;

        boldNodes.forEach((node) => {
            const strongNode = document.createElement('strong');
            Array.from(node.attributes).forEach((attr) => {
                strongNode.setAttribute(attr.name, attr.value);
            });
            while (node.firstChild) {
                strongNode.appendChild(node.firstChild);
            }
            node.parentNode?.replaceChild(strongNode, node);
        });
    }, []);

    // Sync editor content
    const handleInput = useCallback(() => {
        if (editorRef.current) {
            normalizeBoldToStrong();
            const currentHtml = editorRef.current.innerHTML;
            if (onChange && currentHtml !== value) {
                onChange(currentHtml);
            }
            updateActiveStyles();
            updateStats();
            detectTable();
        }
    }, [normalizeBoldToStrong, onChange, value, updateActiveStyles]);

    const execAction = (command, val = null) => {
        restoreSelection();
        document.execCommand(command, false, val);
        saveSelection();
        handleInput();
        if (editorRef.current) editorRef.current.focus();
    };

    const applyHeadingAction = (tag) => {
        restoreSelection();
        const selection = window.getSelection();
        if (!selection || !selection.rangeCount) return;
        const range = selection.getRangeAt(0);

        if (!range.collapsed && range.toString().trim() !== '') {
            const text = range.toString();
            const block = getCurrentBlock() || editorRef.current;
            const blockText = block.innerText || '';

            if (text.trim().length < blockText.trim().length) {
                // partial selection -> Wrap in heading style span
                let styles = '';
                if (tag === '<h1>') styles = 'font-size: 1.875rem; font-weight: 800; color: #111827; display: inline-block; margin: 0.5rem 0;';
                else if (tag === '<h2>') styles = 'font-size: 1.5rem; font-weight: 700; color: #1f2937; display: inline-block; margin: 0.4rem 0;';
                else if (tag === '<h3>') styles = 'font-size: 1.25rem; font-weight: 600; color: #374151; display: inline-block; margin: 0.3rem 0;';
                else if (tag === '<h4>') styles = 'font-size: 1.125rem; font-weight: 600; color: #4b5563; display: inline-block; margin: 0.2rem 0;';
                else if (tag === '<p>') styles = 'font-size: 1rem; font-weight: 400; color: inherit; display: inline;';

                const span = document.createElement('span');
                span.style.cssText = styles;
                span.appendChild(range.extractContents());
                range.insertNode(span);
            } else {
                document.execCommand('formatBlock', false, tag);
            }
        } else {
            document.execCommand('formatBlock', false, tag);
        }
        saveSelection();
        handleInput();
        if (editorRef.current) editorRef.current.focus();
    };


    const toggleBold = () => {
        restoreSelection();
        document.execCommand('styleWithCSS', false, false);
        document.execCommand('bold', false, null);
        saveSelection();
        normalizeBoldToStrong();
        handleInput();
        if (editorRef.current) editorRef.current.focus();
    };

    const getCurrentBlock = () => {
        const selection = window.getSelection();
        if (!selection.rangeCount) return null;
        const blockTags = new Set(['P', 'DIV', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE', 'TD', 'TH']);
        let node = selection.getRangeAt(0).startContainer;
        if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
        while (node && node !== editorRef.current) {
            if (blockTags.has(node.tagName)) return node;
            node = node.parentElement;
        }
        return null;
    };

    // Custom font size application
    const setFontSize = (size) => {
        const normalizedSize = clampFontSizeValue(size);
        restoreSelection();
        const selection = window.getSelection();
        if (!editorRef.current) return;

        if (!selection.rangeCount) {
            editorRef.current.style.fontSize = normalizedSize;
        } else if (selection.isCollapsed) {
            const block = getCurrentBlock();
            if (block) {
                block.style.fontSize = normalizedSize;
            } else if (editorRef.current) {
                editorRef.current.style.fontSize = normalizedSize;
            }
        } else {
            const selectedRange = selection.getRangeAt(0).cloneRange();
            let appliedOnSelection = false;

            document.execCommand('styleWithCSS', false, false);
            document.execCommand('fontSize', false, '7');
            const activeRange = window.getSelection()?.rangeCount
                ? window.getSelection().getRangeAt(0).cloneRange()
                : selectedRange;

            const fontNodes = editorRef.current.querySelectorAll(
                'font[size="7"], span[style*="font-size: xxx-large"], span[style*="font-size: -webkit-xxx-large"], span[style*="font-size: xx-large"]'
            );
            fontNodes.forEach((node) => {
                try {
                    if (!activeRange.intersectsNode(node)) return;
                } catch (error) {
                    return;
                }
                if (node.tagName === 'FONT') {
                    node.removeAttribute('size');
                }
                node.style.fontSize = normalizedSize;
                appliedOnSelection = true;
            });

            // Fallback for browser variations where inline wrappers are not created.
            if (!appliedOnSelection) {
                const blocks = editorRef.current.querySelectorAll(BLOCK_SELECTOR);
                blocks.forEach((node) => {
                    try {
                        if (!activeRange.intersectsNode(node)) return;
                    } catch (error) {
                        return;
                    }
                    node.style.fontSize = normalizedSize;
                    appliedOnSelection = true;
                });
            }

            if (!appliedOnSelection) {
                editorRef.current.style.fontSize = normalizedSize;
            }
        }

        saveSelection();
        handleInput();
        setActiveFontSize(normalizedSize);
        setCustomFontSizeInput(String(parseInt(normalizedSize, 10)));
        if (editorRef.current) editorRef.current.focus();
    };

    const applyCustomFontSize = () => {
        setFontSize(customFontSizeInput);
    };

    const updateFontSizeByStep = (delta) => {
        const current = parseInt(activeFontSize, 10) || 16;
        const next = Math.max(8, Math.min(120, current + delta));
        setFontSize(`${next}px`);
    };

    const setLineSpacingValue = (value) => {
        const normalizedValue = String(value);
        restoreSelection();
        const selection = window.getSelection();
        let applied = false;

        if (selection.rangeCount && editorRef.current) {
            const range = selection.getRangeAt(0);
            const blocks = editorRef.current.querySelectorAll(BLOCK_SELECTOR);
            blocks.forEach((node) => {
                try {
                    if (range.intersectsNode(node)) {
                        node.style.lineHeight = normalizedValue;
                        applied = true;
                    }
                } catch (error) {
                    // Ignore rare DOM intersection errors and fallback below.
                }
            });
        }

        if (!applied) {
            const block = getCurrentBlock();
            if (block) {
                block.style.lineHeight = normalizedValue;
                applied = true;
            }
        }

        if (!applied && editorRef.current) {
            editorRef.current.style.lineHeight = normalizedValue;
        }

        saveSelection();
        setLineSpacing(normalizedValue);
        setShowLineSpacingMenu(false);
        handleInput();
        if (editorRef.current) editorRef.current.focus();
    };

    // Custom font family
    const setFontFamily = (font) => {
        restoreSelection();
        document.execCommand('fontName', false, font);
        saveSelection();
        setActiveFont(font);
        handleInput();
    };

    const handlePaste = (e) => {
        e.preventDefault();
        const html = e.clipboardData.getData('text/html');
        const text = e.clipboardData.getData('text/plain');

        if (html) {
            document.execCommand('insertHTML', false, html);
        } else {
            document.execCommand('insertText', false, text);
        }
        handleInput();
    };

    const handleKeyboard = (e) => {
        if (e.ctrlKey || e.metaKey) {
            switch (e.key.toLowerCase()) {
                case 'b': e.preventDefault(); toggleBold(); break;
                case 'i': e.preventDefault(); execAction('italic'); break;
                case 'u': e.preventDefault(); execAction('underline'); break;
                case 'z': 
                    e.preventDefault(); 
                    if (e.shiftKey) redo(); else undo(); 
                    break;
                case 'y': e.preventDefault(); redo(); break;
                case 'k': e.preventDefault(); showLinkPrompt(); break;
                case 's': 
                    if (e.shiftKey) { e.preventDefault(); saveToHistory(); }
                    break;
                default: break;
            }
        }
    };

    const handleEditorKeyUp = () => {
        saveSelection();
        updateActiveStyles();
        detectTable();
    };

    const showLinkPrompt = () => {
        const url = prompt('Enter URL:');
        if (url) execAction('createLink', url);
    };

    // Version history functions
    const saveToHistory = () => {
        const currentHtml = editorRef.current.innerHTML;
        setHistory(prev => [...prev.slice(0, historyIndex + 1), currentHtml]);
        setHistoryIndex(prev => prev + 1);
    };

    const undo = () => {
        if (historyIndex > 0) {
            setIsUndoingRedoing(true);
            const newIndex = historyIndex - 1;
            setHistoryIndex(newIndex);
            editorRef.current.innerHTML = history[newIndex];
            handleInput();
            setIsUndoingRedoing(false);
        }
    };

    const redo = () => {
        if (historyIndex < history.length - 1) {
            setIsUndoingRedoing(true);
            const newIndex = historyIndex + 1;
            setHistoryIndex(newIndex);
            editorRef.current.innerHTML = history[newIndex];
            handleInput();
            setIsUndoingRedoing(false);
        }
    };

    const jumpToHistory = (index) => {
        if (index >= 0 && index < history.length) {
            setIsUndoingRedoing(true);
            setHistoryIndex(index);
            editorRef.current.innerHTML = history[index];
            handleInput();
            setIsUndoingRedoing(false);
            setShowHistorySlider(false);
        }
    };

    // Image upload
    const handleImageUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
            const img = `<img src="${event.target.result}" alt="uploaded image" style="max-width:100%;">`;
            execAction('insertHTML', img);
        };
        reader.readAsDataURL(file);
        fileInputRef.current.value = '';
    };

    const handleAttachmentUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        
        try {
            const formData = new FormData();
            formData.append('file', file);
            
            // Upload to the new endpoint
            const response = await apiClient.post('/admin/email-scheduler/upload-attachment', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            
            if (response.data.success) {
                const uploadedFile = response.data.file;
                const safeFileName = uploadedFile.originalName.replace(/</g, '&lt;').replace(/>/g, '&gt;');
                const attachmentChip = `<span contenteditable="false" style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;margin:2px 0;border:1px solid #d1d5db;border-radius:9999px;background:#f8fafc;font-size:13px;color:#1e293b;font-weight:500;">📎 ${safeFileName}</span>&nbsp;`;
                
                execAction('insertHTML', attachmentChip);
                
                // Notify parent about the attachment
                if (onFileAttach) {
                    onFileAttach(uploadedFile);
                }
            }
        } catch (error) {
            console.error('Attachment upload failed:', error);
            alert('Failed to upload attachment. Please try again.');
        } finally {
            attachmentInputRef.current.value = '';
        }
    };

    // Drag and drop image
    const handleDrop = (e) => {
        e.preventDefault();
        const file = e.dataTransfer.files[0];
        if (file && file.type.startsWith('image/')) {
            const reader = new FileReader();
            reader.onload = (event) => {
                const img = `<img src="${event.target.result}" alt="dropped image" style="max-width:100%;">`;
                execAction('insertHTML', img);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleDragOver = (e) => {
        e.preventDefault();
    };

    // Insert special character
    const insertSpecialChar = (char) => {
        execAction('insertHTML', char);
        setShowSpecialChars(false);
    };

    // Insert emoji
    const insertEmoji = (emoji) => {
        execAction('insertHTML', emoji);
        setShowEmojiPicker(false);
    };

    // Insert horizontal rule
    const insertHR = () => {
        execAction('insertHorizontalRule');
    };

    // Insert blockquote
    const insertBlockquote = () => {
        execAction('formatBlock', '<blockquote>');
    };

    // Insert code block (pre)
    const insertCodeBlock = () => {
        execAction('formatBlock', '<pre>');
    };

    // Insert media embed (YouTube, Twitter)
    const insertEmbed = () => {
        let embedHtml = '';
        if (embedType === 'youtube') {
            const videoId = extractYoutubeId(embedUrl);
            if (videoId) {
                embedHtml = `<iframe width="560" height="315" src="https://www.youtube.com/embed/${videoId}" frameborder="0" allowfullscreen></iframe>`;
            }
        } else if (embedType === 'twitter') {
            // Simplified: just a link with twitter embed script? We'll just insert a blockquote
            embedHtml = `<blockquote class="twitter-tweet"><a href="${embedUrl}"></a></blockquote> <script async src="https://platform.twitter.com/widgets.js" charset="utf-8"></script>`;
        }
        if (embedHtml) {
            execAction('insertHTML', embedHtml);
        }
        setShowEmbedModal(false);
        setEmbedUrl('');
    };

    const extractYoutubeId = (url) => {
        const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
        const match = url.match(regExp);
        return (match && match[2].length === 11) ? match[2] : null;
    };

    // Export to PDF (using print)
    const exportToPDF = () => {
        const content = editorRef.current.innerHTML;
        const printWindow = window.open('', '_blank');
        printWindow.document.write(`
            <html>
                <head>
                    <title>Export</title>
                    <style>
                        body { font-family: Arial, sans-serif; padding: 2rem; }
                        ${document.querySelector('style').innerHTML}
                    </style>
                </head>
                <body>${content}</body>
            </html>
        `);
        printWindow.document.close();
        printWindow.focus();
        printWindow.print();
    };

    // Accessibility checker
    const checkAccessibility = () => {
        const warnings = [];
        const images = editorRef.current.querySelectorAll('img');
        images.forEach((img, idx) => {
            if (!img.getAttribute('alt')) {
                warnings.push(`Image ${idx+1} missing alt text.`);
            }
        });
        const headings = editorRef.current.querySelectorAll('h1, h2, h3');
        if (headings.length === 0) {
            warnings.push('No headings found. Consider adding headings for structure.');
        }
        setAccessibilityWarnings(warnings);
        setShowAccessibilityPanel(true);
    };

    // --- Resizing Logic ---
    const startResize = (e, direction) => {
        e.preventDefault();
        e.stopPropagation();
        setResizing(true);
        const startX = e.clientX;
        const startY = e.clientY;
        const startWidth = selectedElement.offsetWidth;
        const startHeight = selectedElement.offsetHeight;

        const onMouseMove = (moveEvent) => {
            const deltaX = moveEvent.clientX - startX;
            const deltaY = moveEvent.clientY - startY;

            if (direction.includes('e')) selectedElement.style.width = `${startWidth + deltaX}px`;
            if (direction.includes('s')) selectedElement.style.height = `${startHeight + deltaY}px`;
            if (direction.includes('w')) {
                selectedElement.style.width = `${startWidth - deltaX}px`;
            }
            
            if (selectedElement.tagName === 'IMG' && !direction.includes('s')) {
                 selectedElement.style.height = 'auto';
            }
        };

        const onMouseUp = () => {
            setResizing(false);
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
            handleInput();
        };

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    };

    // --- Table Management Powers ---
    const getActiveTable = () => {
        const selection = window.getSelection();
        if (!selection.rangeCount) return null;
        let node = selection.getRangeAt(0).startContainer;
        while (node && node !== editorRef.current) {
            if (node.nodeName === 'TABLE') return node;
            node = node.parentNode;
        }
        return null;
    };

    const getActiveCell = () => {
        const selection = window.getSelection();
        if (!selection.rangeCount) return null;
        let node = selection.getRangeAt(0).startContainer;
        while (node && node !== editorRef.current) {
            if (node.nodeName === 'TD' || node.nodeName === 'TH') return node;
            node = node.parentNode;
        }
        return null;
    };

    const addRow = (where = 'after') => {
        const cell = getActiveCell();
        if (!cell) return;
        const row = cell.parentNode;
        const newRow = row.cloneNode(true);
        Array.from(newRow.cells).forEach(c => c.innerHTML = '&nbsp;');
        if (where === 'after') row.after(newRow);
        else row.before(newRow);
        handleInput();
    };

    const addCol = (where = 'after') => {
        const cell = getActiveCell();
        if (!cell) return;
        const table = getActiveTable();
        const colIdx = cell.cellIndex;
        Array.from(table.rows).forEach(row => {
            const newCell = row.cells[colIdx].cloneNode(true);
            newCell.innerHTML = '&nbsp;';
            if (where === 'after') row.cells[colIdx].after(newCell);
            else row.cells[colIdx].before(newCell);
        });
        handleInput();
    };

    const deleteRow = () => {
        const cell = getActiveCell();
        if (!cell) return;
        const row = cell.parentNode;
        const table = getActiveTable();
        if (table.rows.length > 1) row.remove();
        else table.remove();
        handleInput();
    };

    const deleteCol = () => {
        const cell = getActiveCell();
        if (!cell) return;
        const table = getActiveTable();
        const colIdx = cell.cellIndex;
        if (table.rows[0].cells.length > 1) {
            Array.from(table.rows).forEach(row => row.cells[colIdx].remove());
        } else {
            table.remove();
        }
        handleInput();
    };

    const mergeCells = () => {
        const selection = window.getSelection();
        if (!selection.rangeCount) return;
        const range = selection.getRangeAt(0);
        const startCell = range.startContainer.nodeType === 3 ? range.startContainer.parentNode : range.startContainer;
        const endCell = range.endContainer.nodeType === 3 ? range.endContainer.parentNode : range.endContainer;
        if (startCell.nodeName !== 'TD' || endCell.nodeName !== 'TD') return;
        const startRow = startCell.parentNode;
        const endRow = endCell.parentNode;
        const startIdx = startCell.cellIndex;
        const endIdx = endCell.cellIndex;
        const startRowIdx = startRow.rowIndex;
        const endRowIdx = endRow.rowIndex;

        if (startRowIdx === endRowIdx && startIdx === endIdx) return;

        let mergedContent = '';
        const cellsToRemove = [];
        for (let r = startRowIdx; r <= endRowIdx; r++) {
            const row = startRow.parentNode.rows[r];
            for (let c = startIdx; c <= endIdx; c++) {
                if (r === startRowIdx && c === startIdx) continue;
                cellsToRemove.push(row.cells[c]);
                mergedContent += row.cells[c].innerHTML + ' ';
            }
        }
        startCell.innerHTML += ' ' + mergedContent;
        startCell.colSpan = (endIdx - startIdx + 1);
        startCell.rowSpan = (endRowIdx - startRowIdx + 1);
        cellsToRemove.forEach(cell => cell.remove());
        handleInput();
    };

    const clearEditorContent = () => {
        if (!editorRef.current) return;
        editorRef.current.innerHTML = '';
        handleInput();
        editorRef.current.focus();
    };

    const helpMeWrite = () => {
        const topic = prompt('What do you want to write about?');
        if (!topic) return;
        const draft = `<p><strong>Subject:</strong> ${topic}</p><p>Hello,</p><p>I hope you are doing well.</p><p>I am writing regarding ${topic.toLowerCase()}.</p><p>Best regards,</p>`;
        execAction('insertHTML', draft);
    };

    const insertDriveLink = () => {
        const driveUrl = prompt('Paste Google Drive file link:');
        if (!driveUrl) return;
        const label = prompt('Link text (optional):', 'Google Drive file');
        const linkLabel = (label || 'Google Drive file').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        execAction('insertHTML', `<a href="${driveUrl}" target="_blank" rel="noopener noreferrer">${linkLabel}</a>`);
    };

    const toggleConfidential = () => {
        setConfidentialMode(prev => !prev);
    };

    const insertSignature = () => {
        const customSignature = prompt('Enter signature text:', signatureText);
        if (!customSignature) return;
        setSignatureText(customSignature);
        const signatureHtml = customSignature
            .split('\n')
            .map((line) => line.replace(/</g, '&lt;').replace(/>/g, '&gt;'))
            .join('<br>');
        execAction('insertHTML', `<p><br></p><p>${signatureHtml}</p>`);
    };

    return (
        <div 
            ref={containerRef}
            className={`flex flex-col border border-gray-200 bg-white transition-all duration-300 relative overflow-visible ${darkMode ? 'dark bg-gray-900 text-gray-100' : '!bg-white !text-gray-800'} ${isFullscreen ? 'fixed inset-0 z-[100] rounded-none' : 'rounded-[1.5rem] shadow-sm'} ${isFocused ? 'ring-8 ring-primary-50/50 border-primary-400' : ''} ${className}`}
            style={{ 
                height: isFullscreen ? '100vh' : 'auto',
                '--primary-color': primaryColor,
                '--primary-50': `${primaryColor}10`,
                '--primary-100': `${primaryColor}20`,
                '--primary-200': `${primaryColor}30`,
                '--primary-300': `${primaryColor}40`,
                '--primary-400': `${primaryColor}60`,
                '--primary-500': primaryColor,
                '--primary-600': `${primaryColor}dd`,
                '--primary-700': `${primaryColor}cc`,
            }}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
        >
            {/* Hidden file input for image upload */}
            <input type="file" ref={fileInputRef} onChange={handleImageUpload} accept="image/*" className="hidden" />
            <input type="file" ref={attachmentInputRef} onChange={handleAttachmentUpload} className="hidden" />

            {/* Compose Toolbar (Bottom Dock) */}
            <div ref={toolbarRef} className={`order-2 sticky bottom-0 flex flex-col border-t border-gray-100 bg-white/95 backdrop-blur-md z-[30] p-1.5 md:p-2 gap-1.5 md:gap-2 overflow-visible ${darkMode ? 'bg-gray-800/95 border-gray-700' : '!bg-white/95 !border-gray-100'}`}>
                {showFormattingBar && (
                <div className={`relative overflow-visible flex flex-wrap items-center gap-1 md:gap-1.5 rounded-2xl md:rounded-[28px] border px-1.5 sm:px-2 md:px-2.5 py-1.5 shadow-sm ${darkMode ? 'border-gray-700 bg-gray-700/80' : 'border-[#d9dfea] bg-[#e9edf5]'}`}>
                    <ToolbarButton darkMode={darkMode} onClick={undo} title="Undo"><Undo size={17} /></ToolbarButton>
                    <ToolbarButton darkMode={darkMode} onClick={redo} title="Redo"><Redo size={17} /></ToolbarButton>
                    <div className={`hidden sm:block w-px h-6 mx-1 ${darkMode ? 'bg-gray-600' : 'bg-gray-300'}`}></div>

                    <div className="relative">
                        <ToolbarButton
                            darkMode={darkMode}
                            onClick={() => {
                                const next = !showFontPicker;
                                closeAllPopups();
                                setShowFontPicker(next);
                            }}
                            title="Font Family"
                        >
                            <span className="text-xs sm:text-sm font-medium min-w-[56px] max-w-[88px] sm:min-w-[72px] sm:max-w-[120px] text-left truncate">
                                {activeFont === 'Arial' ? 'Sans Serif' : activeFont}
                            </span>
                            <ChevronDown size={13} className="ml-1 opacity-70" />
                        </ToolbarButton>
                        {showFontPicker && (
                            <div className="absolute bottom-full left-0 max-md:left-1/2 max-md:-translate-x-1/2 mb-2 p-2 bg-white border border-gray-200 shadow-xl rounded-2xl z-[35] min-w-[170px] max-w-[calc(100vw-1rem)]">
                                {fonts.map(f => (
                                    <button
                                        key={f}
                                        onMouseDown={(e) => { e.preventDefault(); setFontFamily(f); setShowFontPicker(false); }}
                                        className={`block w-full text-left px-3 py-2 text-sm rounded-xl ${activeFont === f ? 'bg-primary-100 text-primary-700' : 'hover:bg-gray-50'}`}
                                    >
                                        {f}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <div className="relative">
                        <ToolbarButton
                            darkMode={darkMode}
                            onClick={() => {
                                const next = !showFontSizePicker;
                                closeAllPopups();
                                setShowFontSizePicker(next);
                            }}
                            title="Font Size"
                        >
                            <Type size={16} />
                            <span className="ml-1 text-xs font-medium min-w-[20px] text-center leading-none">
                                {parseInt(activeFontSize, 10) || 16}
                            </span>
                            <ChevronDown size={13} className="ml-1 opacity-70" />
                        </ToolbarButton>
                        {showFontSizePicker && (
                            <div className="absolute bottom-full left-0 max-md:left-1/2 max-md:-translate-x-1/2 mb-2 p-2 bg-white border border-gray-200 shadow-xl rounded-2xl z-[35] min-w-[220px] max-w-[calc(100vw-1rem)]">
                                <div className="max-h-[180px] overflow-y-auto pr-1">
                                    {fontSizes.map(s => (
                                        <button
                                            key={s}
                                            onMouseDown={(e) => { e.preventDefault(); setFontSize(s); setShowFontSizePicker(false); }}
                                            className={`block w-full text-left px-3 py-2 text-sm rounded-xl ${activeFontSize === s ? 'bg-primary-100 text-primary-700' : 'hover:bg-gray-50'}`}
                                        >
                                            {s}
                                        </button>
                                    ))}
                                </div>
                                <div className="mt-2 border-t border-gray-200 pt-2 space-y-2">
                                    <div className="flex items-center gap-1">
                                        <button
                                            type="button"
                                            onMouseDown={(e) => { e.preventDefault(); updateFontSizeByStep(-1); }}
                                            className="px-2 py-1 text-xs rounded-lg border border-gray-300 hover:bg-gray-50"
                                        >
                                            A-
                                        </button>
                                        <button
                                            type="button"
                                            onMouseDown={(e) => { e.preventDefault(); updateFontSizeByStep(1); }}
                                            className="px-2 py-1 text-xs rounded-lg border border-gray-300 hover:bg-gray-50"
                                        >
                                            A+
                                        </button>
                                        <span className="text-xs text-gray-500 ml-1">Current: {activeFontSize}</span>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <input
                                            type="number"
                                            min="8"
                                            max="120"
                                            value={customFontSizeInput}
                                            onChange={(e) => setCustomFontSizeInput(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    applyCustomFontSize();
                                                }
                                            }}
                                            className="w-20 px-2 py-1 text-xs border border-gray-300 rounded-lg outline-none focus:ring-1 focus:ring-blue-400"
                                            placeholder="px"
                                        />
                                        <span className="text-xs text-gray-500">px</span>
                                        <button
                                            type="button"
                                            onMouseDown={(e) => { e.preventDefault(); applyCustomFontSize(); }}
                                            className="px-2 py-1 text-xs rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                                        >
                                            Apply
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="relative">
                        <ToolbarButton
                            darkMode={darkMode}
                            onClick={() => {
                                const next = !showHeadingPicker;
                                closeAllPopups();
                                setShowHeadingPicker(next);
                            }}
                            title="Headings"
                        >
                            <Heading1 size={16} />
                            <span className="ml-1 text-xs font-medium min-w-[20px] text-center leading-none">
                                Headings
                            </span>
                            <ChevronDown size={13} className="ml-1 opacity-70" />
                        </ToolbarButton>
                        {showHeadingPicker && (
                            <div className="absolute bottom-full left-0 max-md:left-1/2 max-md:-translate-x-1/2 mb-2 p-2 bg-white border border-gray-200 shadow-xl rounded-2xl z-[35] min-w-[180px] max-w-[calc(100vw-1rem)]">
                                <div className="space-y-1">
                                    <button
                                        onMouseDown={(e) => { e.preventDefault(); applyHeadingAction('<h1>'); setShowHeadingPicker(false); }}
                                        className="block w-full text-left px-3 py-2 text-sm rounded-xl font-bold hover:bg-gray-50 text-gray-900"
                                    >
                                        <h1 className="text-xl">Heading 1</h1>
                                    </button>
                                    <button
                                        onMouseDown={(e) => { e.preventDefault(); applyHeadingAction('<h2>'); setShowHeadingPicker(false); }}
                                        className="block w-full text-left px-3 py-2 text-sm rounded-xl font-bold hover:bg-gray-50 text-gray-800"
                                    >
                                        <h2 className="text-lg">Heading 2</h2>
                                    </button>
                                    <button
                                        onMouseDown={(e) => { e.preventDefault(); applyHeadingAction('<h3>'); setShowHeadingPicker(false); }}
                                        className="block w-full text-left px-3 py-2 text-sm rounded-xl font-bold hover:bg-gray-50 text-gray-700"
                                    >
                                        <h3 className="text-base">Heading 3</h3>
                                    </button>
                                    <button
                                        onMouseDown={(e) => { e.preventDefault(); applyHeadingAction('<h4>'); setShowHeadingPicker(false); }}
                                        className="block w-full text-left px-3 py-2 text-sm rounded-xl font-bold hover:bg-gray-50 text-gray-600"
                                    >
                                        <h4 className="text-sm">Heading 4</h4>
                                    </button>
                                    <button
                                        onMouseDown={(e) => { e.preventDefault(); applyHeadingAction('<p>'); setShowHeadingPicker(false); }}
                                        className="block w-full text-left px-3 py-2 text-sm rounded-xl hover:bg-gray-50 text-gray-500"
                                    >
                                        Normal Text
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className={`hidden sm:block w-px h-6 mx-1 ${darkMode ? 'bg-gray-600' : 'bg-gray-300'}`}></div>


                    <ToolbarButton darkMode={darkMode} active={activeStyles.bold} onClick={toggleBold} title="Bold"><Bold size={17} /></ToolbarButton>
                    <ToolbarButton darkMode={darkMode} active={activeStyles.italic} onClick={() => execAction('italic')} title="Italic"><Italic size={17} /></ToolbarButton>
                    <ToolbarButton darkMode={darkMode} active={activeStyles.underline} onClick={() => execAction('underline')} title="Underline"><Underline size={17} /></ToolbarButton>

                    <div className="relative">
                        <ToolbarButton
                            darkMode={darkMode}
                            onClick={() => {
                                const next = !showColorPicker;
                                closeAllPopups();
                                setShowColorPicker(next);
                            }}
                            title="Text Color"
                        >
                            <Palette size={17} style={{ color: activeColor }} />
                            <ChevronDown size={13} className="ml-1 opacity-70" />
                        </ToolbarButton>
                        {showColorPicker && (
                            <ColorSwatches
                                activeColor={activeColor}
                                onSelect={(c) => { execAction('foreColor', c); setActiveColor(c); setShowColorPicker(false); }}
                                colors={colors}
                            />
                        )}
                    </div>

                    <div className={`w-px h-6 mx-1 ${darkMode ? 'bg-gray-600' : 'bg-gray-300'}`}></div>

                    <div className="relative">
                        <ToolbarButton
                            darkMode={darkMode}
                            onClick={() => {
                                const next = !showAlignMenu;
                                closeAllPopups();
                                setShowAlignMenu(next);
                            }}
                            title="Alignment"
                        >
                            <AlignLeft size={17} />
                            <ChevronDown size={13} className="ml-1 opacity-70" />
                        </ToolbarButton>
                        {showAlignMenu && (
                            <div className="absolute bottom-full left-0 max-md:left-1/2 max-md:-translate-x-1/2 mb-2 p-1.5 bg-white border border-gray-200 shadow-xl rounded-xl z-[35] max-w-[calc(100vw-1rem)]">
                                <div className="flex items-center gap-1">
                                    <ToolbarButton darkMode={darkMode} onClick={() => { execAction('justifyLeft'); setShowAlignMenu(false); }} title="Align Left"><AlignLeft size={15} /></ToolbarButton>
                                    <ToolbarButton darkMode={darkMode} onClick={() => { execAction('justifyCenter'); setShowAlignMenu(false); }} title="Align Center"><AlignCenter size={15} /></ToolbarButton>
                                    <ToolbarButton darkMode={darkMode} onClick={() => { execAction('justifyRight'); setShowAlignMenu(false); }} title="Align Right"><AlignRight size={15} /></ToolbarButton>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="relative">
                        <ToolbarButton
                            darkMode={darkMode}
                            onClick={() => {
                                const next = !showLineSpacingMenu;
                                closeAllPopups();
                                setShowLineSpacingMenu(next);
                            }}
                            title="Line Spacing"
                        >
                            <span className="text-[11px] sm:text-xs font-medium min-w-[30px] sm:min-w-[38px]">{lineSpacing}x</span>
                            <ChevronDown size={13} className="ml-1 opacity-70" />
                        </ToolbarButton>
                        {showLineSpacingMenu && (
                            <div className="absolute bottom-full left-0 max-md:left-1/2 max-md:-translate-x-1/2 mb-2 p-2 bg-white border border-gray-200 shadow-xl rounded-2xl z-[35] min-w-[130px] max-w-[calc(100vw-1rem)]">
                                {lineSpacingOptions.map((value) => (
                                    <button
                                        key={value}
                                        onMouseDown={(e) => {
                                            e.preventDefault();
                                            setLineSpacingValue(value);
                                        }}
                                        className={`block w-full text-left px-3 py-2 text-sm rounded-xl ${lineSpacing === value ? 'bg-primary-100 text-primary-700' : 'hover:bg-gray-50'}`}
                                    >
                                        {value}x
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <ToolbarButton darkMode={darkMode} active={activeStyles.insertOrderedList} onClick={() => execAction('insertOrderedList')} title="Numbered list"><ListOrdered size={17} /></ToolbarButton>
                    <ToolbarButton darkMode={darkMode} active={activeStyles.insertUnorderedList} onClick={() => execAction('insertUnorderedList')} title="Bulleted list"><List size={17} /></ToolbarButton>
                    <ToolbarButton darkMode={darkMode} onClick={() => execAction('outdent')} title="Decrease indent"><IndentDecrease size={17} /></ToolbarButton>

                    <div className="relative">
                        <ToolbarButton
                            darkMode={darkMode}
                            onClick={() => {
                                const next = !showMoreMenu;
                                closeAllPopups();
                                setShowMoreMenu(next);
                            }}
                            title="More"
                        >
                            <ChevronDown size={16} />
                        </ToolbarButton>
                        {showMoreMenu && (
                            <div className="absolute bottom-full right-0 max-md:left-1/2 max-md:right-auto max-md:-translate-x-1/2 mb-2 w-[min(13rem,calc(100vw-1rem))] bg-white border border-gray-200 shadow-xl rounded-2xl z-[36] p-2">
                                <button onMouseDown={(e) => { e.preventDefault(); insertBlockquote(); setShowMoreMenu(false); }} className="block w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-gray-100">Blockquote</button>
                                <button onMouseDown={(e) => { e.preventDefault(); insertCodeBlock(); setShowMoreMenu(false); }} className="block w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-gray-100">Code Block</button>
                                <button onMouseDown={(e) => { e.preventDefault(); insertHR(); setShowMoreMenu(false); }} className="block w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-gray-100">Horizontal Line</button>
                                <button onMouseDown={(e) => { e.preventDefault(); applyHeadingAction('<h2>'); setShowMoreMenu(false); }} className="block w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-gray-100">Heading 2</button>
                                <button onMouseDown={(e) => { e.preventDefault(); applyHeadingAction('<h1>'); setShowMoreMenu(false); }} className="block w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-gray-100">Heading 1</button>
                                <button onMouseDown={(e) => { e.preventDefault(); applyHeadingAction('<h3>'); setShowMoreMenu(false); }} className="block w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-gray-100">Heading 3</button>
                            </div>

                        )}
                    </div>
                </div>
                )}

                <div className="flex flex-wrap items-center gap-1 sm:gap-1.5 px-1">
                    <button
                        type="button"
                        onMouseDown={(e) => {
                            e.preventDefault();
                            setShowFormattingBar((prev) => !prev);
                        }}
                        className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full text-sm sm:text-base font-semibold transition-colors ${showFormattingBar ? 'bg-[#d7e3f8] text-gray-700 hover:bg-[#c7d7f6]' : 'bg-[#eef2f9] text-gray-600 hover:bg-[#e3eaf7]'}`}
                        title="Formatting options"
                    >
                        Aa
                    </button>
                    <ToolbarButton darkMode={darkMode} onClick={helpMeWrite} title="Help me write"><Sparkles size={17} /></ToolbarButton>
                    <ToolbarButton darkMode={darkMode} onClick={() => attachmentInputRef.current.click()} title="Attach files"><Paperclip size={17} /></ToolbarButton>
                    <ToolbarButton darkMode={darkMode} onClick={showLinkPrompt} title="Insert Link"><Link size={17} /></ToolbarButton>

                    <div className="relative">
                        <ToolbarButton
                            darkMode={darkMode}
                            onClick={() => {
                                const next = !showEmojiPicker;
                                closeAllPopups();
                                setShowEmojiPicker(next);
                            }}
                            title="Emoji"
                        >
                            <Smile size={17} />
                        </ToolbarButton>
                        {showEmojiPicker && (
                            <div className="absolute bottom-full left-0 max-md:left-1/2 max-md:-translate-x-1/2 mb-2 p-3 bg-white border border-gray-200 shadow-xl rounded-2xl z-[35] grid grid-cols-8 gap-1 w-[min(320px,calc(100vw-1rem))] max-h-[260px] overflow-y-auto">
                                {emojis.map(emoji => (
                                    <button
                                        key={emoji}
                                        onMouseDown={(e) => { e.preventDefault(); insertEmoji(emoji); }}
                                        className="w-8 h-8 flex items-center justify-center text-lg hover:bg-primary-50 rounded-lg"
                                    >
                                        {emoji}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    <ToolbarButton darkMode={darkMode} onClick={insertDriveLink} title="Insert files using Drive"><Triangle size={17} /></ToolbarButton>
                    <ToolbarButton darkMode={darkMode} onClick={() => fileInputRef.current.click()} title="Insert photo"><ImageIcon size={17} /></ToolbarButton>
                    <ToolbarButton darkMode={darkMode} onClick={toggleConfidential} title="Confidential mode"><Lock size={17} /></ToolbarButton>
                    <ToolbarButton darkMode={darkMode} onClick={insertSignature} title="Insert signature"><PenLine size={17} /></ToolbarButton>

                    <div className="relative">
                        <ToolbarButton
                            darkMode={darkMode}
                            onClick={() => {
                                const next = !showComposeMoreMenu;
                                closeAllPopups();
                                setShowComposeMoreMenu(next);
                            }}
                            title="More options"
                        >
                            <MoreVertical size={17} />
                        </ToolbarButton>
                        {showComposeMoreMenu && (
                            <div className="absolute bottom-full right-0 max-md:left-1/2 max-md:right-auto max-md:-translate-x-1/2 mb-2 w-[min(13rem,calc(100vw-1rem))] bg-white border border-gray-200 shadow-xl rounded-2xl z-[36] p-2">
                                <button onMouseDown={(e) => { e.preventDefault(); execAction('removeFormat'); setShowComposeMoreMenu(false); }} className="block w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-gray-100">Remove formatting</button>
                                <button onMouseDown={(e) => { e.preventDefault(); insertSpecialChar('©'); setShowComposeMoreMenu(false); }} className="block w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-gray-100">Insert symbol</button>
                                <button onMouseDown={(e) => { e.preventDefault(); saveToHistory(); setShowComposeMoreMenu(false); }} className="block w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-gray-100">Save draft snapshot</button>
                                <button onMouseDown={(e) => { e.preventDefault(); setShowComposeMoreMenu(false); setShowHelp(true); }} className="block w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-gray-100">Keyboard shortcuts</button>
                                <button onMouseDown={(e) => { e.preventDefault(); setShowComposeMoreMenu(false); checkAccessibility(); }} className="block w-full text-left px-3 py-2 text-sm rounded-lg hover:bg-gray-100">Check content</button>
                                <button onMouseDown={(e) => { e.preventDefault(); setShowComposeMoreMenu(false); clearEditorContent(); }} className="block w-full text-left px-3 py-2 text-sm rounded-lg text-red-600 hover:bg-red-50">Clear editor</button>
                            </div>
                        )}
                    </div>

                    <ToolbarButton darkMode={darkMode} onClick={clearEditorContent} title="Clear all"><Trash2 size={17} /></ToolbarButton>
                </div>
            </div>

            {/* History Slider */}
            {showHistorySlider && (
                <div className="fixed md:absolute top-16 md:top-[110px] left-1/2 -translate-x-1/2 z-[40] bg-white border border-gray-200 rounded-2xl shadow-2xl p-4 w-[min(24rem,calc(100vw-1rem))]">
                    <div className="flex justify-between items-center mb-3">
                        <span className="text-sm font-bold">Version History</span>
                        <button onClick={() => setShowHistorySlider(false)}><X size={16} /></button>
                    </div>
                    <input 
                        type="range" 
                        min={0} 
                        max={history.length - 1} 
                        value={historyIndex} 
                        onChange={(e) => jumpToHistory(parseInt(e.target.value))}
                        className="w-full"
                    />
                    <div className="flex justify-between text-xs mt-1">
                        <span>Earliest</span>
                        <span>Latest</span>
                    </div>
                    <div className="mt-2 text-center text-xs text-gray-500">
                        Version {historyIndex + 1} of {history.length}
                    </div>
                </div>
            )}

            {/* Accessibility Panel */}
            {showAccessibilityPanel && (
                <div className="fixed md:absolute top-16 md:top-[110px] left-1/2 md:left-auto right-auto md:right-4 -translate-x-1/2 md:translate-x-0 z-[40] bg-white border border-gray-200 rounded-2xl shadow-2xl p-4 w-[min(20rem,calc(100vw-1rem))]">
                    <div className="flex justify-between items-center mb-3">
                        <span className="text-sm font-bold flex items-center gap-1"><AlertTriangle size={14} /> Accessibility Check</span>
                        <button onClick={() => setShowAccessibilityPanel(false)}><X size={16} /></button>
                    </div>
                    {accessibilityWarnings.length > 0 ? (
                        <ul className="text-xs space-y-2">
                            {accessibilityWarnings.map((warn, i) => (
                                <li key={i} className="text-orange-600">⚠ {warn}</li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-xs text-green-600">✓ No accessibility issues found.</p>
                    )}
                </div>
            )}

            {/* Embed Modal */}
            {showEmbedModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[40]" onClick={() => setShowEmbedModal(false)}>
                    <div className="bg-white rounded-2xl p-4 sm:p-6 w-[min(28rem,calc(100vw-1rem))] shadow-2xl" onClick={(e) => e.stopPropagation()}>
                        <h3 className="text-lg font-bold mb-4">Insert Media</h3>
                        <div className="flex gap-2 mb-4">
                            <button 
                                className={`px-3 py-1 rounded-xl ${embedType === 'youtube' ? 'bg-primary-500 text-white' : 'bg-gray-100'}`}
                                onClick={() => setEmbedType('youtube')}
                            >YouTube</button>
                            <button 
                                className={`px-3 py-1 rounded-xl ${embedType === 'twitter' ? 'bg-primary-500 text-white' : 'bg-gray-100'}`}
                                onClick={() => setEmbedType('twitter')}
                            >Twitter</button>
                        </div>
                        <input 
                            type="text" 
                            placeholder="Enter URL" 
                            className="w-full border border-gray-200 rounded-xl p-3 mb-4"
                            value={embedUrl}
                            onChange={(e) => setEmbedUrl(e.target.value)}
                        />
                        <div className="flex flex-wrap justify-end gap-2">
                            <button onClick={() => setShowEmbedModal(false)} className="px-4 py-2 text-sm">Cancel</button>
                            <button onClick={insertEmbed} className="px-4 py-2 bg-primary-500 text-white rounded-xl text-sm">Insert</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Main Editing Area */}
            <div className={`order-1 flex-1 flex flex-col overflow-hidden relative ${darkMode ? 'bg-gray-900' : 'bg-white'} ${isFullscreen ? (darkMode ? 'p-4 md:p-20 bg-gray-800' : 'p-4 md:p-20 bg-gray-100/50') : ''}`}>
                <div className={`relative flex-1 flex flex-col ${isFullscreen ? (darkMode ? 'max-w-5xl mx-auto w-full bg-gray-900 shadow-2xl rounded-xl md:rounded-[2rem] border border-gray-700' : 'max-w-5xl mx-auto w-full bg-white shadow-2xl rounded-xl md:rounded-[2rem] border border-gray-100') : ''}`}>
                    {confidentialMode && (
                        <div className="mx-4 mt-4 md:mx-6 md:mt-6 px-3 py-2 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs md:text-sm font-medium">
                            Confidential mode is ON. Recipients may have restricted forwarding/copying based on final email settings.
                        </div>
                    )}
                    <div
                        ref={editorRef}
                        contentEditable={!htmlMode}
                        onInput={handleInput}
                        onPaste={handlePaste}
                        onKeyDown={handleKeyboard}
                        onMouseDown={() => closeAllPopups()}
                        onFocus={() => setIsFocused(true)}
                        onBlur={() => { 
                            setIsFocused(false); 
                            handleInput();
                        }}
                        onMouseUp={() => {
                            saveSelection();
                            handleInput();
                            detectTable();
                        }}
                        onKeyUp={handleEditorKeyUp}
                        className={`editor-content flex-1 p-3 sm:p-4 md:p-14 outline-none text-[14px] sm:text-[15px] md:text-[16px] leading-[1.8] overflow-y-auto custom-content-styles ${darkMode ? 'text-gray-200 bg-gray-900' : 'text-gray-800 bg-white'} ${htmlMode ? 'font-mono text-[13px] bg-[#1a1a1a] text-[#d4d4d4] p-4 md:p-8' : ''}`}
                        style={{ whiteSpace: htmlMode ? 'pre-wrap' : 'normal', minHeight: isFullscreen ? 'calc(100vh - 240px)' : 'clamp(220px, 48vh, 460px)', lineHeight: lineSpacing }}
                    ></div>

                    {(!value || value === '<p><br></p>' || value === '') && !isFocused && !htmlMode && (
                        <div className={`absolute top-4 left-4 sm:top-6 sm:left-6 md:top-14 md:left-14 pointer-events-none italic select-none text-sm sm:text-base md:text-lg ${darkMode ? 'text-gray-600' : 'text-gray-300'}`}>
                            {placeholder}
                        </div>
                    )}

                    {/* Resizing Overlay */}
                    {selectedElement && !htmlMode && (
                        <div 
                            ref={resizeOverlayRef}
                            className="absolute pointer-events-none border-2 border-primary-500 z-[25]"
                            style={{
                                left: selectedElement.offsetLeft + (isFullscreen ? 0 : 0),
                                top: selectedElement.offsetTop + (isFullscreen ? 0 : 0),
                                width: selectedElement.offsetWidth,
                                height: selectedElement.offsetHeight,
                                transition: resizing ? 'none' : 'all 0.1s'
                            }}
                        >
                            <div onMouseDown={(e) => startResize(e, 'se')} className="absolute bottom-[-6px] right-[-6px] w-3 h-3 bg-primary-600 rounded-full cursor-se-resize pointer-events-auto shadow-md border-2 border-white"></div>
                            <div onMouseDown={(e) => startResize(e, 'sw')} className="absolute bottom-[-6px] left-[-6px] w-3 h-3 bg-primary-600 rounded-full cursor-sw-resize pointer-events-auto shadow-md border-2 border-white"></div>
                            <div onMouseDown={(e) => startResize(e, 'e')} className="absolute top-1/2 right-[-5px] -translate-y-1/2 w-2.5 h-6 bg-primary-600 rounded-full cursor-e-resize pointer-events-auto shadow-md border-2 border-white"></div>
                            
                            <div className="absolute top-[-30px] left-1/2 -translate-x-1/2 px-2 py-1 bg-primary-600 text-white text-[10px] font-bold rounded-md shadow-lg pointer-events-auto flex items-center gap-2">
                                <span>{Math.round(selectedElement.offsetWidth)} × {Math.round(selectedElement.offsetHeight)}</span>
                                <button onClick={() => { selectedElement.remove(); setSelectedElement(null); handleInput(); }} className="hover:text-red-300"><Trash2 size={12} /></button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Help Dialog */}
            {showHelp && (
                <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-[40]" onClick={() => setShowHelp(false)}>
                    <div className="bg-white rounded-2xl p-4 sm:p-6 w-[min(30rem,calc(100vw-1rem))] shadow-2xl" onClick={(e) => e.stopPropagation()}>
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-bold text-gray-800">Keyboard Shortcuts</h3>
                            <button onClick={() => setShowHelp(false)} className="p-1 hover:bg-gray-100 rounded-lg"><X size={18} /></button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {shortcuts.map((item, i) => (
                                <div key={i} className="flex justify-between items-center py-1 border-b border-gray-100">
                                    <span className="text-xs font-mono bg-gray-100 px-2 py-1 rounded">{item.keys}</span>
                                    <span className="text-xs text-gray-600">{item.desc}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            <style>{`
                .editor-content table {
                    width: 100%;
                    border-collapse: collapse;
                    margin: 2rem 0;
                    background: transparent;
                    position: relative;
                }
                .editor-content td, .editor-content th {
                    border: 1px solid #e2e8f0;
                    padding: 1.25rem;
                    min-width: 80px;
                    transition: background 0.2s;
                    position: relative;
                }
                .editor-content tr:hover td { background-color: rgba(248, 250, 252, 0.8); }
                .editor-content h1 { font-size: 3rem; font-weight: 800; line-height: 1.2; margin-bottom: 2rem; color: #0f172a; }
                .editor-content h2 { font-size: 2.25rem; font-weight: 700; line-height: 1.3; margin-bottom: 1.5rem; color: #1e293b; }
                .editor-content h3 { font-size: 1.75rem; font-weight: 600; line-height: 1.4; margin-bottom: 1.5rem; color: #2d3748; }
                .editor-content p { margin-bottom: 1.5rem; }
                .editor-content ul { list-style-type: disc; margin-left: 3rem; margin-bottom: 1.5rem; }
                .editor-content ol { list-style-type: decimal; margin-left: 3rem; margin-bottom: 1.5rem; }
                .editor-content blockquote { 
                    border-left: 4px solid #94a3b8; 
                    padding-left: 1.5rem; 
                    margin: 1.5rem 0; 
                    font-style: italic;
                    color: #4b5563;
                }
                .editor-content pre {
                    background: #1a1a1a;
                    color: #d4d4d4;
                    padding: 1rem;
                    border-radius: 1rem;
                    font-family: monospace;
                    overflow-x: auto;
                }
                .editor-content hr {
                    margin: 2rem 0;
                    border: 0;
                    border-top: 2px dashed #e2e8f0;
                }
                .editor-content img { 
                    max-width: 100%; 
                    height: auto; 
                    border-radius: 1.5rem; 
                    margin: 2rem 0; 
                    display: inline-block; 
                    cursor: pointer; 
                    transition: transform 0.2s; 
                }
                .editor-content img:hover { transform: scale(1.005); }
                .editor-content a { color: #64748b; text-decoration: underline; text-underline-offset: 4px; font-weight: 700; }
                
                /* Table wrapper for horizontal scroll */
                .editor-content {
                    scrollbar-width: thin;
                    scrollbar-color: #cbd5e1 transparent;
                }
                
                .editor-content table {
                    display: block;
                    width: 100%;
                    overflow-x: auto;
                    -webkit-overflow-scrolling: touch;
                }

                .no-scrollbar::-webkit-scrollbar {
                    display: none;
                }
                .no-scrollbar {
                    -ms-overflow-style: none;
                    scrollbar-width: none;
                }
                
                /* Custom Scrollbar */
                .editor-content::-webkit-scrollbar { width: 6px; height: 6px; }
                .editor-content::-webkit-scrollbar-track { background: transparent; }
                .editor-content::-webkit-scrollbar-thumb { background: #e2e8f0; border-radius: 10px; }
                .editor-content::-webkit-scrollbar-thumb:hover { background: #cbd5e1; }
                
                @media (max-width: 768px) {
                    .editor-content { padding: 1.5rem !important; font-size: 15px !important; line-height: 1.6 !important; }
                    .editor-content h1 { font-size: 2rem !important; margin-bottom: 1rem !important; }
                    .editor-content h2 { font-size: 1.75rem !important; margin-bottom: 1rem !important; }
                    .editor-content h3 { font-size: 1.5rem !important; margin-bottom: 1rem !important; }
                    .editor-content ul, .editor-content ol { margin-left: 1.75rem !important; }
                    .editor-content td, .editor-content th { padding: 0.75rem !important; }
                }

                @media (max-width: 640px) {
                    .editor-content { padding: 1rem !important; font-size: 14px !important; }
                }
            `}</style>
        </div>
    );
};

const ToolbarGroup = ({ children, className = "", darkMode = false }) => (
    <div className={`flex shrink-0 items-center p-1 rounded-2xl border shadow-sm transition-all hover:border-primary-200 ${darkMode ? 'bg-gray-700 border-gray-600 text-gray-100' : 'bg-white border-gray-200/60 text-gray-600'} ${className}`}>
        {children}
    </div>
);

const ToolbarButton = ({ children, active, onClick, title, className = "", style = {}, darkMode = false }) => (
    <button
        type="button"
        onMouseDown={(e) => {
            e.preventDefault();
            onClick();
        }}
        className={`p-1.5 sm:p-2 rounded-xl transition-all flex items-center justify-center shrink-0 ${active ? (darkMode ? 'bg-primary-900 text-primary-200 ring-1 ring-primary-700 shadow-inner' : 'bg-primary-100 text-primary-700 ring-1 ring-primary-200 shadow-inner') : (darkMode ? 'text-gray-200 hover:bg-gray-600 hover:text-white active:scale-90' : 'text-gray-500 hover:bg-gray-50 hover:text-gray-800 active:scale-90')} ${className}`}
        title={title}
        style={style}
    >
        {children}
    </button>
);

const ColorSwatches = ({ activeColor, onSelect, colors }) => {
    const [customColor, setCustomColor] = useState(normalizeHexColor(activeColor) || '#000000');

    useEffect(() => {
        setCustomColor(normalizeHexColor(activeColor) || '#000000');
    }, [activeColor]);

    const applyCustomColor = () => {
        const normalized = normalizeHexColor(customColor);
        if (!normalized) return;
        onSelect(normalized);
    };

    return (
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 md:left-0 md:translate-x-0 mb-2 p-3 w-[min(300px,calc(100vw-1rem))] bg-white border border-gray-200 shadow-[0_24px_50px_rgba(0,0,0,0.18)] rounded-2xl grid grid-cols-5 gap-1.5 z-[38] ring-1 ring-black/5">
            {colors.map((c) => (
                <button
                    key={c}
                    onMouseDown={(e) => {
                        e.preventDefault();
                        onSelect(c);
                    }}
                    className={`w-8 h-8 rounded-lg border border-gray-100 transition-all hover:scale-110 hover:shadow-md ${activeColor === c ? 'ring-2 ring-slate-400 ring-offset-2' : ''}`}
                    style={{ backgroundColor: c }}
                    title={c}
                />
            ))}
            <div className="col-span-5 mt-1 pt-2 border-t border-gray-200">
                <div className="grid grid-cols-[2rem_minmax(0,1fr)] sm:grid-cols-[2rem_minmax(0,1fr)_auto] gap-2 items-center">
                    <input
                        type="color"
                        value={normalizeHexColor(customColor) || '#000000'}
                        onChange={(e) => setCustomColor(e.target.value)}
                        className="h-8 w-8 rounded border border-gray-300 bg-white cursor-pointer"
                        title="Custom color"
                    />
                    <input
                        type="text"
                        value={customColor}
                        onChange={(e) => setCustomColor(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                applyCustomColor();
                            }
                        }}
                        placeholder="#000000"
                        className="h-8 w-full min-w-0 px-2 text-xs border border-gray-300 rounded-lg outline-none focus:ring-1 focus:ring-blue-400"
                    />
                    <button
                        type="button"
                        onMouseDown={(e) => {
                            e.preventDefault();
                            applyCustomColor();
                        }}
                        className="h-8 px-2.5 text-xs rounded-lg bg-blue-600 text-white hover:bg-blue-700 col-span-2 sm:col-span-1"
                    >
                        Apply
                    </button>
                </div>
            </div>
        </div>
    );
};

export default BimiEditor;
