import { GoogleMap, Marker, InfoWindow } from '@react-google-maps/api';
import { useGoogleMapsLoader } from '../hooks/useGoogleMapsLoader';
import { useState, useCallback, useEffect } from 'react';

const containerStyle = {
  width: '100%',
  height: '100%'
};

const defaultCenter = {
  lat: -34.6037,
  lng: -58.3816
};

const defaultOptions = {
  disableDefaultUI: false,
  zoomControl: true,
  mapTypeControl: false,
  streetViewControl: false,
  fullscreenControl: true,
  styles: []
};

interface GoogleMapComponentProps {
  center?: { lat: number; lng: number };
  zoom?: number;
  markers?: Array<{
    id: number;
    position: { lat: number; lng: number };
    label?: string;
    onClick?: () => void;
  }>;
  onMapClick?: (lat: number, lng: number) => void;
  draggableMarker?: boolean;
  markerPosition?: { lat: number; lng: number };
  onMarkerDragEnd?: (lat: number, lng: number) => void;
  height?: string;
  width?: string;
  singleMarkerMode?: boolean;
}

const GoogleMapComponent: React.FC<GoogleMapComponentProps> = ({
  center = defaultCenter,
  zoom = 15,
  markers = [],
  onMapClick,
  draggableMarker = false,
  markerPosition,
  onMarkerDragEnd,
  height = '100%',
  width = '100%',
  singleMarkerMode = false
}) => {
  const { isLoaded, loadError } = useGoogleMapsLoader();

  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [selectedMarker, setSelectedMarker] = useState<any>(null);

  const onLoad = useCallback((map: google.maps.Map) => {
    setMap(map);
  }, []);

  const onUnmount = useCallback(() => {
    setMap(null);
  }, []);

  useEffect(() => {
    if (map && center) {
      map.panTo(center);
    }
  }, [center, map]);

  useEffect(() => {
    if (map && zoom) {
      map.setZoom(zoom);
    }
  }, [zoom, map]);

  if (loadError) {
    return (
      <div style={{ 
        height, 
        width, 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'center', 
        background: '#f1f5f9', 
        borderRadius: '16px',
        color: '#64748b',
        fontFamily: 'system-ui'
      }}>
        <div style={{ textAlign: 'center', padding: '20px' }}>
          <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" fill="none" viewBox="0 0 24 24" stroke="#94a3b8">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <p style={{ marginTop: '12px', fontSize: '14px', fontWeight: 600 }}>Error cargando mapa</p>
          <p style={{ marginTop: '4px', fontSize: '12px', color: '#94a3b8' }}>Verifique la API key de Google Maps</p>
        </div>
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div style={{ 
        height, 
        width, 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'center', 
        background: '#f8fafc', 
        borderRadius: '16px',
        color: '#3b82f6',
        fontFamily: 'system-ui'
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ 
            width: '40px', 
            height: '40px', 
            border: '4px solid #e2e8f0', 
            borderTopColor: '#3b82f6', 
            borderRadius: '50%', 
            animation: 'spin 1s linear infinite',
            margin: '0 auto 12px'
          }} />
          <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
          <p style={{ fontSize: '12px', fontWeight: 600 }}>Cargando mapa...</p>
        </div>
      </div>
    );
  }

  const handleMapClick = (e: google.maps.MapMouseEvent) => {
    if (onMapClick && e.latLng) {
      onMapClick(e.latLng.lat(), e.latLng.lng());
    }
  };

  const handleMarkerDragEnd = (e: google.maps.MapMouseEvent) => {
    if (onMarkerDragEnd && e.latLng) {
      onMarkerDragEnd(e.latLng.lat(), e.latLng.lng());
    }
  };

  if (singleMarkerMode) {
    return (
      <GoogleMap
        mapContainerStyle={{ width, height }}
        center={markerPosition || center}
        zoom={zoom}
        onLoad={onLoad}
        onUnmount={onUnmount}
        options={defaultOptions}
      >
        {draggableMarker && markerPosition && (
          <Marker
            position={markerPosition}
            draggable={true}
            onDragEnd={handleMarkerDragEnd}
          />
        )}
        {!draggableMarker && markerPosition && (
          <Marker position={markerPosition} />
        )}
      </GoogleMap>
    );
  }

  return (
    <GoogleMap
      mapContainerStyle={{ width, height }}
      center={center}
      zoom={zoom}
      onLoad={onLoad}
      onUnmount={onUnmount}
      onClick={handleMapClick}
      options={defaultOptions}
    >
      {markers.map((marker) => (
        <Marker
          key={marker.id}
          position={marker.position}
          label={marker.label ? { text: marker.label, color: 'white', fontWeight: 'bold', fontSize: '10' } : undefined}
          onClick={() => {
            setSelectedMarker(marker);
            marker.onClick?.();
          }}
        />
      ))}

      {selectedMarker && (
        <InfoWindow
          position={selectedMarker.position}
          onCloseClick={() => setSelectedMarker(null)}
        >
          <div style={{ padding: '4px', minWidth: '150px' }}>
            <strong style={{ fontSize: '12px' }}>{selectedMarker.label || `Marker #${selectedMarker.id}`}</strong>
          </div>
        </InfoWindow>
      )}
    </GoogleMap>
  );
};

export default GoogleMapComponent;