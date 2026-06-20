import { useState, useCallback, useRef } from 'react';
import { useGoogleMapsLoader } from './useGoogleMapsLoader';

export interface GeocodeResult {
    lat: number;
    lng: number;
    formattedAddress: string;
    street: string;
    streetNumber: string;
    city: string;
    state: string;
    zipCode: string;
    country: string;
}

export interface AddressSuggestion {
    description: string;
    placeId: string;
    structuredFormatting?: {
        mainText: string;
        secondaryText: string;
    };
}

export function useGoogleMapsGeocoder() {
    const { isLoaded, loadError } = useGoogleMapsLoader();
    const [isSearching, setIsSearching] = useState(false);
    const abortControllerRef = useRef<AbortController | null>(null);

    /**
     * Geocode an address string to coordinates using Google Maps Geocoder
     */
    const geocodeAddress = useCallback(async (address: string): Promise<GeocodeResult | null> => {
        if (!isLoaded || !address.trim()) return null;

        try {
            const geocoder = new google.maps.Geocoder();
            const result = await geocoder.geocode({ 
                address: `${address}, Argentina`,
                componentRestrictions: { country: 'AR' }
            });

            if (result.results && result.results.length > 0) {
                const r = result.results[0];
                const location = r.geometry.location;
                const components = r.address_components || [];

                const getComponent = (type: string) => 
                    components.find(c => c.types.includes(type))?.long_name || '';

                return {
                    lat: location.lat(),
                    lng: location.lng(),
                    formattedAddress: r.formatted_address,
                    street: getComponent('route'),
                    streetNumber: getComponent('street_number'),
                    city: getComponent('locality') || getComponent('administrative_area_level_2'),
                    state: getComponent('administrative_area_level_1'),
                    zipCode: getComponent('postal_code'),
                    country: getComponent('country')
                };
            }
            return null;
        } catch (error) {
            console.error('[Geocoder] Error:', error);
            return null;
        }
    }, [isLoaded]);

    /**
     * Reverse geocode coordinates to address using Google Maps Geocoder
     */
    const reverseGeocode = useCallback(async (lat: number, lng: number): Promise<GeocodeResult | null> => {
        if (!isLoaded || !isFinite(lat) || !isFinite(lng)) return null;

        try {
            const geocoder = new google.maps.Geocoder();
            const result = await geocoder.geocode({ 
                location: { lat, lng }
            });

            if (result.results && result.results.length > 0) {
                const r = result.results[0];
                const components = r.address_components || [];

                const getComponent = (type: string) => 
                    components.find(c => c.types.includes(type))?.long_name || '';

                return {
                    lat,
                    lng,
                    formattedAddress: r.formatted_address,
                    street: getComponent('route'),
                    streetNumber: getComponent('street_number'),
                    city: getComponent('locality') || getComponent('administrative_area_level_2'),
                    state: getComponent('administrative_area_level_1'),
                    zipCode: getComponent('postal_code'),
                    country: getComponent('country')
                };
            }
            return null;
        } catch (error) {
            console.error('[ReverseGeocoder] Error:', error);
            return null;
        }
    }, [isLoaded]);

    /**
     * Get address autocomplete suggestions using Google Places AutocompleteService
     */
    const getAutocompleteSuggestions = useCallback(async (
        input: string
    ): Promise<AddressSuggestion[]> => {
        if (!isLoaded || input.length < 3) return [];

        try {
            // Cancel previous request
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
            abortControllerRef.current = new AbortController();

            const service = new google.maps.places.AutocompleteService();
            
            return new Promise((resolve) => {
                service.getPlacePredictions(
                    {
                        input: `${input}, Argentina`,
                        componentRestrictions: { country: 'AR' },
                        types: ['address'],
                        language: 'es'
                    },
                    (predictions, status) => {
                        if (status === google.maps.places.PlacesServiceStatus.OK && predictions) {
                            resolve(predictions.map(p => ({
                                description: p.description,
                                placeId: p.place_id,
                                structuredFormatting: p.structured_formatting ? {
                                    mainText: p.structured_formatting.main_text,
                                    secondaryText: p.structured_formatting.secondary_text
                                } : undefined
                            })));
                        } else {
                            resolve([]);
                        }
                    }
                );
            });
        } catch (error) {
            console.error('[Autocomplete] Error:', error);
            return [];
        }
    }, [isLoaded]);

    /**
     * Get detailed place info from a place ID
     */
    const getPlaceDetails = useCallback(async (
        placeId: string
    ): Promise<GeocodeResult | null> => {
        if (!isLoaded || !placeId) return null;

        try {
            const service = new google.maps.places.PlacesService(
                document.createElement('div')
            );

            return new Promise((resolve) => {
                service.getDetails(
                    {
                        placeId,
                        fields: ['geometry', 'formatted_address', 'address_components']
                    },
                    (place, status) => {
                        if (status === google.maps.places.PlacesServiceStatus.OK && place) {
                            const location = place.geometry?.location;
                            const components = place.address_components || [];

                            const getComponent = (type: string) => 
                                components.find(c => c.types.includes(type))?.long_name || '';

                            resolve({
                                lat: location?.lat() || 0,
                                lng: location?.lng() || 0,
                                formattedAddress: place.formatted_address || '',
                                street: getComponent('route'),
                                streetNumber: getComponent('street_number'),
                                city: getComponent('locality') || getComponent('administrative_area_level_2'),
                                state: getComponent('administrative_area_level_1'),
                                zipCode: getComponent('postal_code'),
                                country: getComponent('country')
                            });
                        } else {
                            resolve(null);
                        }
                    }
                );
            });
        } catch (error) {
            console.error('[PlaceDetails] Error:', error);
            return null;
        }
    }, [isLoaded]);

    return {
        isLoaded,
        loadError,
        isSearching,
        geocodeAddress,
        reverseGeocode,
        getAutocompleteSuggestions,
        getPlaceDetails
    };
}
