import React, { useState, useEffect, useRef } from 'react';
import { ChevronDown, Check, Search, X } from 'lucide-react';

const SearchableSelect = ({
    options = [],
    value,
    onChange,
    placeholder = "Select an option",
    searchPlaceholder = "Search...",
    className = "",
    triggerClassName = "",
    disabled = false,
    menuHeight = "max-h-60",
    hasMore = false,
    loadingMore = false,
    onLoadMore = null
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState("");
    const [filteredOptions, setFilteredOptions] = useState(options);
    const wrapperRef = useRef(null);
    const searchInputRef = useRef(null);

    // Initial filter when options change
    useEffect(() => {
        setFilteredOptions(options);
    }, [options]);

    // Handle initial value if it's not in options (optional safety)
    const selectedOption = options.find(opt => opt.value === value);

    // Filter logic
    useEffect(() => {
        if (!searchTerm) {
            setFilteredOptions(options);
        } else {
            const lowerSearch = searchTerm.toLowerCase();
            const filtered = options.filter(opt => {
                const searchString = (opt.triggerLabel || (typeof opt.label === 'string' ? opt.label : '')).toLowerCase();
                const valueString = String(opt.value).toLowerCase();
                return searchString.includes(lowerSearch) || valueString.includes(lowerSearch);
            });
            setFilteredOptions(filtered);
        }
    }, [searchTerm, options]);

    // Close on click outside
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    // Focus input on open
    useEffect(() => {
        if (isOpen && searchInputRef.current) {
            searchInputRef.current.focus();
        }
    }, [isOpen]);

    const handleSelect = (option) => {
        onChange(option.value);
        setIsOpen(false);
        setSearchTerm("");
    };

    // Clear selection
    const handleClear = (e) => {
        e.stopPropagation();
        onChange("");
    };

    const handleScroll = (e) => {
        const { scrollTop, scrollHeight, clientHeight } = e.target;
        if (scrollHeight - scrollTop <= clientHeight + 50) { // Near bottom
            if (!disabled && !loadingMore && hasMore && onLoadMore) {
                onLoadMore();
            }
        }
    };

    return (
        <div className={`relative w-full ${className}`} ref={wrapperRef}>
            {/* Trigger Button */}
            <div
                onClick={() => !disabled && setIsOpen(!isOpen)}
                className={`w-full flex items-center justify-between px-3 py-2.5 bg-gray-50/50 border rounded-xl cursor-pointer transition-all duration-200 
                    ${isOpen ? 'ring-2 ring-primary-500/20 border-primary-500' : 'border-gray-200 hover:border-gray-300'}
                    ${disabled ? 'bg-gray-100 cursor-not-allowed opacity-70' : ''}
                    ${triggerClassName}
                `}
            >
                <span className={`block truncate ${!selectedOption ? 'text-gray-400' : 'text-gray-900'}`}>
                    {selectedOption ? (selectedOption.triggerLabel || (typeof selectedOption.label === 'string' ? selectedOption.label : 'Selected')) : placeholder}
                </span>
                <div className="flex items-center gap-2">
                    {value && !disabled && (
                        <button
                            type="button"
                            onClick={handleClear}
                            className="p-1 hover:bg-gray-100 rounded-full text-gray-400 hover:text-gray-600"
                        >
                            <X size={14} />
                        </button>
                    )}
                    <ChevronDown
                        size={16}
                        className={`text-gray-400 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                    />
                </div>
            </div>

            {/* Dropdown Menu */}
            {isOpen && (
                <div className="absolute z-50 w-full mt-1 bg-white border border-gray-100 rounded-lg shadow-xl animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
                    {/* Search Bar */}
                    <div className="p-2 border-b border-gray-100 bg-gray-50/50 sticky top-0 z-10">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                            <input
                                ref={searchInputRef}
                                type="text"
                                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all placeholder:text-gray-400"
                                placeholder={searchPlaceholder}
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                onClick={(e) => e.stopPropagation()}
                            />
                        </div>
                    </div>

                    {/* Options List */}
                    <ul 
                        onScroll={handleScroll}
                        className={`${menuHeight} overflow-y-auto scrollbar-thin scrollbar-thumb-gray-200 scrollbar-track-transparent py-1`}
                    >
                        {filteredOptions.length > 0 ? (
                            <>
                                {filteredOptions.map((option, index) => (
                                    <li
                                        key={`${option.value}-${index}`}
                                        onClick={() => handleSelect(option)}
                                        className={`px-3 py-2.5 text-sm cursor-pointer flex items-center justify-between transition-colors border-b border-gray-50 last:border-0
                                            ${option.value === value ? 'bg-indigo-50 text-indigo-700 font-medium' : 'text-gray-700 hover:bg-gray-50'}
                                        `}
                                    >
                                        <div className="flex-1 overflow-hidden">
                                            {option.label}
                                        </div>
                                        {option.value === value && <Check size={14} className="text-indigo-600 shrink-0 ml-2" />}
                                    </li>
                                ))}
                                {loadingMore && (
                                    <li className="px-3 py-4 text-center text-xs text-gray-400 flex items-center justify-center gap-2">
                                        <div className="w-4 h-4 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
                                        Loading more...
                                    </li>
                                )}
                            </>
                        ) : (
                            <li className="px-3 py-8 text-center text-sm text-gray-500 italic">
                                No results found
                            </li>
                        )}
                    </ul>
                </div>
            )}
        </div>
    );
};

export default SearchableSelect;
