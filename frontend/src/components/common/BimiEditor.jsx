import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
    Bold, Italic, Underline, Strikethrough, AlignLeft, AlignCenter, AlignRight, 
    List, ListOrdered, Link, Image as ImageIcon, Table as TableIcon,
    Code, Type, Palette, Highlighter, ChevronDown, Check, Undo, Redo, 
    Trash2, Maximize2, Minimize2, MoreHorizontal, Subscript, Superscript,
    Heading1, Heading2, Heading3, TextQuote, Eraser, Columns, Rows, Plus,
    X, Save, FileCode, GripVertical, Search, Languages, HelpCircle,
    RotateCcw, RotateCw, Move, Minus, Hash, Smile, FileImage, Download,
    Upload, Monitor, Globe, BookOpen, Terminal, Quote, SeparatorHorizontal,
    Superscript as SuperscriptIcon, Subscript as SubscriptIcon,
    History, AlertTriangle, Moon, Sun, DownloadCloud, Eye
} from 'lucide-react';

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
    primaryColor = "#4b5563" // default slate gray (was blue)
}) => {
    const editorRef = useRef(null);
    const containerRef = useRef(null);
    const resizeOverlayRef = useRef(null);
    const fileInputRef = useRef(null);
    const dropZoneRef = useRef(null);
    
    const [htmlMode, setHtmlMode] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [darkMode, setDarkMode] = useState(false);
    const [activeStyles, setActiveStyles] = useState({});
    const [isFocused, setIsFocused] = useState(false);
    const [stats, setStats] = useState({ words: 0, chars: 0, readingTime: 0 });
    const [activeColor, setActiveColor] = useState('#000000');
    const [activeBg, setActiveBg] = useState('#ffffff');
    const [activeFont, setActiveFont] = useState('Arial');
    const [activeFontSize, setActiveFontSize] = useState('16px');
    
    // Version history
    const [history, setHistory] = useState([]);
    const [historyIndex, setHistoryIndex] = useState(-1);
    const [showHistorySlider, setShowHistorySlider] = useState(false);
    const [isUndoingRedoing, setIsUndoingRedoing] = useState(false);

    // Popup visibility states
    const [showColorPicker, setShowColorPicker] = useState(false);
    const [showBgPicker, setShowBgPicker] = useState(false);
    const [showFontPicker, setShowFontPicker] = useState(false);
    const [showFontSizePicker, setShowFontSizePicker] = useState(false);
    const [showSpecialChars, setShowSpecialChars] = useState(false);
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);

    const closeAllPopups = useCallback(() => {
        setShowColorPicker(false);
        setShowBgPicker(false);
        setShowFontPicker(false);
        setShowFontSizePicker(false);
        setShowSpecialChars(false);
        setShowEmojiPicker(false);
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

            // Close all popups if clicking outside the toolbar area
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setShowColorPicker(false);
                setShowBgPicker(false);
                setShowFontPicker(false);
                setShowFontSizePicker(false);
                setShowSpecialChars(false);
                setShowEmojiPicker(false);
            }
        };

        const handleWindowResize = () => {
            setSelectedElement(null);
            setShowColorPicker(false);
            setShowBgPicker(false);
            setShowFontPicker(false);
            setShowFontSizePicker(false);
            setShowSpecialChars(false);
            setShowEmojiPicker(false);
        };

        document.addEventListener('mousedown', handleDocClick);
        window.addEventListener('resize', handleWindowResize);
        return () => {
            document.removeEventListener('mousedown', handleDocClick);
            window.removeEventListener('resize', handleWindowResize);
        };
    }, [selectedElement]);

    // Sync editor content
    const handleInput = useCallback(() => {
        if (editorRef.current) {
            const currentHtml = editorRef.current.innerHTML;
            if (onChange && currentHtml !== value) {
                onChange(currentHtml);
            }
            updateActiveStyles();
            updateStats();
            detectTable();
        }
    }, [onChange, value]);

    const updateStats = () => {
        if (!editorRef.current) return;
        const text = editorRef.current.innerText || '';
        const words = text.trim() ? text.trim().split(/\s+/).length : 0;
        const chars = text.length;
        const readingTime = Math.ceil(words / 200);
        setStats({ words, chars, readingTime });
    };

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
    }, []);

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

    const execAction = (command, val = null) => {
        document.execCommand(command, false, val);
        handleInput();
        if (editorRef.current) editorRef.current.focus();
    };

    // Custom font size application (using styleWithCSS)
    const setFontSize = (size) => {
        document.execCommand('styleWithCSS', true);
        document.execCommand('fontSize', false, '7'); // dummy to enable style
        const selection = window.getSelection();
        if (!selection.rangeCount) return;
        const span = document.createElement('span');
        span.style.fontSize = size;
        span.innerHTML = selection.toString();
        const range = selection.getRangeAt(0);
        range.deleteContents();
        range.insertNode(span);
        handleInput();
        setActiveFontSize(size);
    };

    // Custom font family
    const setFontFamily = (font) => {
        document.execCommand('fontName', false, font);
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
                case 'b': e.preventDefault(); execAction('bold'); break;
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

    return (
        <div 
            ref={containerRef}
            className={`flex flex-col border border-gray-200 bg-white transition-all duration-300 relative ${darkMode ? 'dark bg-gray-900 text-gray-100' : '!bg-white !text-gray-800'} ${isFullscreen ? 'fixed inset-0 z-[100] rounded-none' : 'rounded-[1.5rem] shadow-sm'} ${isFocused ? 'ring-8 ring-primary-50/50 border-primary-400' : ''} ${className}`}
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

            {/* 2-Row Optimized Toolbar */}
            <div className={`flex flex-col border-b border-gray-100 bg-white/90 backdrop-blur-md sticky top-0 md:top-6 z-[30] p-1 md:p-1.5 gap-1 md:gap-1.5 ${darkMode ? 'bg-gray-800/90 border-gray-700' : '!bg-white/90 !border-gray-100'}`}>
                {/* Row 1: Primary Formatting */}
                <div className="flex flex-wrap items-center gap-1 md:gap-2">
                    <ToolbarGroup darkMode={darkMode}>
                        <ToolbarButton darkMode={darkMode} active={activeStyles.bold} onClick={() => execAction('bold')} title="Bold"><Bold size={16} /></ToolbarButton>
                        <ToolbarButton darkMode={darkMode} active={activeStyles.italic} onClick={() => execAction('italic')} title="Italic"><Italic size={16} /></ToolbarButton>
                        <ToolbarButton darkMode={darkMode} active={activeStyles.underline} onClick={() => execAction('underline')} title="Underline"><Underline size={16} /></ToolbarButton>
                        <ToolbarButton darkMode={darkMode} active={activeStyles.strikethrough} onClick={() => execAction('strikethrough')} title="Strikethrough"><Strikethrough size={16} /></ToolbarButton>
                        <div className="w-[1px] h-4 bg-gray-200 mx-1"></div>
                        <ToolbarButton darkMode={darkMode} active={activeStyles.subscript} onClick={() => execAction('subscript')} title="Subscript"><SubscriptIcon size={16} /></ToolbarButton>
                        <ToolbarButton darkMode={darkMode} active={activeStyles.superscript} onClick={() => execAction('superscript')} title="Superscript"><SuperscriptIcon size={16} /></ToolbarButton>
                    </ToolbarGroup>

                    <ToolbarGroup darkMode={darkMode}>
                        <ToolbarButton darkMode={darkMode} onClick={() => execAction('formatBlock', '<h1>')} title="Heading 1"><Heading1 size={16} /></ToolbarButton>
                        <ToolbarButton darkMode={darkMode} onClick={() => execAction('formatBlock', '<h2>')} title="Heading 2"><Heading2 size={16} /></ToolbarButton>
                        <ToolbarButton darkMode={darkMode} onClick={() => execAction('formatBlock', '<h3>')} title="Heading 3"><Heading3 size={16} /></ToolbarButton>
                        <ToolbarButton darkMode={darkMode} onClick={() => execAction('formatBlock', '<p>')} title="Paragraph"><Type size={16} /></ToolbarButton>
                    </ToolbarGroup>

                    <ToolbarGroup darkMode={darkMode}>
                        <div className="relative">
                            <ToolbarButton darkMode={darkMode} onClick={() => {
                                const next = !showFontPicker;
                                closeAllPopups();
                                setShowFontPicker(next);
                            }} title="Font Family">
                                <span className="text-xs truncate max-w-[60px]">{activeFont}</span>
                                <ChevronDown size={10} className="ml-0.5 opacity-50" />
                            </ToolbarButton>
                            {showFontPicker && (
                                <div className="absolute top-full left-0 mt-2 p-2 bg-white border border-gray-200 shadow-xl rounded-2xl z-[150] min-w-[150px] dark:bg-gray-800 dark:border-gray-700">
                                    {fonts.map(f => (
                                        <button
                                            key={f}
                                            onMouseDown={(e) => { e.preventDefault(); setFontFamily(f); setShowFontPicker(false); }}
                                            className={`block w-full text-left px-4 py-2 text-sm rounded-xl ${activeFont === f ? 'bg-primary-100 text-primary-700 dark:bg-primary-900 dark:text-primary-300' : 'hover:bg-gray-50 dark:hover:bg-gray-700'}`}
                                        >
                                            {f}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                        <div className="relative">
                            <ToolbarButton darkMode={darkMode} onClick={() => {
                                const next = !showFontSizePicker;
                                closeAllPopups();
                                setShowFontSizePicker(next);
                            }} title="Font Size">
                                <span className="text-xs">{activeFontSize}</span>
                                <ChevronDown size={10} className="ml-0.5 opacity-50" />
                            </ToolbarButton>
                            {showFontSizePicker && (
                                <div className="absolute top-full left-0 mt-2 p-2 bg-white border border-gray-200 shadow-xl rounded-2xl z-[150] max-h-[200px] overflow-y-auto dark:bg-gray-800 dark:border-gray-700">
                                    {fontSizes.map(s => (
                                        <button
                                            key={s}
                                            onMouseDown={(e) => { e.preventDefault(); setFontSize(s); setShowFontSizePicker(false); }}
                                            className={`block w-full text-left px-4 py-2 text-sm rounded-xl ${activeFontSize === s ? 'bg-primary-100 text-primary-700 dark:bg-primary-900 dark:text-primary-300' : 'hover:bg-gray-50 dark:hover:bg-gray-700'}`}
                                        >
                                            {s}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </ToolbarGroup>

                    <ToolbarGroup darkMode={darkMode}>
                        <ToolbarButton darkMode={darkMode} active={activeStyles.justifyLeft} onClick={() => execAction('justifyLeft')} title="Align Left"><AlignLeft size={16} /></ToolbarButton>
                        <ToolbarButton darkMode={darkMode} active={activeStyles.justifyCenter} onClick={() => execAction('justifyCenter')} title="Center"><AlignCenter size={16} /></ToolbarButton>
                        <ToolbarButton darkMode={darkMode} active={activeStyles.justifyRight} onClick={() => execAction('justifyRight')} title="Right"><AlignRight size={16} /></ToolbarButton>
                    </ToolbarGroup>

                    <ToolbarGroup darkMode={darkMode}>
                        <div className="relative">
                            <ToolbarButton darkMode={darkMode} 
                                onClick={() => {
                                    const next = !showColorPicker;
                                    closeAllPopups();
                                    setShowColorPicker(next);
                                }} 
                                title="Text Color" 
                                style={{ color: activeColor }}
                            >
                                <Palette size={16} />
                                <ChevronDown size={10} className="ml-0.5 opacity-50" />
                            </ToolbarButton>
                            {showColorPicker && (
                                <ColorSwatches 
                                    activeColor={activeColor} 
                                    onSelect={(c) => { execAction('foreColor', c); setActiveColor(c); setShowColorPicker(false); }} 
                                    colors={colors} 
                                />
                            )}
                        </div>

                        <div className="relative">
                            <ToolbarButton darkMode={darkMode} 
                                onClick={() => {
                                    const next = !showBgPicker;
                                    closeAllPopups();
                                    setShowBgPicker(next);
                                }} 
                                title="Highlight Color"
                            >
                                <Highlighter size={16} className="text-gray-400" />
                                <div className="absolute bottom-1.5 left-2 w-3 h-1" style={{ backgroundColor: activeBg }}></div>
                            </ToolbarButton>
                            {showBgPicker && (
                                <ColorSwatches 
                                    activeColor={activeBg} 
                                    onSelect={(c) => { execAction('hiliteColor', c); setActiveBg(c); setShowBgPicker(false); }} 
                                    colors={colors} 
                                />
                            )}
                        </div>
                    </ToolbarGroup>

                    <ToolbarGroup className="ml-auto">
                        <ToolbarButton darkMode={darkMode} onClick={undo} title="Undo"><Undo size={16} /></ToolbarButton>
                        <ToolbarButton darkMode={darkMode} onClick={redo} title="Redo"><Redo size={16} /></ToolbarButton>
                        <ToolbarButton darkMode={darkMode} onClick={() => setShowHistorySlider(!showHistorySlider)} title="Version History"><History size={16} /></ToolbarButton>
                    </ToolbarGroup>
                </div>

                {/* Row 2: Layout & Extras */}
                <div className="flex flex-wrap items-center gap-1 md:gap-2">
                    <ToolbarGroup darkMode={darkMode}>
                        <ToolbarButton darkMode={darkMode} active={activeStyles.insertUnorderedList} onClick={() => execAction('insertUnorderedList')} title="Bullet List"><List size={16} /></ToolbarButton>
                        <ToolbarButton darkMode={darkMode} active={activeStyles.insertOrderedList} onClick={() => execAction('insertOrderedList')} title="Numbered List"><ListOrdered size={16} /></ToolbarButton>
                        <div className="w-[1px] h-4 bg-gray-200 mx-1"></div>
                        <ToolbarButton darkMode={darkMode} onClick={insertBlockquote} title="Blockquote"><Quote size={16} /></ToolbarButton>
                        <ToolbarButton darkMode={darkMode} onClick={insertCodeBlock} title="Code Block"><Terminal size={16} /></ToolbarButton>
                        <ToolbarButton darkMode={darkMode} onClick={insertHR} title="Horizontal Rule"><SeparatorHorizontal size={16} /></ToolbarButton>
                    </ToolbarGroup>

                    <ToolbarGroup darkMode={darkMode}>
                        <ToolbarButton darkMode={darkMode} onClick={showLinkPrompt} title="Insert Link"><Link size={16} /></ToolbarButton>
                        <ToolbarButton darkMode={darkMode} onClick={() => fileInputRef.current.click()} title="Upload Image"><FileImage size={16} /></ToolbarButton>
                        <ToolbarButton darkMode={darkMode} onClick={() => { const u = prompt('Image URL:'); if(u) execAction('insertImage', u); }} title="Image from URL"><ImageIcon size={16} /></ToolbarButton>
                        <ToolbarButton darkMode={darkMode} onClick={() => setShowEmbedModal(true)} title="Insert Media (YouTube/Twitter)"><Globe size={16} /></ToolbarButton>
                    </ToolbarGroup>

                    <ToolbarGroup darkMode={darkMode}> {/* Removed blue background */}
                        <ToolbarButton darkMode={darkMode} onClick={() => {
                            const html = `<table style="width:100%; border-collapse: collapse; border: 1px solid #e2e8f0; margin: 10px 0;"><tbody><tr><td style="border: 1px solid #e2e8f0; padding: 12px;">&nbsp;</td><td style="border: 1px solid #e2e8f0; padding: 12px;">&nbsp;</td></tr></tbody></table><p>&nbsp;</p>`;
                            execAction('insertHTML', html);
                        }} title="Insert Table">
                            <TableIcon size={16} />
                        </ToolbarButton>
                        
                        {(showTableTools || (selectedElement?.tagName === 'TABLE')) && (
                            <div className="flex items-center gap-0.5 animate-in slide-in-from-left-2 duration-300">
                                <div className="w-[1px] h-4 bg-gray-200 mx-1"></div>
                                <ToolbarButton darkMode={darkMode} onClick={() => addRow('after')} title="Add Row"><Rows size={14} /><Plus size={8} className="-ml-1" /></ToolbarButton>
                                <ToolbarButton darkMode={darkMode} onClick={() => addCol('after')} title="Add Column"><Columns size={14} /><Plus size={8} className="-ml-1" /></ToolbarButton>
                                <ToolbarButton darkMode={darkMode} onClick={deleteRow} title="Delete Row" className="text-red-500 hover:bg-red-50"><Rows size={14} /><X size={8} className="-ml-1" /></ToolbarButton>
                                <ToolbarButton darkMode={darkMode} onClick={deleteCol} title="Delete Column" className="text-red-500 hover:bg-red-50"><Columns size={14} /><X size={8} className="-ml-1" /></ToolbarButton>
                                <ToolbarButton darkMode={darkMode} onClick={mergeCells} title="Merge Cells" className="text-slate-600"><Move size={14} /></ToolbarButton>
                            </div>
                        )}
                    </ToolbarGroup>



                    <ToolbarGroup darkMode={darkMode}>
                        <div className="relative">
                            <ToolbarButton darkMode={darkMode} onClick={() => {
                                const next = !showSpecialChars;
                                closeAllPopups();
                                setShowSpecialChars(next);
                            }} title="Special Characters"><Hash size={16} /></ToolbarButton>
                            {showSpecialChars && (
                                <div className="absolute top-full left-0 mt-2 p-3 bg-white border border-gray-200 shadow-xl rounded-2xl z-[150] grid grid-cols-8 gap-1 w-[300px] dark:bg-gray-800 dark:border-gray-700">
                                    {specialChars.map(char => (
                                        <button
                                            key={char}
                                            onMouseDown={(e) => { e.preventDefault(); insertSpecialChar(char); }}
                                            className="w-8 h-8 flex items-center justify-center text-lg hover:bg-primary-50 rounded-lg dark:hover:bg-gray-700"
                                        >
                                            {char}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="relative">
                            <ToolbarButton darkMode={darkMode} onClick={() => {
                                const next = !showEmojiPicker;
                                closeAllPopups();
                                setShowEmojiPicker(next);
                            }} title="Emoji"><Smile size={16} /></ToolbarButton>
                            {showEmojiPicker && (
                                <div className="absolute top-full left-0 mt-2 p-3 bg-white border border-gray-200 shadow-xl rounded-2xl z-[150] grid grid-cols-8 gap-1 w-[320px] dark:bg-gray-800 dark:border-gray-700">
                                    {emojis.map(emoji => (
                                        <button
                                            key={emoji}
                                            onMouseDown={(e) => { e.preventDefault(); insertEmoji(emoji); }}
                                            className="w-8 h-8 flex items-center justify-center text-lg hover:bg-primary-50 rounded-lg dark:hover:bg-gray-700"
                                        >
                                            {emoji}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        <ToolbarButton darkMode={darkMode} onClick={() => setShowHelp(true)} title="Keyboard Shortcuts"><HelpCircle size={16} /></ToolbarButton>
                        <ToolbarButton darkMode={darkMode} onClick={checkAccessibility} title="Accessibility Checker"><Eye size={16} /></ToolbarButton>
                    </ToolbarGroup>

                    <ToolbarGroup className="ml-auto">
                        <ToolbarButton darkMode={darkMode} onClick={exportToPDF} title="Export to PDF"><DownloadCloud size={16} /></ToolbarButton>
                        <ToolbarButton darkMode={darkMode} onClick={() => setDarkMode(!darkMode)} title="Toggle Dark Mode">
                            {darkMode ? <Sun size={16} /> : <Moon size={16} />}
                        </ToolbarButton>
                        <ToolbarButton darkMode={darkMode} active={htmlMode} onClick={() => {
                            if (htmlMode) editorRef.current.innerHTML = editorRef.current.textContent;
                            else editorRef.current.textContent = editorRef.current.innerHTML;
                            setHtmlMode(!htmlMode);
                        }} title="View Source"><Code size={16} /></ToolbarButton>
                        <ToolbarButton darkMode={darkMode} onClick={() => setIsFullscreen(!isFullscreen)} title="Toggle Fullscreen">
                            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                        </ToolbarButton>
                        <ToolbarButton darkMode={darkMode} onClick={() => execAction('removeFormat')} title="Clean Styles" className="text-red-500 hover:bg-red-50"><Eraser size={16} /></ToolbarButton>
                    </ToolbarGroup>
                </div>
            </div>

            {/* History Slider */}
            {showHistorySlider && (
                <div className="absolute top-[110px] left-1/2 transform -translate-x-1/2 z-[200] bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-2xl p-4 w-96">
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
                <div className="absolute top-[110px] right-4 z-[200] bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-2xl p-4 w-80">
                    <div className="flex justify-between items-center mb-3">
                        <span className="text-sm font-bold flex items-center gap-1"><AlertTriangle size={14} /> Accessibility Check</span>
                        <button onClick={() => setShowAccessibilityPanel(false)}><X size={16} /></button>
                    </div>
                    {accessibilityWarnings.length > 0 ? (
                        <ul className="text-xs space-y-2">
                            {accessibilityWarnings.map((warn, i) => (
                                <li key={i} className="text-orange-600 dark:text-orange-400">⚠ {warn}</li>
                            ))}
                        </ul>
                    ) : (
                        <p className="text-xs text-green-600 dark:text-green-400">✓ No accessibility issues found.</p>
                    )}
                </div>
            )}

            {/* Embed Modal */}
            {showEmbedModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[250]" onClick={() => setShowEmbedModal(false)}>
                    <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 max-w-md w-full shadow-2xl" onClick={(e) => e.stopPropagation()}>
                        <h3 className="text-lg font-bold mb-4">Insert Media</h3>
                        <div className="flex gap-2 mb-4">
                            <button 
                                className={`px-3 py-1 rounded-xl ${embedType === 'youtube' ? 'bg-primary-500 text-white' : 'bg-gray-100 dark:bg-gray-700'}`}
                                onClick={() => setEmbedType('youtube')}
                            >YouTube</button>
                            <button 
                                className={`px-3 py-1 rounded-xl ${embedType === 'twitter' ? 'bg-primary-500 text-white' : 'bg-gray-100 dark:bg-gray-700'}`}
                                onClick={() => setEmbedType('twitter')}
                            >Twitter</button>
                        </div>
                        <input 
                            type="text" 
                            placeholder="Enter URL" 
                            className="w-full border border-gray-200 rounded-xl p-3 mb-4 dark:bg-gray-700 dark:border-gray-600"
                            value={embedUrl}
                            onChange={(e) => setEmbedUrl(e.target.value)}
                        />
                        <div className="flex justify-end gap-2">
                            <button onClick={() => setShowEmbedModal(false)} className="px-4 py-2 text-sm">Cancel</button>
                            <button onClick={insertEmbed} className="px-4 py-2 bg-primary-500 text-white rounded-xl text-sm">Insert</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Main Editing Area */}
            <div className={`flex-1 flex flex-col overflow-hidden relative ${darkMode ? 'bg-gray-900' : 'bg-white'} ${isFullscreen ? (darkMode ? 'p-4 md:p-20 bg-gray-800' : 'p-4 md:p-20 bg-gray-100/50') : ''}`}>
                <div className={`relative flex-1 flex flex-col ${isFullscreen ? (darkMode ? 'max-w-5xl mx-auto w-full bg-gray-900 shadow-2xl rounded-xl md:rounded-[2rem] border border-gray-700' : 'max-w-5xl mx-auto w-full bg-white shadow-2xl rounded-xl md:rounded-[2rem] border border-gray-100') : ''}`}>
                    <div
                        ref={editorRef}
                        contentEditable={!htmlMode}
                        onInput={handleInput}
                        onPaste={handlePaste}
                        onKeyDown={handleKeyboard}
                        onFocus={() => setIsFocused(true)}
                        onBlur={() => { 
                            setIsFocused(false); 
                            handleInput();
                        }}
                        onMouseUp={() => {
                            handleInput();
                            detectTable();
                        }}
                        onKeyUp={handleKeyboard}
                        className={`editor-content flex-1 p-4 md:p-14 outline-none text-[15px] md:text-[16px] leading-[1.8] overflow-y-auto custom-content-styles ${darkMode ? 'text-gray-200 bg-gray-900' : 'text-gray-800 bg-white'} ${htmlMode ? 'font-mono text-[13px] bg-[#1a1a1a] text-[#d4d4d4] p-4 md:p-8' : ''}`}
                        style={{ whiteSpace: htmlMode ? 'pre-wrap' : 'normal', minHeight: isFullscreen ? 'calc(100vh - 300px)' : '400px' }}
                    ></div>

                    {(!value || value === '<p><br></p>' || value === '') && !isFocused && !htmlMode && (
                        <div className={`absolute top-6 left-6 md:top-14 md:left-14 pointer-events-none italic select-none text-base md:text-lg ${darkMode ? 'text-gray-600' : 'text-gray-300'}`}>
                            {placeholder}
                        </div>
                    )}

                    {/* Resizing Overlay */}
                    {selectedElement && !htmlMode && (
                        <div 
                            ref={resizeOverlayRef}
                            className="absolute pointer-events-none border-2 border-primary-500 z-[50]"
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

            {/* Enhanced Status Bar */}
            <div className={`px-4 md:px-6 py-2 md:py-3 border-t flex flex-wrap justify-between items-center gap-2 md:gap-4 text-[9px] md:text-[10px] font-black tracking-widest uppercase select-none ${darkMode ? 'bg-gray-800 border-gray-700 text-gray-500' : 'bg-white border-gray-100 text-gray-400'} ${isFullscreen ? (darkMode ? 'md:px-20 md:py-5 bg-gray-900' : 'md:px-20 md:py-5 bg-white') : ''}`}>
                <div className="flex items-center gap-3 md:gap-6">
                    <span className="flex items-center gap-1.5"><Check size={12} className="text-green-500" />Code Editor</span>
                    <span className="flex items-center gap-3 md:gap-4">
                        <span className="text-gray-200 dark:text-gray-700 hidden xs:block">|</span>
                        <span>Words: <b className="text-gray-700 dark:text-gray-300">{stats.words}</b></span>
                        <span className="hidden sm:block">Chars: <b className="text-gray-700 dark:text-gray-300">{stats.chars}</b></span>
                    </span>
                </div>
                <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
                    <div className="w-1 h-1 md:w-1.5 md:h-1.5 bg-slate-400 rounded-full animate-ping"></div>
                    READY
                </div>
            </div>

            {/* Help Dialog */}
            {showHelp && (
                <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-[200]" onClick={() => setShowHelp(false)}>
                    <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 max-w-md w-full shadow-2xl" onClick={(e) => e.stopPropagation()}>
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-bold text-gray-800 dark:text-gray-200">Keyboard Shortcuts</h3>
                            <button onClick={() => setShowHelp(false)} className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"><X size={18} /></button>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            {shortcuts.map((item, i) => (
                                <div key={i} className="flex justify-between items-center py-1 border-b border-gray-100 dark:border-gray-700">
                                    <span className="text-xs font-mono bg-gray-100 dark:bg-gray-700 px-2 py-1 rounded">{item.keys}</span>
                                    <span className="text-xs text-gray-600 dark:text-gray-400">{item.desc}</span>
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
                .dark .editor-content td, .dark .editor-content th {
                    border-color: #4a5568;
                }
                .editor-content tr:hover td { background-color: rgba(248, 250, 252, 0.8); }
                .dark .editor-content tr:hover td { background-color: rgba(45, 55, 72, 0.8); }
                .editor-content h1 { font-size: 3rem; font-weight: 800; line-height: 1.2; margin-bottom: 2rem; color: #0f172a; }
                .dark .editor-content h1 { color: #f7fafc; }
                .editor-content h2 { font-size: 2.25rem; font-weight: 700; line-height: 1.3; margin-bottom: 1.5rem; color: #1e293b; }
                .dark .editor-content h2 { color: #edf2f7; }
                .editor-content h3 { font-size: 1.75rem; font-weight: 600; line-height: 1.4; margin-bottom: 1.5rem; color: #2d3748; }
                .dark .editor-content h3 { color: #e2e8f0; }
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
                .dark .editor-content blockquote { color: #a0aec0; }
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
                .dark .editor-content hr { border-top-color: #4a5568; }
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
                .dark .editor-content a { color: #63b3ed; }
                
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
                }

                @media (max-width: 640px) {
                    .editor-content { padding: 1rem !important; font-size: 14px !important; }
                }
            `}</style>
        </div>
    );
};

const ToolbarGroup = ({ children, className = "", darkMode = false }) => (
    <div className={`flex items-center p-1 rounded-2xl border shadow-sm transition-all hover:border-primary-200 ${darkMode ? 'bg-gray-700 border-gray-600 text-gray-100' : 'bg-white border-gray-200/60 text-gray-600'} ${className}`}>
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
        className={`p-2 rounded-xl transition-all flex items-center justify-center shrink-0 ${active ? (darkMode ? 'bg-primary-900 text-primary-200 ring-1 ring-primary-700 shadow-inner' : 'bg-primary-100 text-primary-700 ring-1 ring-primary-200 shadow-inner') : (darkMode ? 'text-gray-200 hover:bg-gray-600 hover:text-white active:scale-90' : 'text-gray-500 hover:bg-gray-50 hover:text-gray-800 active:scale-90')} ${className}`}
        title={title}
        style={style}
    >
        {children}
    </button>
);

const ColorSwatches = ({ activeColor, onSelect, colors }) => (
    <div className="absolute top-full left-0 mt-2 p-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 shadow-[0_20px_50px_rgba(0,0,0,0.15)] rounded-2xl grid grid-cols-5 gap-1.5 z-[150] animate-in zoom-in-95 duration-200 ring-1 ring-black/5">
        {colors.map(c => (
            <button 
                key={c} 
                onMouseDown={(e) => {
                    e.preventDefault();
                    onSelect(c);
                }}
                className={`w-7 h-7 rounded-lg border border-gray-100 dark:border-gray-600 transition-all hover:scale-125 hover:rotate-6 hover:shadow-lg ${activeColor === c ? 'ring-2 ring-slate-400 ring-offset-2 scale-110 z-10' : ''}`} 
                style={{ backgroundColor: c }} 
            />
        ))}
    </div>
);

export default BimiEditor;
