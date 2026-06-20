import React, { useState, useEffect, useRef } from 'react';
import { Search, MapPin, Loader2, X } from 'lucide-react';
import { useGoogleMapsGeocoder, type GeocodeResult, type AddressSuggestion } from '../hooks/useGoogleMapsGeocoder';

interface AddressAutocompleteProps {
    value: string;
    onChange: (value: string) => void;
    onAddressSelected: (result: GeocodeResult) => void;
    placeholder?: string;
    className?: string;
    includeHouseNumber?: boolean;
    onHouseNumberChange?: (value: string) => void;
    houseNumberValue?: string;
}

export function AddressAutocomplete({
    value,
    onChange,
    onAddressSelected,
    placeholder = 'Buscar dirección...',
    className = '',
    includeHouseNumber = false,
    onHouseNumberChange,
    houseNumberValue = ''
}: AddressAutocompleteProps) {
    const { getAutocompleteSuggestions, getPlaceDetails, isLoaded, isSearching } = useGoogleMapsGeocoder();
    const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([]);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [highlightedIndex, setHighlightedIndex] = useState(-1);
    const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    const isUserTypingRef = useRef(false);

    // Close suggestions when clicking outside
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setShowSuggestions(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Fetch suggestions with debounce - ONLY when user is actively typing
    useEffect(() => {
        if (timeoutRef.current) clearTimeout(timeoutRef.current);

        // Only fetch suggestions if user is typing (input is focused) and value is long enough
        if (!isUserTypingRef.current || value.length < 3) {
            setSuggestions([]);
            setShowSuggestions(false);
            return;
        }

        setIsLoading(true);
        timeoutRef.current = setTimeout(async () => {
            const results = await getAutocompleteSuggestions(value);
            setSuggestions(results);
            setShowSuggestions(results.length > 0);
            setIsLoading(false);
            setHighlightedIndex(-1);
        }, 400);

        return () => {
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
        };
    }, [value, getAutocompleteSuggestions]);

    const handleSelectSuggestion = async (suggestion: AddressSuggestion) => {
        setIsLoading(true);
        setShowSuggestions(false);
        
        const details = await getPlaceDetails(suggestion.placeId);
        if (details) {
            // Update input with formatted address
            onChange(details.formattedAddress);
            
            // If house number is separate, extract it
            if (includeHouseNumber && onHouseNumberChange && details.streetNumber) {
                onHouseNumberChange(details.streetNumber);
                // Update input to show only street name
                onChange(details.street);
            }
            
            onAddressSelected(details);
        }
        setIsLoading(false);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (!showSuggestions || suggestions.length === 0) return;

        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault();
                setHighlightedIndex(prev => 
                    prev < suggestions.length - 1 ? prev + 1 : 0
                );
                break;
            case 'ArrowUp':
                e.preventDefault();
                setHighlightedIndex(prev => 
                    prev > 0 ? prev - 1 : suggestions.length - 1
                );
                break;
            case 'Enter':
                e.preventDefault();
                if (highlightedIndex >= 0 && highlightedIndex < suggestions.length) {
                    handleSelectSuggestion(suggestions[highlightedIndex]);
                }
                break;
            case 'Escape':
                setShowSuggestions(false);
                break;
        }
    };

    const clearInput = () => {
        onChange('');
        if (onHouseNumberChange) onHouseNumberChange('');
        setSuggestions([]);
        setShowSuggestions(false);
        inputRef.current?.focus();
    };

    return (
        <div ref={containerRef} className={`relative ${className}`}>
            <div className="relative">
                <MapPin 
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" 
                    size={18} 
                />
                <input
                    ref={inputRef}
                    type="text"
                    value={value}
                    onChange={(e) => {
                        isUserTypingRef.current = true;
                        onChange(e.target.value);
                    }}
                    onFocus={() => {
                        isUserTypingRef.current = true;
                        if (suggestions.length > 0) setShowSuggestions(true);
                    }}
                    onBlur={() => {
                        isUserTypingRef.current = false;
                        setTimeout(() => setShowSuggestions(false), 200);
                    }}
                    onKeyDown={handleKeyDown}
                    placeholder={placeholder}
                    className="w-full pl-10 pr-10 py-3 bg-white border-2 border-slate-200 rounded-xl text-sm font-medium focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 outline-none transition-all"
                    disabled={!isLoaded}
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    {isLoading && (
                        <Loader2 className="text-indigo-500 animate-spin" size={16} />
                    )}
                    {value && (
                        <button
                            type="button"
                            onClick={clearInput}
                            className="text-slate-400 hover:text-slate-600 transition-colors p-0.5"
                        >
                            <X size={16} />
                        </button>
                    )}
                </div>
            </div>

            {/* Suggestions Dropdown */}
            {showSuggestions && suggestions.length > 0 && (
                <div className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                    <div className="max-h-60 overflow-y-auto">
                        {suggestions.map((suggestion, index) => (
                            <button
                                key={suggestion.placeId}
                                type="button"
                                onClick={() => handleSelectSuggestion(suggestion)}
                                onMouseEnter={() => setHighlightedIndex(index)}
                                className={`w-full px-4 py-3 text-left flex items-start gap-3 transition-colors ${
                                    index === highlightedIndex 
                                        ? 'bg-indigo-50 border-l-2 border-indigo-500' 
                                        : 'hover:bg-slate-50 border-l-2 border-transparent'
                                }`}
                            >
                                <MapPin 
                                    className={`mt-0.5 shrink-0 ${
                                        index === highlightedIndex ? 'text-indigo-500' : 'text-slate-400'
                                    }`} 
                                    size={16} 
                                />
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-semibold text-slate-800 truncate">
                                        {suggestion.structuredFormatting?.mainText || suggestion.description.split(',')[0]}
                                    </p>
                                    <p className="text-xs text-slate-500 truncate">
                                        {suggestion.structuredFormatting?.secondaryText || suggestion.description.split(',').slice(1).join(',')}
                                    </p>
                                </div>
                            </button>
                        ))}
                    </div>
                    <div className="px-4 py-2 bg-slate-50 border-t border-slate-100">
                        <p className="text-[10px] text-slate-400 font-medium">
                            Powered by Google Maps
                        </p>
                    </div>
                </div>
            )}

            {/* Loading state when no suggestions */}
            {isLoading && !showSuggestions && value.length >= 3 && (
                <div className="absolute z-50 w-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg p-4 flex items-center justify-center">
                    <Loader2 className="text-indigo-500 animate-spin mr-2" size={16} />
                    <span className="text-xs text-slate-500 font-medium">Buscando direcciones...</span>
                </div>
            )}

            {/* Not loaded state */}
            {!isLoaded && (
                <div className="absolute z-50 w-full mt-1 bg-amber-50 border border-amber-200 rounded-xl p-3">
                    <p className="text-xs text-amber-700 font-medium">
                        Cargando Google Maps...
                    </p>
                </div>
            )}
        </div>
    );
}
