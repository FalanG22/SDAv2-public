import { Loader } from '@googlemaps/js-api-loader';
import { useState, useEffect } from 'react';

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

const loader = new Loader({
    apiKey: GOOGLE_MAPS_API_KEY,
    version: 'weekly',
    libraries: ['geometry', 'maps', 'places', 'drawing', 'visualization']
});

let loadPromise: Promise<unknown> | null = null;

if (!loadPromise) {
    loadPromise = loader.load();
}

export function useGoogleMapsLoader(libraries?: string[]) {
    const [isLoaded, setIsLoaded] = useState(false);
    const [loadError, setLoadError] = useState<Error | null>(null);

    useEffect(() => {
        loadPromise!.then(() => setIsLoaded(true)).catch((e) => setLoadError(e));
    }, []);

    return { isLoaded, loadError };
}