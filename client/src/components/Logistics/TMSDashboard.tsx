import React, { useState, useEffect, useCallback, useRef } from 'react';
import { api, extractRows } from '../../services/api';
import {
  Box, Paper, Typography, Button, IconButton, Tooltip, Card, CardContent, Divider, Avatar, Badge,
  Fab, CircularProgress, Modal, TextField, MenuItem, Chip, Tabs, Tab, LinearProgress, Stepper, Step, StepLabel, Checkbox, FormControlLabel, Switch
} from '@mui/material';
import { GoogleMap, Marker, Polyline, Polygon, DrawingManager } from '@react-google-maps/api';
import { useGoogleMapsLoader } from '../../hooks/useGoogleMapsLoader';
import {
  LocalShipping as TruckIcon, Person as DriverIcon, Navigation as RouteIcon,
  Add as AddIcon, AutoGraph as OptimizeIcon, LocationOn as PinIcon,
  Close as CloseIcon, Edit as EditIcon, ListAlt as ListIcon,
  Download as DownloadIcon, CheckCircle as CheckCircleIcon,
  AccessTime as PendingIcon, LocalShipping as TransitIcon, Delete as DeleteIcon,
  BarChart as KpiIcon, CalendarToday as CalendarIcon,
  FilterList as FilterIcon, Polyline as PolylineIcon,
  Layers as LayersIcon, DragIndicator as DragIcon,
  Assignment as OrdersIcon, Map as MapIcon
} from '@mui/icons-material';
import { useToast } from '../Toast';
import PrintableRoute from './PrintableRoute';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import type { DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, verticalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { repartirOrdenesEnFlota } from './motorReparto';
import type { RepartoOrder, RepartoVehicle, RepartoRoute } from './motorReparto';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { polygon, point } from '@turf/helpers';

const mapContainerStyle = { width: '100%', height: '100%' };
const defaultCenter = { lat: -34.6037, lng: -58.3816 };

const ROUTE_COLORS = [
  '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899',
  '#06b6d4', '#f97316', '#14b8a6', '#6366f1', '#d946ef',
  '#22c55e', '#eab308', '#a855f7', '#64748b', '#0ea5e9',
  '#84cc16', '#fb7185', '#2dd4bf', '#7c3aed', '#ef4444'
];

const ROUTE_POLYLINE_OPTS = { strokeColor: '#3b82f6', strokeWeight: 5, strokeOpacity: 0.8 };

const createMapMarker = (color: string, label?: string, size: number = 32) => {
  const hasLabel = !!label && label.length > 0;
  const w = size + 16; const h = size + 24;
  const cx = w / 2; const cy = h / 2; const r = size / 2;
  const fsize = Math.max(10, size * 0.35);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" stroke="white" stroke-width="3"/>
    ${hasLabel ? `<text x="${cx}" y="${cy + fsize * 0.35}" font-family="Arial,sans-serif" font-size="${fsize}" font-weight="900" fill="white" text-anchor="middle">${label}</text>` : ''}
  </svg>`;
  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: { width: w, height: h } as any,
    anchor: { x: cx, y: cy } as any
  };
};

const isValidCoord = (lat: any, lng: any): boolean => (
  lat != null && lng != null && !isNaN(lat) && !isNaN(lng) && isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
);

const containerSx = { width: '100%', height: '100%', bgcolor: '#f8fafc', color: '#1e293b', overflow: 'hidden' };
const widgetSx = { bgcolor: 'white', borderRadius: '8px', border: '1px solid #e2e8f0', p: 1, boxShadow: '0 1px 3px rgba(0,0,0,0.04)' };

function SortableStop({ stop, color }: { stop: any; color: string }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: stop.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };
  return (
    <Box ref={setNodeRef} style={style} {...attributes} {...listeners}
      sx={{ display: 'flex', alignItems: 'center', gap: 1, p: 1.5, bgcolor: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0', cursor: 'grab', '&:hover': { borderColor: color } }}>
      <DragIcon sx={{ fontSize: 14, color: '#94a3b8', flexShrink: 0 }} />
      <Box sx={{ width: 22, height: 22, borderRadius: '50%', bgcolor: color, color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: 10, flexShrink: 0 }}>
        {stop.sequence_order || stop.index || '?'}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="caption" sx={{ fontWeight: 800, display: 'block', lineHeight: 1.2 }}>{stop.customer_name || stop.customer || 'Cliente'}</Typography>
        <Typography variant="caption" sx={{ color: '#94a3b8', fontSize: 10 }}>{stop.customer_address || ''}</Typography>
      </Box>
    </Box>
  );
}

const TMSDashboard: React.FC = () => {
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [pedidos, setPedidos] = useState<any[]>([]);
  const [selectedPedidos, setSelectedPedidos] = useState<number[]>([]);
  const [optimizedRoute, setOptimizedRoute] = useState<any[]>([]);
  const [waypointOrder, setWaypointOrder] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'planner' | 'routes'>('planner');
  const [routeFilter, setRouteFilter] = useState<'activas' | 'proceso' | 'historial'>('activas');
  const [plannedRoutes, setPlannedRoutes] = useState<any[]>([]);
  const [companyLocation, setCompanyLocation] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [showFleetDrawer, setShowFleetDrawer] = useState(false);
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [newPlanning, setNewPlanning] = useState({ vehicleId: '', driverId: '', departureDate: new Date().toISOString().slice(0, 16), requireFiscalDocs: false });
  const [fleetFormData, setFleetFormData] = useState<any>({ id: null, type: 'vehicle', plate: '', model: '', brand: '', name: '', license: '', trailer: '', trailer_plate: '', max_weight_kg: 0, max_volume_m3: 0, username: '', password: '' });
  const [selectedRouteDetails, setSelectedRouteDetails] = useState<any>(null);
  const [showRouteModal, setShowRouteModal] = useState(false);
  const [printRouteId, setPrintRouteId] = useState<number | null>(null);
  const [loadingRouteDetails, setLoadingRouteDetails] = useState(false);
  const [liveRoutePolyline, setLiveRoutePolyline] = useState<any[]>([]);
  const [mainMapReady, setMainMapReady] = useState(false);
  const [mapLoadFailed, setMapLoadFailed] = useState(false);
  const mainMapRef = useRef<google.maps.Map | null>(null);
  const detailMapRef = useRef<HTMLDivElement | null>(null);
  const detailMapInstRef = useRef<google.maps.Map | null>(null);
  const { showToast } = useToast();

  // QuadMinds-inspired new state
  const [workflowStep, setWorkflowStep] = useState(0);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [tripCount, setTripCount] = useState(1);
  const [useTimeWindows, setUseTimeWindows] = useState(true);
  const [prioritizeDistance, setPrioritizeDistance] = useState(true);
  const [serviceTimeMin, setServiceTimeMin] = useState(10);
  const [maxDriveHours, setMaxDriveHours] = useState(8);
  const [mapFilter, setMapFilter] = useState<'all' | 'pending' | 'assigned' | 'delivery' | 'pickup'>('all');
  const [showDrawingTools, setShowDrawingTools] = useState(false);
  const [drawnPolygon, setDrawnPolygon] = useState<any[]>([]);
  const [bottomTab, setBottomTab] = useState<'fleet' | 'orders'>('fleet');
  const [pedidoSearch, setPedidoSearch] = useState('');
  const [workflowComplete, setWorkflowComplete] = useState(false);

  // Fleet cards state for drag-and-drop (simulated)
  const [fleetRoutes, setFleetRoutes] = useState<any[]>([]);
  const [orderSequenceMap, setOrderSequenceMap] = useState<Map<number, number>>(new Map());

  // Zone state
  const [zones, setZones] = useState<any[]>([]);
  const [showZoneModal, setShowZoneModal] = useState(false);
  const [zoneForm, setZoneForm] = useState<any>({ id: null, name: '', color: '#3b82f6', vehicle_id: '', driver_id: '', polygon: null });
  const [drawingZoneMode, setDrawingZoneMode] = useState(false);
  const [selectedZoneId, setSelectedZoneId] = useState<number | null>(null);

  // QuadMinds 4-state markers
  const [temporalSelectedPedidos, setTemporalSelectedPedidos] = useState<number[]>([]);
  const [attenuatedVehicleId, setAttenuatedVehicleId] = useState<number | null>(null);
  const [showZonesOverlay, setShowZonesOverlay] = useState(true);
  const [distributedRoutes, setDistributedRoutes] = useState<RepartoRoute[]>([]);
  const [osrmRouteGeometry, setOsrmRouteGeometry] = useState<any[]>([]);

  const { isLoaded: isMapLoaded, loadError: mapLoadError } = useGoogleMapsLoader(['geometry', 'drawing']);

  const dndSensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

  const onMainMapLoad = useCallback((map: google.maps.Map) => { mainMapRef.current = map; setMainMapReady(true); setMapLoadFailed(false); }, []);
  const onMainMapUnmount = useCallback(() => { mainMapRef.current = null; setMainMapReady(false); }, []);

  // Detect map load failure: if script loaded but map never becomes ready
  useEffect(() => {
    if (isMapLoaded && !mainMapReady) {
      const timer = setTimeout(() => {
        if (!mainMapReady) setMapLoadFailed(true);
      }, 8000);
      return () => clearTimeout(timer);
    }
  }, [isMapLoaded, mainMapReady]);

  // Vanilla Google Maps for detail route modal (bypasses @react-google-maps/api Portal bug)
  useEffect(() => {
    if (!isMapLoaded || !selectedRouteDetails || !detailMapRef.current) return;
    const div = detailMapRef.current;
    const map = new google.maps.Map(div, {
      center: defaultCenter, zoom: 13,
      disableDefaultUI: false, zoomControl: true, mapTypeControl: false,
      streetViewControl: false, fullscreenControl: true,
    });
    detailMapInstRef.current = map;

    const bounds = new google.maps.LatLngBounds();
    if (selectedRouteDetails.items) {
      selectedRouteDetails.items.forEach((item: any) => {
        if (item.order_lat && item.order_lng) bounds.extend({ lat: Number(item.order_lat), lng: Number(item.order_lng) });
      });
    }
    if (selectedRouteDetails.current_lat && selectedRouteDetails.current_lng)
      bounds.extend({ lat: Number(selectedRouteDetails.current_lat), lng: Number(selectedRouteDetails.current_lng) });
    if (!bounds.isEmpty()) {
      setTimeout(() => map.fitBounds(bounds, { top: 50, right: 50, bottom: 50, left: 50, maxZoom: 15 } as any), 300);
    }

    // Route polyline from optimized_path
    if (selectedRouteDetails.optimized_path) {
      try {
        const parsed = JSON.parse(selectedRouteDetails.optimized_path);
        const path = (Array.isArray(parsed) ? parsed : []).map((p: any) => {
          if (Array.isArray(p) && p.length >= 2) {
            const lat = Number(p[0]), lng = Number(p[1]);
            if (isFinite(lat) && isFinite(lng)) return new google.maps.LatLng(lat, lng);
          }
          if (p && typeof p === 'object') {
            const lat = Number(p.lat ?? p.latitude), lng = Number(p.lng ?? p.longitude);
            if (isFinite(lat) && isFinite(lng)) return new google.maps.LatLng(lat, lng);
          }
          return null;
        }).filter(p => p !== null);
        if (path.length >= 2) new google.maps.Polyline({ path, strokeColor: '#3b82f6', strokeWeight: 4, map });
      } catch { /* ignore parse error */ }
    }

    // Live route polyline
    if (liveRoutePolyline.length > 1) {
      const path = liveRoutePolyline.filter(p => p && isFinite(p.lat) && isFinite(p.lng)).map(p => new google.maps.LatLng(p.lat, p.lng));
      if (path.length >= 2) new google.maps.Polyline({ path, strokeColor: '#3b82f6', strokeWeight: 4, map });
    }

    // Stop markers
    selectedRouteDetails.items?.forEach((item: any) => {
      if (!item.order_lat || !item.order_lng) return;
      const color = item.status === 'completed' ? '#10b981' : (item.status === 'failed' ? '#ef4444' : '#94a3b8');
      new google.maps.Marker({ position: { lat: Number(item.order_lat), lng: Number(item.order_lng) }, map, icon: createMapMarker(color, String(item.sequence_order)) as any });
    });

    // Origin marker
    if (selectedRouteDetails.current_lat && selectedRouteDetails.current_lng)
      new google.maps.Marker({ position: { lat: Number(selectedRouteDetails.current_lat), lng: Number(selectedRouteDetails.current_lng) }, map, icon: createMapMarker('#0f172a') as any });

    return () => { google.maps.event.clearInstanceListeners(map); detailMapInstRef.current = null; };
  }, [isMapLoaded, selectedRouteDetails, liveRoutePolyline]);

  // KPI computed values
  const selectedVehicle = vehicles.find(v => v.id === Number(newPlanning.vehicleId));
  const totalSelectedWeight = pedidos.filter(p => selectedPedidos.includes(p.id)).reduce((s, p) => s + Number(p.total_weight_kg || 0), 0);
  const totalSelectedVolume = pedidos.filter(p => selectedPedidos.includes(p.id)).reduce((s, p) => s + Number(p.total_volume_m3 || 0), 0);
  const fleetVehicle = selectedVehicle || vehicles[0] || null;
  const fleetCapacityPct = fleetVehicle && Number(fleetVehicle.max_weight_kg) > 0
    ? Math.min(100, Math.round((totalSelectedWeight / Number(fleetVehicle.max_weight_kg)) * 100)) : 0;
  const fleetVolumePct = fleetVehicle && Number(fleetVehicle.max_volume_m3) > 0
    ? Math.min(100, Math.round((totalSelectedVolume / Number(fleetVehicle.max_volume_m3)) * 100)) : 0;

  // Haversine distance (always safe — no google.maps dependency)
  const haversineDist = (lat1: number, lng1: number, lat2: number, lng2: number) => {
    const R = 6371; const dLat = (lat2 - lat1) * Math.PI / 180; const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };
  const totalDistanceKm = optimizedRoute.length > 0
    ? Math.round(optimizedRoute.reduce((s, p, i) => {
        if (i === 0) return 0;
        const prev = optimizedRoute[i - 1];
        const gm = (window as any).google?.maps?.geometry?.spherical;
        const d = gm ? gm.computeDistanceBetween(
          new (window as any).google.maps.LatLng(prev.lat, prev.lng),
          new (window as any).google.maps.LatLng(p.lat, p.lng)
        ) : haversineDist(prev.lat, prev.lng, p.lat, p.lng) * 1000;
        return s + (d || 0);
      }, 0) / 1000)
    : selectedPedidos.length > 1
      ? Math.round(pedidos.filter(p => selectedPedidos.includes(p.id) && p.lat && p.lng).reduce((acc, p, i, arr) => {
          if (i === 0) return 0;
          return acc + haversineDist(arr[i - 1].lat, arr[i - 1].lng, p.lat, p.lng);
        }, 0))
      : 0;
  const totalTimeMin = totalDistanceKm * 1.5 + selectedPedidos.length * serviceTimeMin;

  useEffect(() => {
    const fetchLiveRoute = async () => {
      if (!selectedRouteDetails || !selectedRouteDetails.current_lat || !selectedRouteDetails.current_lng) { setLiveRoutePolyline([]); return; }
      const currentLat = Number(selectedRouteDetails.current_lat), currentLng = Number(selectedRouteDetails.current_lng);
      if (!isFinite(currentLat) || !isFinite(currentLng)) { setLiveRoutePolyline([]); return; }
      const pendingStops = selectedRouteDetails.items?.filter((i: any) => i.status === 'pending') || [];
      const nextStop = pendingStops.length > 0 ? pendingStops[0] : null;
      if (!nextStop || !nextStop.order_lat || !nextStop.order_lng) { setLiveRoutePolyline([]); return; }
      const destLat = Number(nextStop.order_lat), destLng = Number(nextStop.order_lng);
      if (!isFinite(destLat) || !isFinite(destLng)) { setLiveRoutePolyline([]); return; }
      try {
        const res = await api.get('/logistics/directions', {
          params: { origin: `${currentLat},${currentLng}`, destination: `${destLat},${destLng}` }
        });
        if (res.data.routes && res.data.routes.length > 0) {
          const gm = (window as any).google?.maps?.geometry?.encoding;
          if (gm) {
            const points = gm.decodePath(res.data.routes[0].overview_polyline.points);
            setLiveRoutePolyline(points.map((p: any) => ({ lat: p.lat(), lng: p.lng() })).filter((pt: any) => isFinite(pt.lat) && isFinite(pt.lng)));
          }
        }
      } catch (e) { }
    };
    fetchLiveRoute();
  }, [selectedRouteDetails?.current_lat, selectedRouteDetails?.current_lng, selectedRouteDetails?.items]);

  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (showRouteModal && selectedRouteDetails?.status === 'in_transit') {
      interval = setInterval(async () => {
        try { const res = await api.get(`/logistics/routes/${selectedRouteDetails.id}`); setSelectedRouteDetails(res.data); } catch (e) { }
      }, 10000);
    }
    return () => clearInterval(interval);
  }, [showRouteModal, selectedRouteDetails?.id, selectedRouteDetails?.status]);

  const loadData = async () => {
    try {
      const [vRes, dRes, pRes, routesRes, companyRes, zRes] = await Promise.all([
        api.get('/logistics/vehicles'), api.get('/logistics/drivers'),
        api.get('/sales-orders?status=confirmed,picked,invoiced&unplanned=true'),
        api.get('/logistics/routes'), api.get('/logistics/company-location'),
        api.get('/logistics/zones')
      ]);
      setVehicles(vRes.data); setDrivers(dRes.data); setPlannedRoutes(routesRes.data); setCompanyLocation(companyRes.data);
      setZones(zRes.data || []);
      const realOrders = await Promise.all(extractRows(pRes.data).map(async (o: any) => {
        let lat: number | null = o.latitud ? Number(o.latitud) : null, lng: number | null = o.longitud ? Number(o.longitud) : null;
        const isLatValid = isFinite(lat as number) && Math.abs(lat as number) <= 90, isLngValid = isFinite(lng as number) && Math.abs(lng as number) <= 180;
        if (!isLatValid || !isLngValid) { lat = null; lng = null; }
        return {
          id: o.id, customer: o.customer_name, address: o.customer_address || '', lat, lng,
          status: o.status, hasCoords: isLatValid && isLngValid, geocodeFailed: !isLatValid || !isLngValid,
          total: o.total, total_weight_kg: o.total_weight_kg, total_volume_m3: o.total_volume_m3
        };
      }));
      // Zone auto-tagging: assign zone_id to each order if inside a saved polygon
      const zResData = zRes.data || [];
      const zoneAutoTagged = realOrders.map(o => {
        if (!o.hasCoords) return o;
        let matchedZoneId = null;
        for (const z of zResData) {
          if (!z.polygon_geojson) continue;
          try {
            const parsed = JSON.parse(z.polygon_geojson);
            const turfPolygon = polygon(parsed.coordinates);
            const turfPoint = point([Number(o.lng), Number(o.lat)]);
            if (booleanPointInPolygon(turfPoint, turfPolygon)) {
              matchedZoneId = z.id;
              break;
            }
          } catch { }
        }
        return { ...o, zone_id: matchedZoneId };
      });
      setPedidos(zoneAutoTagged);
      setFleetRoutes(vehicles.map(v => ({
        vehicleId: v.id, plate: v.plate, model: v.model, max_weight_kg: v.max_weight_kg,
        max_volume_m3: v.max_volume_m3, driverName: '', stops: [], color: ROUTE_COLORS[Math.floor(Math.random() * ROUTE_COLORS.length)]
      })));
    } catch (e) { showToast('Error cargando datos de TMS', 'error'); }
  };

  const handleOpenRouteDetails = async (routeId: number) => {
    setLoadingRouteDetails(true); setShowRouteModal(true); setSelectedRouteDetails(null); setLiveRoutePolyline([]);
    try { const res = await api.get(`/logistics/routes/${routeId}`); setSelectedRouteDetails(res.data); }
    catch (e) { showToast('Error al cargar detalle de ruta', 'error'); setShowRouteModal(false); }
    finally { setLoadingRouteDetails(false); }
  };

  const handleGenerateAFIP = async (routeId: number) => {
    if (!window.confirm('¿Desea generar el Remito Electrónico Oficial en AFIP para esta ruta?')) return;
    try {
      await api.post(`/logistics/routes/${routeId}/afip-remito`);
      showToast('Remito AFIP generado con éxito', 'success'); loadData();
      if (selectedRouteDetails?.id === routeId) handleOpenRouteDetails(routeId);
    } catch (e: any) { showToast(e.response?.data?.error || 'Error conectando con AFIP', 'error'); }
  };

  const handleOptimize = async () => {
    const selectedWithCoords = selectedPedidos.filter(id => { const p = pedidos.find(ped => ped.id === id); return p && p.hasCoords; });
    if (selectedWithCoords.length < 2) { showToast('Seleccione al menos 2 pedidos con coordenadas GPS válidas', 'warning'); return; }
    setLoading(true);
    try {
      const selectedPoints = pedidos.filter(p => selectedWithCoords.includes(p.id));
      const originPoint = (companyLocation?.latitud && companyLocation?.longitud)
        ? { lat: Number(companyLocation.latitud), lng: Number(companyLocation.longitud) }
        : { lat: -34.6037, lng: -58.3816 };
      const res = await api.post('/logistics/optimize-preview', {
        points: [originPoint, ...selectedPoints.map(p => ({ lat: p.lat, lng: p.lng }))]
      });
      if (res.data && res.data.geometry) {
        const geom = res.data.geometry.map((p: any) => ({ lat: p[1], lng: p[0] }));
        setOptimizedRoute(geom);
        setOsrmRouteGeometry(geom);
        setWaypointOrder(res.data.waypoints);
        // Build pedidoId→sequence map from OSRM waypoints (waypoint_index maps to original input array)
        const seqMap = new Map<number, number>();
        res.data.waypoints.forEach((w: any, idx: number) => {
          if (idx === 0) return; // skip origin (first waypoint)
          const origIdx = w.waypoint_index;
          if (origIdx > 0 && origIdx - 1 < selectedWithCoords.length) {
            seqMap.set(selectedWithCoords[origIdx - 1], idx);
          }
        });
        setOrderSequenceMap(seqMap);
        showToast(`Ruta optimizada con ${selectedWithCoords.length} paradas`, 'success');
      } else showToast('No se pudo encontrar una ruta válida', 'error');
    } catch (e) { showToast('Error en la optimización de ruta', 'error'); }
    finally { setLoading(false); }
  };

  const handleRepartirEnFlota = () => {
    const selectedWithCoords = selectedPedidos.filter(id => {
      const p = pedidos.find(ped => ped.id === id);
      return p && p.hasCoords;
    });
    if (selectedWithCoords.length < 2) { showToast('Seleccione al menos 2 pedidos con GPS', 'warning'); return; }
    if (vehicles.length === 0) { showToast('No hay vehículos disponibles en la flota', 'warning'); return; }

    const ordenes: RepartoOrder[] = pedidos
      .filter(p => selectedWithCoords.includes(p.id))
      .map(p => ({
        id: p.id, lat: p.lat, lng: p.lng,
        total_weight_kg: Number(p.total_weight_kg || 0),
        total_volume_m3: Number(p.total_volume_m3 || 0),
        customer: p.customer, address: p.address
      }));

    const vehiculos: RepartoVehicle[] = vehicles.map(v => ({
      id: v.id, plate: v.plate, model: v.model,
      max_weight_kg: Number(v.max_weight_kg || 0),
      max_volume_m3: Number(v.max_volume_m3 || 0)
    }));

    const originPt = companyLocation?.latitud && companyLocation?.longitud
      ? { lat: Number(companyLocation.latitud), lng: Number(companyLocation.longitud) }
      : { lat: -34.6037, lng: -58.3816 };

    const rutas = repartirOrdenesEnFlota(ordenes, vehiculos, originPt, ROUTE_COLORS);
    setDistributedRoutes(rutas);

    // Build per-vehicle fleetRoutes state for bottom panel
    const newFleetRoutes = rutas.map(r => ({
      vehicleId: r.vehicleId, plate: r.vehiclePlate, model: r.vehicleModel,
      max_weight_kg: r.max_weight_kg, max_volume_m3: r.max_volume_m3,
      driverName: '', stops: r.stops.map((s, idx) => ({ ...s, sequence_order: idx + 1, id: s.id })),
      color: r.color
    }));
    setFleetRoutes(newFleetRoutes);

    // Build orderSequenceMap for marker labels
    const seqMap = new Map<number, number>();
    rutas.forEach(r => {
      r.stops.forEach((s, idx) => seqMap.set(s.id, idx + 1));
    });
    setOrderSequenceMap(seqMap);

    showToast(`Órdenes repartidas en ${rutas.length} rutas`, 'success');
  };

  const handleVehicleFocus = (vehicleId: number | null) => {
    setAttenuatedVehicleId(attenuatedVehicleId === vehicleId ? null : vehicleId);
  };

  const handleCreateRoute = async () => {
    if (!newPlanning.vehicleId || !newPlanning.driverId) { showToast('Debe seleccionar Vehículo y Chofer', 'warning'); return; }
    try {
      await api.post('/logistics/routes', {
        vehicle_id: newPlanning.vehicleId, driver_id: newPlanning.driverId,
        departure_date: newPlanning.departureDate,
        items: selectedPedidos.map((id, index) => ({ sale_order_id: id, sequence_order: index + 1 })),
        optimized_path: JSON.stringify(osrmRouteGeometry.length > 0 ? osrmRouteGeometry : optimizedRoute), require_fiscal_docs: newPlanning.requireFiscalDocs
      });
      showToast('¡Hoja de Ruta Planificada con Éxito!', 'success');
      setShowPlanModal(false); setSelectedPedidos([]); setOptimizedRoute([]); setWaypointOrder([]); setOrderSequenceMap(new Map()); loadData();
      setWorkflowComplete(true);
      setWorkflowStep(0);
    } catch (e: any) { showToast(e.response?.data?.error || 'Error al planificar la ruta', 'error'); }
  };

  const handleSaveFleet = async () => {
    const baseEndpoint = fleetFormData.type === 'vehicle' ? '/logistics/vehicles' : '/logistics/drivers';
    const payload = fleetFormData.type === 'vehicle'
      ? { plate: fleetFormData.plate, model: fleetFormData.model, brand: fleetFormData.brand || 'Genérico', trailer: fleetFormData.trailer, trailer_plate: fleetFormData.trailer_plate, max_weight_kg: fleetFormData.max_weight_kg, max_volume_m3: fleetFormData.max_volume_m3 }
      : { name: fleetFormData.name, license_number: fleetFormData.license, username: fleetFormData.username, password: fleetFormData.password };
    try {
      if (fleetFormData.id) await api.put(`${baseEndpoint}/${fleetFormData.id}`, payload);
      else await api.post(baseEndpoint, payload);
      showToast('Registro guardado', 'success');
      setFleetFormData({ id: null, type: fleetFormData.type, plate: '', model: '', brand: '', name: '', license: '', trailer: '', trailer_plate: '', max_weight_kg: 0, max_volume_m3: 0, username: '', password: '' });
      loadData();
    } catch (e) { showToast('Error al guardar registro', 'error'); }
  };

  const handleEditVehicle = (v: any) => setFleetFormData({ id: v.id, type: 'vehicle', plate: v.plate, model: v.model, brand: v.brand, name: '', license: '', trailer: v.trailer || '', trailer_plate: v.trailer_plate || '', max_weight_kg: Number(v.max_weight_kg) || 0, max_volume_m3: Number(v.max_volume_m3) || 0, username: '', password: '' });
  const handleEditDriver = (d: any) => setFleetFormData({ id: d.id, type: 'driver', plate: '', model: '', brand: '', name: d.name, license: d.license_number || '', trailer: '', trailer_plate: '', max_weight_kg: 0, max_volume_m3: 0, username: d.username || '', password: '' });

  const handleDeleteRoute = async (routeId: number) => {
    if (!window.confirm('¿Está seguro de que desea eliminar esta hoja de ruta?')) return;
    try { await api.delete(`/logistics/routes/${routeId}`); showToast('Hoja de Ruta eliminada.', 'success'); loadData(); }
    catch (e: any) { showToast(e.response?.data?.error || 'Error al eliminar', 'error'); }
  };

  // Zone handlers
  const handleSaveZone = async () => {
    if (!zoneForm.name) { showToast('Nombre de zona requerido.', 'warning'); return; }
    try {
      const polygonData = zoneForm.polygon ? zoneForm.polygon : undefined;
      const payload = { name: zoneForm.name, color: zoneForm.color, polygon_geojson: polygonData ? JSON.stringify({ type: 'Polygon', coordinates: [polygonData.map((p: any) => [p.lng, p.lat])] }) : undefined, vehicle_id: zoneForm.vehicle_id || null, driver_id: zoneForm.driver_id || null };
      if (zoneForm.id) {
        await api.put(`/logistics/zones/${zoneForm.id}`, payload);
      } else {
        await api.post('/logistics/zones', payload);
      }
      showToast(zoneForm.id ? 'Zona actualizada.' : 'Zona creada.', 'success');
      setShowZoneModal(false);
      setZoneForm({ id: null, name: '', color: '#3b82f6', vehicle_id: '', driver_id: '', polygon: null });
      loadData();
    } catch (e: any) { showToast(e.response?.data?.error || 'Error al guardar zona', 'error'); }
  };

  const handleDeleteZone = async (zoneId: number) => {
    if (!window.confirm('¿Eliminar esta zona?')) return;
    try { await api.delete(`/logistics/zones/${zoneId}`); showToast('Zona eliminada.', 'success'); loadData(); }
    catch (e: any) { showToast(e.response?.data?.error || 'Error', 'error'); }
  };

  const handleOptimizeZone = async (zoneId: number) => {
    setLoading(true);
    try {
      const res = await api.post(`/logistics/optimize-zone/${zoneId}`);
      if (res.data?.geometry?.length > 0) {
        const geom = res.data.geometry.map((p: any) => ({ lat: p[1], lng: p[0] }));
        setOptimizedRoute(geom);
        setOsrmRouteGeometry(geom);
        setSelectedPedidos(res.data.order_ids || []);
        showToast(`Zona "${res.data.zone_name}" optimizada (${res.data.total_orders} paradas)`, 'success');
      } else showToast('No se pudo optimizar esta zona.', 'error');
    } catch (e: any) { showToast(e.response?.data?.error || 'Error al optimizar zona', 'error'); }
    finally { setLoading(false); }
  };

  const handleDndEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      // Simulated reorder within fleetRoutes stops
    }
  };

  // Filter pedidos
  const filteredPedidos = pedidos.filter(p => {
    if (mapFilter === 'pending') return !selectedPedidos.includes(p.id);
    if (mapFilter === 'assigned') return selectedPedidos.includes(p.id);
    if (mapFilter === 'delivery') return true;
    if (mapFilter === 'pickup') return false;
    return true;
  });
  // Apply zone filter
  const zoneFilteredPedidos = selectedZoneId
    ? filteredPedidos.filter(p => zones.find(z => z.id === selectedZoneId)?.vehicle_id || true)
    : filteredPedidos;

  const searchedPedidos = filteredPedidos.filter(p =>
    !pedidoSearch || p.customer?.toLowerCase().includes(pedidoSearch.toLowerCase()) || p.address?.toLowerCase().includes(pedidoSearch.toLowerCase())
  );

  const filteredPlannedRoutes = plannedRoutes.filter(route => {
    if (routeFilter === 'activas') return ['draft', 'optimized'].includes(route.status);
    if (routeFilter === 'proceso') return route.status === 'in_transit';
    return ['completed', 'failed'].includes(route.status);
  });

  return (
    <Box sx={{ height: '100vh', display: 'flex', flexDirection: 'column', bgcolor: '#f8fafc' }}>
      {/* HEADER */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', px: 2, py: 0.5, bgcolor: 'white', borderBottom: '1px solid #e2e8f0', flexShrink: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Box sx={{ lineHeight: 1 }}>
            <Typography variant="body1" sx={{ fontWeight: 900, color: '#0f172a', fontSize: 11, lineHeight: 1 }}>TMS INTELIGENTE</Typography>
            <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, fontSize: 8 }}>Planificador y Optimización de Rutas</Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 0.3, bgcolor: '#f1f5f9', p: 0.2, borderRadius: '8px' }}>
            <Button size="small" variant={activeTab === 'planner' ? 'contained' : 'text'}
              onClick={() => setActiveTab('planner')}
              sx={{ borderRadius: '6px', fontWeight: 800, px: 1, fontSize: 8, minWidth: 0, height: 18, lineHeight: 1, color: activeTab === 'planner' ? 'white' : '#64748b', bgcolor: activeTab === 'planner' ? '#0f172a' : 'transparent' }}>
              PLANIFICADOR
            </Button>
            <Button size="small" variant={activeTab === 'routes' ? 'contained' : 'text'}
              onClick={() => setActiveTab('routes')}
              sx={{ borderRadius: '6px', fontWeight: 800, px: 1, fontSize: 8, minWidth: 0, height: 18, lineHeight: 1, color: activeTab === 'routes' ? 'white' : '#64748b', bgcolor: activeTab === 'routes' ? '#0f172a' : 'transparent' }}>
              HOJAS DE RUTA
            </Button>
          </Box>
        </Box>
        <Box sx={{ display: 'flex', gap: 0.5 }}>
          <Button variant="outlined" size="small" startIcon={<LayersIcon />} onClick={() => setShowZoneModal(true)}
            sx={{ borderRadius: '6px', fontWeight: 700, borderColor: '#e2e8f0', color: '#475569', fontSize: 8, height: 18, minWidth: 0, px: 1, '& .MuiButton-startIcon': { mr: 0.2 } }}>
            ZONAS
          </Button>
          <Button variant="outlined" size="small" startIcon={<TruckIcon />} onClick={() => setShowFleetDrawer(true)}
            sx={{ borderRadius: '6px', fontWeight: 700, borderColor: '#e2e8f0', color: '#475569', fontSize: 8, height: 18, minWidth: 0, px: 1, '& .MuiButton-startIcon': { mr: 0.2 } }}>
            FLOTA
          </Button>
          <Button variant="contained" size="small" disabled={loading || selectedPedidos.filter(id => { const p = pedidos.find(ped => ped.id === id); return p && p.hasCoords; }).length < 2}
            startIcon={loading ? <CircularProgress size={10} color="inherit" /> : <OptimizeIcon />} onClick={handleOptimize}
            sx={{ borderRadius: '6px', fontWeight: 700, bgcolor: '#3b82f6', fontSize: 8, height: 18, minWidth: 0, px: 1, '& .MuiButton-startIcon': { mr: 0.2 } }}>
            {loading ? 'OPT...' : 'OPTIMIZAR'}
          </Button>
        </Box>
      </Box>

      {activeTab === 'planner' ? (
        <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {/* KPI WIDGETS BAR */}
          <Box sx={{ display: 'flex', gap: 0.8, px: 2, py: 0.8, flexShrink: 0, bgcolor: 'white', borderBottom: '1px solid #e2e8f0' }}>
            <Paper sx={{ ...widgetSx, flex: 1, display: 'flex', alignItems: 'center', gap: 1, p: 0.8 }}>
              <Box sx={{ position: 'relative', width: 24, height: 24 }}>
                <CircularProgress variant="determinate" value={100} size={24} thickness={6} sx={{ color: '#e2e8f0', position: 'absolute' }} />
                <CircularProgress variant="determinate" value={fleetCapacityPct} size={24} thickness={6} sx={{ color: fleetCapacityPct > 90 ? '#ef4444' : '#3b82f6', position: 'absolute' }} />
                <Box sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Typography variant="caption" sx={{ fontWeight: 900, fontSize: 7 }}>{fleetCapacityPct}%</Typography>
                </Box>
              </Box>
              <Box sx={{ lineHeight: 1 }}><Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, fontSize: 8, display: 'block' }}>CAPACIDAD FLOTA</Typography><Typography variant="caption" sx={{ fontWeight: 900, fontSize: 9 }}>{fleetVehicle ? `${fleetVehicle.plate || 'Veh'}: ${fleetCapacityPct}%` : 'Sin veh'}</Typography></Box>
            </Paper>
            <Paper sx={{ ...widgetSx, flex: 1, display: 'flex', alignItems: 'center', gap: 1, p: 0.8 }}>
              <Box sx={{ width: 24, height: 24, borderRadius: '6px', bgcolor: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <OrdersIcon sx={{ color: '#3b82f6', fontSize: 13 }} />
              </Box>
              <Box sx={{ lineHeight: 1 }}><Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, fontSize: 8, display: 'block' }}>ÓRDENES ASIGNADAS</Typography><Typography variant="caption" sx={{ fontWeight: 900, fontSize: 9 }}>{selectedPedidos.length} / {pedidos.length}</Typography></Box>
            </Paper>
            <Paper sx={{ ...widgetSx, flex: 1, display: 'flex', alignItems: 'center', gap: 1, p: 0.8 }}>
              <Box sx={{ width: 24, height: 24, borderRadius: '6px', bgcolor: '#f0fdf4', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <PolylineIcon sx={{ color: '#10b981', fontSize: 13 }} />
              </Box>
              <Box sx={{ lineHeight: 1 }}><Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, fontSize: 8, display: 'block' }}>DISTANCIA TOTAL</Typography><Typography variant="caption" sx={{ fontWeight: 900, fontSize: 9 }}>{totalDistanceKm} km</Typography></Box>
            </Paper>
            <Paper sx={{ ...widgetSx, flex: 1, display: 'flex', alignItems: 'center', gap: 1, p: 0.8 }}>
              <Box sx={{ width: 24, height: 24, borderRadius: '6px', bgcolor: '#fefce8', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <CalendarIcon sx={{ color: '#eab308', fontSize: 13 }} />
              </Box>
              <Box sx={{ lineHeight: 1 }}><Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, fontSize: 8, display: 'block' }}>TIEMPO ESTIMADO</Typography><Typography variant="caption" sx={{ fontWeight: 900, fontSize: 9 }}>{Math.floor(totalTimeMin / 60)}h {totalTimeMin % 60}m</Typography></Box>
            </Paper>
          </Box>

          {/* MAIN CONTENT: SIDEBAR + MAP + BOTTOM PANEL */}
          <Box sx={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
            {/* 3-STEP SIDEBAR */}
            <Box sx={{ width: 180, flexShrink: 0, bgcolor: 'white', borderRight: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              <Box sx={{ p: 1, borderBottom: '1px solid #e2e8f0', bgcolor: '#fafafa' }}>
                <Typography variant="caption" sx={{ fontWeight: 900, color: '#0f172a', fontSize: 8, letterSpacing: '0.3px' }}>WORKFLOW</Typography>
              </Box>
              {workflowComplete ? (
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', p: 2, gap: 1 }}>
                  <Box sx={{ width: 36, height: 36, borderRadius: '50%', bgcolor: '#d1fae5', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <CheckCircleIcon sx={{ fontSize: 20, color: '#10b981' }} />
                  </Box>
                  <Typography variant="caption" sx={{ fontWeight: 900, color: '#065f46', textAlign: 'center', fontSize: 9 }}>¡Plan Publicado!</Typography>
                  <Typography variant="caption" sx={{ color: '#64748b', textAlign: 'center', fontSize: 8 }}>Hoja de ruta creada.</Typography>
                  <Button size="small" variant="contained" onClick={() => {
                    setWorkflowComplete(false); setWorkflowStep(0);
                    setSelectedPedidos([]); setOptimizedRoute([]); setWaypointOrder([]); setOrderSequenceMap(new Map());
                    setTemporalSelectedPedidos([]); setDistributedRoutes([]); setAttenuatedVehicleId(null); setOsrmRouteGeometry([]);
                    setFleetRoutes(vehicles.map(v => ({
                      vehicleId: v.id, plate: v.plate, model: v.model, max_weight_kg: v.max_weight_kg,
                      max_volume_m3: v.max_volume_m3, driverName: '', stops: [], color: ROUTE_COLORS[Math.floor(Math.random() * ROUTE_COLORS.length)]
                    })));
                  }} sx={{ borderRadius: '6px', fontWeight: 700, bgcolor: '#0f172a', fontSize: 8, height: 20 }}>
                    NUEVA PLANIFICACIÓN
                  </Button>
                </Box>
              ) : (
              <Stepper activeStep={workflowStep} orientation="vertical" sx={{ flex: 1, overflow: 'auto', px: 1, py: 0.8, '& .MuiStepLabel-label': { fontWeight: 800, fontSize: 9 }, '& .MuiStepLabel-iconContainer': { pr: 0.5 }, '& .MuiSvgIcon-root': { fontSize: 16 } }}>
                {/* Step 1 */}
                <Step>
                  <StepLabel onClick={() => setWorkflowStep(0)} sx={{ cursor: 'pointer' }}>Inicio</StepLabel>
                  {workflowStep === 0 && (
                    <Box sx={{ px: 0.5, pb: 1 }}>
                      <TextField size="small" type="date" label="Fecha" fullWidth slotProps={{ inputLabel: { shrink: true } }}
                        value={selectedDate} onChange={e => setSelectedDate(e.target.value)} sx={{ mb: 0.8, '& .MuiInputBase-root': { borderRadius: '8px', fontSize: 10, height: 26 } }} />
                      <TextField size="small" type="number" label="Salidas" fullWidth
                        value={tripCount} onChange={e => setTripCount(Math.max(1, Number(e.target.value)))}
                        sx={{ '& .MuiInputBase-root': { borderRadius: '8px', fontSize: 10, height: 26 } }} />
                      <Button size="small" variant="contained" onClick={() => setWorkflowStep(1)} sx={{ mt: 1, borderRadius: '6px', fontWeight: 700, bgcolor: '#0f172a', width: '100%', fontSize: 8, height: 20 }}>
                        CONTINUAR
                      </Button>
                    </Box>
                  )}
                </Step>
                {/* Step 2 */}
                <Step>
                  <StepLabel onClick={() => setWorkflowStep(1)} sx={{ cursor: 'pointer' }}>Órdenes</StepLabel>
                  {workflowStep === 1 && (
                    <Box sx={{ px: 0.5, pb: 1 }}>
                      <TextField size="small" placeholder="Buscar..." fullWidth value={pedidoSearch}
                        onChange={e => setPedidoSearch(e.target.value)}
                        sx={{ mb: 0.5, '& .MuiInputBase-root': { borderRadius: '8px', fontSize: 9, height: 22 } }} />
                      <Box sx={{ maxHeight: 100, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 0.3 }}>
                        {searchedPedidos.slice(0, 8).map(p => (
                          <Box key={p.id} onClick={() => {
                            if (selectedPedidos.includes(p.id)) setSelectedPedidos(selectedPedidos.filter(id => id !== p.id));
                            else setSelectedPedidos([...selectedPedidos, p.id]);
                          }} sx={{
                            display: 'flex', alignItems: 'center', gap: 0.5, p: 0.5, borderRadius: '6px', cursor: 'pointer',
                            border: '1px solid', borderColor: selectedPedidos.includes(p.id) ? '#3b82f6' : '#e2e8f0',
                            bgcolor: selectedPedidos.includes(p.id) ? '#eff6ff' : 'white'
                          }}>
                            <Checkbox size="small" checked={selectedPedidos.includes(p.id)} sx={{ p: 0.2, '& .MuiSvgIcon-root': { fontSize: 12 } }} />
                            <Box sx={{ flex: 1, minWidth: 0 }}>
                              <Typography variant="caption" sx={{ fontWeight: 800, display: 'block', lineHeight: 1, fontSize: 8 }}>{p.customer?.substring(0, 16) || 'Sin cliente'}</Typography>
                              <Typography variant="caption" sx={{ color: '#94a3b8', fontSize: 7, display: 'block' }}>{p.address?.substring(0, 20)}</Typography>
                            </Box>
                            {!p.hasCoords && <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: '#f59e0b' }} />}
                          </Box>
                        ))}
                      </Box>
                      <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5 }}>
                        <Button size="small" variant="outlined" onClick={() => {
                          const withGpsIds = pedidos.filter(p => p.hasCoords).map(p => p.id);
                          setSelectedPedidos([...new Set([...selectedPedidos, ...withGpsIds])]);
                        }} sx={{ borderRadius: '6px', fontWeight: 700, fontSize: 7, flex: 1, borderColor: '#e2e8f0', color: '#475569', height: 18, minWidth: 0 }}>
                          +GPS
                        </Button>
                        <Button size="small" variant="outlined" onClick={() => setSelectedPedidos([])} sx={{ borderRadius: '6px', fontWeight: 700, fontSize: 7, flex: 1, borderColor: '#e2e8f0', color: '#475569', height: 18, minWidth: 0 }}>
                          LIMP
                        </Button>
                      </Box>
                      <Button size="small" variant="contained" onClick={() => setWorkflowStep(2)}
                        sx={{ mt: 0.5, borderRadius: '6px', fontWeight: 700, bgcolor: '#0f172a', width: '100%', fontSize: 8, height: 20 }}>
                        CONTINUAR ({selectedPedidos.length})
                      </Button>
                    </Box>
                  )}
                </Step>
                {/* Step 3 */}
                <Step>
                  <StepLabel onClick={() => setWorkflowStep(2)} sx={{ cursor: 'pointer' }}>Planificar</StepLabel>
                  {workflowStep === 2 && (
                    <Box sx={{ px: 0.5, pb: 1 }}>
                      <FormControlLabel control={<Switch size="small" checked={useTimeWindows} onChange={e => setUseTimeWindows(e.target.checked)} sx={{ '& .MuiSwitch-thumb': { width: 10, height: 10 }, '& .MuiSwitch-track': { width: 18, height: 10 } }} />}
                        label={<Typography variant="caption" sx={{ fontWeight: 700, fontSize: 7 }}>Ventanas horarias</Typography>} sx={{ mb: 0, mx: 0 }} />
                      <FormControlLabel control={<Switch size="small" checked={prioritizeDistance} onChange={e => setPrioritizeDistance(e.target.checked)} sx={{ '& .MuiSwitch-thumb': { width: 10, height: 10 }, '& .MuiSwitch-track': { width: 18, height: 10 } }} />}
                        label={<Typography variant="caption" sx={{ fontWeight: 700, fontSize: 7 }}>{prioritizeDistance ? 'Menor distancia' : 'Menor tiempo'}</Typography>} sx={{ mb: 0, mx: 0 }} />
                      <TextField size="small" type="number" label="Tiempo/parada (min)" fullWidth value={serviceTimeMin}
                        onChange={e => setServiceTimeMin(Math.max(1, Number(e.target.value)))}
                        sx={{ mb: 0.5, '& .MuiInputBase-root': { borderRadius: '8px', fontSize: 9, height: 22 } }} />
                      <TextField size="small" type="number" label="Jornada máx (h)" fullWidth value={maxDriveHours}
                        onChange={e => setMaxDriveHours(Math.max(1, Number(e.target.value)))}
                        sx={{ mb: 0.8, '& .MuiInputBase-root': { borderRadius: '8px', fontSize: 9, height: 22 } }} />
                      <Button variant="contained" fullWidth disabled={loading || selectedPedidos.filter(id => { const p = pedidos.find(ped => ped.id === id); return p && p.hasCoords; }).length < 2}
                        startIcon={loading ? <CircularProgress size={12} color="inherit" /> : <OptimizeIcon />}
                        onClick={handleOptimize}
                        sx={{ borderRadius: '8px', py: 0.8, fontWeight: 900, bgcolor: '#3b82f6', fontSize: 9, height: 24 }}>
                        {loading ? 'OPT...' : 'OPTIMIZAR'}
                      </Button>
                      {/* Repartir en Flota Button — Radial Distribution Algorithm */}
                      <Button variant="outlined" fullWidth disabled={loading || selectedPedidos.filter(id => { const p = pedidos.find(ped => ped.id === id); return p && p.hasCoords; }).length < 2 || vehicles.length === 0}
                        onClick={handleRepartirEnFlota}
                        sx={{ mt: 0.5, borderRadius: '8px', py: 0.8, fontWeight: 900, borderColor: '#8b5cf6', color: '#8b5cf6', fontSize: 8, height: 22 }}>
                        REPARTIR EN FLOTA ({vehicles.length} camiones)
                      </Button>
                      {optimizedRoute.length > 0 && (
                        <Button variant="outlined" fullWidth onClick={() => setShowPlanModal(true)}
                          sx={{ mt: 0.5, borderRadius: '6px', fontWeight: 800, borderColor: '#10b981', color: '#10b981', fontSize: 8, height: 20 }}>
                          PUBLICAR PLAN
                        </Button>
                      )}
                    </Box>
                  )}
                </Step>
              </Stepper>
              )}
              {workflowStep > 0 && (
                <Box sx={{ p: 0.8, borderTop: '1px solid #e2e8f0', bgcolor: '#fafafa' }}>
                  <Button size="small" variant="text" onClick={() => setWorkflowStep(workflowStep - 1)}
                    sx={{ borderRadius: '6px', fontWeight: 700, color: '#64748b', fontSize: 8, height: 18 }}>
                    ← ANTERIOR
                  </Button>
                </Box>
              )}
            </Box>

            {/* RIGHT AREA: MAP + BOTTOM PANEL */}
            <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              {/* MAP */}
              <Box sx={{ flex: 1, position: 'relative', minHeight: 0 }}>
                {isMapLoaded ? (
                  <GoogleMap mapContainerStyle={mapContainerStyle}
                    center={companyLocation?.latitud && companyLocation?.longitud ? { lat: Number(companyLocation.latitud), lng: Number(companyLocation.longitud) } : defaultCenter}
                    zoom={11} onLoad={onMainMapLoad} onUnmount={onMainMapUnmount}
                    options={{ disableDefaultUI: false, zoomControl: true, mapTypeControl: false, streetViewControl: false, fullscreenControl: true }}>
                    {mapLoadFailed && (
                      <Box sx={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', bgcolor: '#fef2f2', zIndex: 1000, p: 3 }}>
                        <Typography sx={{ fontWeight: 900, color: '#ef4444', mb: 1 }}>Error de conexión con Google Maps</Typography>
                        <Typography sx={{ color: '#64748b', fontSize: 9, textAlign: 'center', mb: 2 }}>
                          La API key no está autorizada para este dominio. Agregá <strong>http://localhost:5173/*</strong> en<br />
                          Google Cloud Console → APIs & Services → Credentials → API Key → HTTP referrers.
                        </Typography>
                      </Box>
                    )}
                    {mainMapReady && (<>
                      {/* Origin Marker */}
                      {companyLocation?.latitud && companyLocation?.longitud && (
                        <Marker position={{ lat: Number(companyLocation.latitud), lng: Number(companyLocation.longitud) }} icon={createMapMarker('#10b981')} />
                      )}
                      {/* Selected polygon */}
                      {drawnPolygon.length > 0 && (
                        <Polygon paths={drawnPolygon} options={{ fillColor: '#3b82f6', fillOpacity: 0.15, strokeColor: '#3b82f6', strokeWeight: 2 }} />
                      )}
                      {/* OSRM road-following polyline */}
                      {osrmRouteGeometry.length > 0 && (
                        <Polyline path={osrmRouteGeometry.filter(p => p && isFinite(p.lat) && isFinite(p.lng))}
                          options={ROUTE_POLYLINE_OPTS} />
                      )}
                      {/* Fallback simple route polyline */}
                      {osrmRouteGeometry.length === 0 && optimizedRoute.length > 0 && (
                        <Polyline path={optimizedRoute.filter(p => p && isFinite(p.lat) && isFinite(p.lng))}
                          options={ROUTE_POLYLINE_OPTS} />
                      )}
                      {/* Per-truck polylines from radial distribution */}
                      {distributedRoutes.map(r => {
                        const originPt = companyLocation?.latitud && companyLocation?.longitud
                          ? { lat: Number(companyLocation.latitud), lng: Number(companyLocation.longitud) }
                          : { lat: -34.6037, lng: -58.3816 };
                        const routePath = [originPt, ...r.stops.map(s => ({ lat: s.lat, lng: s.lng }))]
                          .filter(p => p && isFinite(p.lat) && isFinite(p.lng));
                        return (
                          <Polyline key={`route-${r.vehicleId}`} path={routePath}
                            options={{ strokeColor: r.color, strokeWeight: attenuatedVehicleId !== null && attenuatedVehicleId !== r.vehicleId ? 1 : 4, strokeOpacity: attenuatedVehicleId !== null && attenuatedVehicleId !== r.vehicleId ? 0.15 : 0.8 }} />
                        );
                      })}
                      {/* Order markers */}
                      {pedidos.map(p => {
                        if (!p.lat || !p.lng) return null;
                        const isSelected = selectedPedidos.includes(p.id);
                        const isTemporal = temporalSelectedPedidos.includes(p.id);
                        const isAsignado = orderSequenceMap.has(p.id);
                        let assignedColor = '';
                        let assignedVehicleId: number | null = null;
                        for (const fr of fleetRoutes) {
                          const sIdx = fr.stops.findIndex((s: any) => s.id === p.id);
                          if (sIdx >= 0) { assignedColor = fr.color; assignedVehicleId = fr.vehicleId; break; }
                        }
                        const isAttenuated = attenuatedVehicleId !== null && assignedVehicleId !== attenuatedVehicleId;
                        const isVisible = mapFilter === 'all' || (mapFilter === 'pending' && !isSelected && !isAsignado) || (mapFilter === 'assigned' && (isSelected || isAsignado));
                        if (!isVisible) return null;
                        let seqNum = orderSequenceMap.get(p.id);
                        if (!seqNum) {
                          for (const fr of fleetRoutes) {
                            const sIdx = fr.stops.findIndex((s: any) => s.id === p.id);
                            if (sIdx >= 0) { seqNum = sIdx + 1; break; }
                          }
                        }
                        if (!seqNum && isSelected) seqNum = selectedPedidos.indexOf(p.id) + 1;
                        return (
                          <Marker key={p.id} position={{ lat: p.lat, lng: p.lng }}
                            icon={createMapMarker(assignedColor || '#6B7280', String(seqNum || ''))}
                            onClick={() => handleVehicleFocus(assignedVehicleId)} />
                        );
                      })}
                      {/* DrawingManager selection */}
                      {showDrawingTools && (() => {
                        const gm = (window as any).google?.maps;
                        if (!gm) return null;
                        return (
                          <DrawingManager
                            onPolygonComplete={(googlePoly: any) => {
                              const path = googlePoly.getPath().getArray().map((latLng: any) => ({ lat: latLng.lat(), lng: latLng.lng() }));
                              setDrawnPolygon(path);
                              try {
                                const coordsForTurf = path.map((p: { lat: number; lng: number }) => [p.lng, p.lat]);
                                const turfPoly = polygon([[...coordsForTurf, coordsForTurf[0]]]);
                                const inside = pedidos.filter(p => { if (!p.lat || !p.lng || !p.hasCoords) return false; const pt = point([p.lng, p.lat]); return booleanPointInPolygon(pt, turfPoly); });
                                const ids = inside.map(p => p.id);
                                setSelectedPedidos([...new Set([...selectedPedidos, ...ids])]);
                                showToast(`${ids.length} órdenes seleccionadas por polígono`, 'success');
                              } catch (e) {
                                try {
                                  const bounds = new gm.Polygon({ paths: path });
                                  const inside = pedidos.filter((p: any) => p.lat && p.lng && gm.geometry?.poly?.containsLocation(new gm.LatLng(p.lat, p.lng), bounds));
                                  const ids = inside.map((p: any) => p.id);
                                  setSelectedPedidos([...new Set([...selectedPedidos, ...ids])]);
                                } catch { }
                              }
                              googlePoly.setMap(null);
                              setShowDrawingTools(false);
                            }}
                            options={{ drawingControl: true, drawingControlOptions: { position: gm.ControlPosition.TOP_CENTER, drawingModes: [gm.drawing.OverlayType.POLYGON] }, polygonOptions: { fillColor: '#3b82f6', fillOpacity: 0.2, strokeColor: '#3b82f6', strokeWeight: 2 } }}
                          />
                        );
                      })()}
                      {/* Zone polygon overlays */}
                      {showZonesOverlay && zones.map(z => {
                        if (!z.polygon_geojson) return null;
                        try {
                          const coords = JSON.parse(z.polygon_geojson).coordinates[0].map((c: number[]) => ({ lat: c[1], lng: c[0] }));
                          const zColor = z.color || '#3b82f6';
                          return (<Polygon key={z.id} paths={coords} options={{ fillColor: zColor, fillOpacity: 0.08, strokeColor: zColor, strokeWeight: 2, strokeOpacity: 0.5, clickable: true, zIndex: 1 }} />);
                        } catch { return null; }
                      })}
                      {/* Zone drawing mode */}
                      {drawingZoneMode && (() => {
                        const gm = (window as any).google?.maps;
                        if (!gm) return null;
                        return (<DrawingManager onPolygonComplete={(polygon: any) => { const path = polygon.getPath().getArray().map((latLng: any) => ({ lat: latLng.lat(), lng: latLng.lng() })); setZoneForm({ ...zoneForm, polygon: path }); setDrawingZoneMode(false); setShowZoneModal(true); polygon.setMap(null); }}
                          options={{ drawingControl: true, drawingControlOptions: { position: gm.ControlPosition.TOP_CENTER, drawingModes: [gm.drawing.OverlayType.POLYGON] }, polygonOptions: { fillColor: zoneForm.color, fillOpacity: 0.2, strokeColor: zoneForm.color, strokeWeight: 2 } }} />);
                      })()}
                    </>)}
                  </GoogleMap>
                ) : (
                  <Box sx={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: '#f8fafc' }}>
                    {mapLoadError ? 'Error cargando mapa: ' + mapLoadError.message : 'Cargando mapa...'}
                  </Box>
                )}
                {/* Floating map controls */}
                <Box sx={{ position: 'absolute', top: 8, left: 8, zIndex: 10, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                  <Paper sx={{ p: 0.5, borderRadius: '8px', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
                    <Box sx={{ px: 0.5 }}>
                      {(['all', 'pending', 'assigned'] as const).map(f => (
                        <Chip key={f} label={{ all: 'Todas', pending: 'Pend', assigned: 'Asig' }[f]} size="small"
                          onClick={() => setMapFilter(f)}
                          sx={{ mr: 0.3, fontWeight: 700, fontSize: 7, height: 16, bgcolor: mapFilter === f ? '#0f172a' : '#f1f5f9', color: mapFilter === f ? 'white' : '#475569' }} />
                      ))}
                    </Box>
                    {zones.length > 0 && (
                      <Box sx={{ px: 0.5, pt: 0.3, borderTop: '1px solid #e2e8f0', mt: 0.3 }}>
                        <Typography sx={{ fontWeight: 900, color: '#64748b', fontSize: 6, mb: 0.2 }}>ZONAS</Typography>
                        {zones.map(z => (
                          <Chip key={z.id} label={z.name} size="small"
                            onClick={() => setSelectedZoneId(selectedZoneId === z.id ? null : z.id)}
                            sx={{ mr: 0.3, mb: 0.2, fontWeight: 700, fontSize: 6, height: 14, bgcolor: selectedZoneId === z.id ? (z.color || '#3b82f6') : '#f1f5f9', color: selectedZoneId === z.id ? 'white' : '#475569' }} />
                        ))}
                      </Box>
                    )}
                  </Paper>
                  <Fab size="small" onClick={() => setShowDrawingTools(!showDrawingTools)}
                    sx={{ width: 24, height: 24, minHeight: 24, bgcolor: showDrawingTools ? '#3b82f6' : 'white', color: showDrawingTools ? 'white' : '#475569', boxShadow: '0 2px 8px rgba(0,0,0,0.15)' }}>
                    <LayersIcon sx={{ fontSize: 12 }} />
                  </Fab>
                </Box>
                {/* Legend with All 4 States */}
                <Box sx={{ position: 'absolute', bottom: 8, right: 8, zIndex: 10, bgcolor: 'rgba(255,255,255,0.95)', backdropFilter: 'blur(10px)', p: 0.8, borderRadius: '8px', boxShadow: '0 2px 8px rgba(0,0,0,0.1)', border: '1px solid #e2e8f0', maxWidth: 140 }}>
                  <Typography sx={{ fontWeight: 900, display: 'block', mb: 0.3, color: '#0f172a', fontSize: 7 }}>LEYENDA</Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.3 }}>
                    <Box sx={{ width: 12, height: 12, borderRadius: '4px', bgcolor: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><TruckIcon sx={{ color: 'white', fontSize: 7 }} /></Box>
                    <Typography sx={{ fontWeight: 700, color: '#334155', fontSize: 7 }}>Depósito</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.3 }}>
                    <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: '#3b82f6' }} />
                    <Typography sx={{ fontWeight: 700, color: '#334155', fontSize: 7 }}>Asignado</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.3 }}>
                    <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: '#F59E0B' }} />
                    <Typography sx={{ fontWeight: 700, color: '#334155', fontSize: 7 }}>Selec. Temp.</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.3 }}>
                    <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: '#6B7280', border: '1.5px solid #EF4444' }} />
                    <Typography sx={{ fontWeight: 700, color: '#334155', fontSize: 7 }}>Pendiente</Typography>
                  </Box>
                  {zones.length > 0 && (
                    <Box sx={{ borderTop: '1px solid #e2e8f0', pt: 0.3, mt: 0.3 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.3 }}>
                        <Typography sx={{ fontWeight: 900, color: '#64748b', fontSize: 6 }}>ZONAS</Typography>
                        <Button size="small" onClick={() => setShowZonesOverlay(!showZonesOverlay)}
                          sx={{ fontWeight: 700, fontSize: 6, minWidth: 0, p: 0.2, height: 12, bgcolor: showZonesOverlay ? '#0f172a' : '#e2e8f0', color: showZonesOverlay ? 'white' : '#64748b', borderRadius: '3px' }}>
                          {showZonesOverlay ? 'OCULTAR' : 'VER'}
                        </Button>
                      </Box>
                      {zones.slice(0, 5).map(z => (
                        <Box key={z.id} sx={{ display: 'flex', alignItems: 'center', gap: 0.3, mb: 0.2 }}>
                          <Box sx={{ width: 8, height: 8, borderRadius: '2px', bgcolor: z.color || '#3b82f6' }} />
                          <Typography sx={{ fontWeight: 700, color: '#334155', fontSize: 6 }}>{z.name}</Typography>
                        </Box>
                      ))}
                    </Box>
                  )}
                </Box>
                {loading && (
                  <Box sx={{ position: 'absolute', inset: 0, zIndex: 20, bgcolor: 'rgba(255,255,255,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(2px)' }}>
                    <CircularProgress size={20} sx={{ color: '#3b82f6', mr: 1 }} />
                    <Typography sx={{ fontWeight: 800, color: '#475569', fontSize: 9 }}>Optimizando...</Typography>
                  </Box>
                )}
              </Box>

              {/* BOTTOM PANEL: Fleet / Orders */}
              <Box sx={{ flexShrink: 0, height: 160, bgcolor: 'white', borderTop: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column' }}>
                <Box sx={{ display: 'flex', borderBottom: '1px solid #e2e8f0', px: 1 }}>
                  <Button size="small" onClick={() => setBottomTab('fleet')}
                    sx={{ fontWeight: 800, fontSize: 8, borderRadius: 0, color: bottomTab === 'fleet' ? '#0f172a' : '#94a3b8', borderBottom: bottomTab === 'fleet' ? '2px solid #0f172a' : '2px solid transparent', minWidth: 0, p: 0.5 }}>
                    FLOTA ({vehicles.length})
                  </Button>
                  <Button size="small" onClick={() => setBottomTab('orders')}
                    sx={{ fontWeight: 800, fontSize: 8, borderRadius: 0, color: bottomTab === 'orders' ? '#0f172a' : '#94a3b8', borderBottom: bottomTab === 'orders' ? '2px solid #0f172a' : '2px solid transparent', minWidth: 0, p: 0.5 }}>
                    ÓRDENES PENDIENTES ({pedidos.length})
                  </Button>
                </Box>
                <Box sx={{ flex: 1, overflow: 'auto', px: 1, py: 0.5 }}>
                  {bottomTab === 'fleet' ? (
                    <Box sx={{ display: 'flex', gap: 1 }}>
                      {vehicles.length === 0 ? (
                        <Typography variant="caption" sx={{ color: '#94a3b8', fontStyle: 'italic', fontSize: 8 }}>Sin vehículos. Agregue desde "FLOTA".</Typography>
                      ) : (
                        vehicles.map((v, idx) => {
                          const color = ROUTE_COLORS[idx % ROUTE_COLORS.length];
                          // Check if this vehicle has a distributed route
                          const distRoute = distributedRoutes.find(r => r.vehicleId === v.id);
                          const stops = distRoute?.stops || [];
                          const stopsCount = stops.length;
                          const weightPct = distRoute ? distRoute.capacityWeightPct : (Number(v.max_weight_kg) > 0 ? Math.min(100, Math.round((totalSelectedWeight / Number(v.max_weight_kg)) * 100)) : 0);
                          const volPct = distRoute ? distRoute.capacityVolumePct : (Number(v.max_volume_m3) > 0 ? Math.min(100, Math.round((totalSelectedVolume / Number(v.max_volume_m3)) * 100)) : 0);
                          const isFocused = attenuatedVehicleId === v.id;
                          return (
                            <Card key={v.id} onClick={() => handleVehicleFocus(v.id)}
                              sx={{ minWidth: 180, maxWidth: 200, borderRadius: '8px', border: `2px solid ${isFocused ? color : '#e2e8f0'}`, boxShadow: isFocused ? `0 0 0 2px ${color}20` : '0 1px 4px rgba(0,0,0,0.04)', flexShrink: 0, cursor: 'pointer', transition: 'all 0.15s' }}>
                              <CardContent sx={{ p: 0.8, '&:last-child': { pb: 0.8 } }}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.3 }}>
                                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                    <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: color }} />
                                    <Typography variant="caption" sx={{ fontWeight: 900, fontSize: 9 }}>{v.plate || `V${idx + 1}`}</Typography>
                                  </Box>
                                  <Box sx={{ display: 'flex', gap: 0.3 }}>
                                    {stopsCount > 0 && <Chip label={`${stopsCount} paradas`} size="small" sx={{ fontWeight: 900, fontSize: 6, bgcolor: '#f0fdf4', color: '#10b981', height: 12 }} />}
                                    <Chip label={`${weightPct}%`} size="small" sx={{ fontWeight: 900, fontSize: 7, bgcolor: weightPct > 80 ? '#fef2f2' : '#f0fdf4', color: weightPct > 80 ? '#ef4444' : '#10b981', height: 14 }} />
                                  </Box>
                                </Box>
                                <Typography variant="caption" sx={{ color: '#94a3b8', fontSize: 7, display: 'block', mb: 0.3 }}>{v.model?.substring(0, 16) || ''}</Typography>
                                <Box sx={{ mb: 0.3 }}>
                                  <LinearProgress variant="determinate" value={Math.min(100, weightPct)} sx={{ height: 2, borderRadius: 2, mb: 0.2, bgcolor: '#f1f5f9', '& .MuiLinearProgress-bar': { bgcolor: color } }} />
                                  {Number(v.max_volume_m3) > 0 && (
                                    <LinearProgress variant="determinate" value={Math.min(100, volPct)} sx={{ height: 2, borderRadius: 2, bgcolor: '#f1f5f9', '& .MuiLinearProgress-bar': { bgcolor: '#94a3b8' } }} />
                                  )}
                                </Box>
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.2 }}>
                                  {stopsCount === 0 ? (
                                    <Typography variant="caption" sx={{ color: '#cbd5e1', fontSize: 7, fontStyle: 'italic' }}>Sin paradas</Typography>
                                  ) : (
                                    stops.slice(0, 3).map((s, si) => (
                                      <Box key={s.id} sx={{ display: 'flex', alignItems: 'center', gap: 0.3, p: 0.2, bgcolor: '#f8fafc', borderRadius: '4px' }}>
                                        <Typography variant="caption" sx={{ fontWeight: 900, color, fontSize: 7, minWidth: 10 }}>{si + 1}</Typography>
                                        <Typography variant="caption" sx={{ fontSize: 7, color: '#475569', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                          {s.customer?.substring(0, 16) || 'Cliente'}
                                        </Typography>
                                      </Box>
                                    ))
                                  )}
                                </Box>
                              </CardContent>
                            </Card>
                          );
                        })
                      )}
                    </Box>
                  ) : (
                    <Box sx={{ maxHeight: '100%', overflow: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 8 }}>
                        <thead>
                          <tr style={{ color: '#64748b', fontWeight: 700, textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                            <th style={{ padding: '2px 4px' }}>ID</th>
                            <th style={{ padding: '2px 4px' }}>Cliente</th>
                            <th style={{ padding: '2px 4px' }}>Dirección</th>
                            <th style={{ padding: '2px 4px' }}>GPS</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pedidos.slice(0, 50).map(p => (
                            <tr key={p.id} style={{ borderBottom: '1px solid #f1f5f9', cursor: 'pointer' }}
                              onClick={() => { if (selectedPedidos.includes(p.id)) setSelectedPedidos(selectedPedidos.filter(id => id !== p.id)); else setSelectedPedidos([...selectedPedidos, p.id]); }}>
                              <td style={{ padding: '2px 4px', fontWeight: 800 }}>#{p.id}</td>
                              <td style={{ padding: '2px 4px', fontWeight: 600, fontSize: 7 }}>{p.customer?.substring(0, 20) || 'Sin cliente'}</td>
                              <td style={{ padding: '2px 4px', color: '#64748b', fontSize: 7 }}>{p.address?.substring(0, 25) || ''}</td>
                              <td style={{ padding: '2px 4px' }}>
                                <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: p.hasCoords ? '#10b981' : '#ef4444' }} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </Box>
                  )}
                </Box>
              </Box>
            </Box>
          </Box>
        </Box>
      ) : (
        <Box sx={{ flex: 1, overflow: 'auto', p: 1 }}>
          <Paper sx={{ p: 1.5, borderRadius: '12px', minHeight: '60vh', border: '1px solid #e2e8f0' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
              <Typography sx={{ fontWeight: 900, color: '#0f172a', fontSize: 11 }}>Gestor de Rutas</Typography>
            </Box>
            <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 1 }}>
              <Tabs value={routeFilter} onChange={(e, v) => setRouteFilter(v)} textColor="primary" indicatorColor="primary"
                sx={{ '& .MuiTab-root': { fontWeight: 900, fontSize: '0.7rem', minHeight: 28, py: 0 } }}>
                <Tab value="activas" label={`PLANIF (${plannedRoutes.filter(r => ['draft', 'optimized'].includes(r.status)).length})`} />
                <Tab value="proceso" label={`TRÁNSITO (${plannedRoutes.filter(r => r.status === 'in_transit').length})`} />
                <Tab value="historial" label={`HIST (${plannedRoutes.filter(r => ['completed', 'failed'].includes(r.status)).length})`} />
              </Tabs>
            </Box>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {filteredPlannedRoutes.length === 0 ? (
                <Box sx={{ width: '100%', textAlign: 'center', py: 4, bgcolor: '#f8fafc', borderRadius: '12px', border: '1px dashed #e2e8f0' }}>
                  <RouteIcon sx={{ fontSize: 28, color: '#cbd5e1', mb: 1 }} />
                  <Typography sx={{ color: '#475569', fontWeight: 'bold', fontSize: 10 }}>Sin Hojas de Ruta</Typography>
                  <Typography sx={{ color: '#64748b', fontSize: 8 }}>No hay registros en esta categoría.</Typography>
                </Box>
              ) : (
                filteredPlannedRoutes.map(route => (
                  <Card key={route.id} sx={{ width: 280, borderRadius: '10px', border: '1px solid #e2e8f0', '&:hover': { boxShadow: '0 2px 8px rgba(0,0,0,0.06)' } }}>
                    <CardContent sx={{ p: 1.2 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 0.5 }}>
                        <Box>
                          <Chip label={`Ruta #${route.id}`} sx={{ bgcolor: '#0f172a', color: 'white', fontWeight: 900, mb: 0.3, height: 18, fontSize: 8 }} />
                          <Typography sx={{ display: 'block', color: '#64748b', fontWeight: 'bold', fontSize: 8 }}>
                            {new Date(route.departure_date).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                          </Typography>
                        </Box>
                        {(route.status === 'draft' || route.status === 'optimized') && (
                          <IconButton size="small" onClick={() => handleDeleteRoute(route.id)} sx={{ color: '#ef4444', bgcolor: '#fef2f2', width: 20, height: 20 }}><DeleteIcon sx={{ fontSize: 11 }} /></IconButton>
                        )}
                      </Box>
                      <Box sx={{ p: 0.8, bgcolor: '#f8fafc', borderRadius: '8px', mb: 0.5 }}>
                        <Box sx={{ display: 'flex', gap: 1, mb: 0.5 }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <Box sx={{ p: 0.3, bgcolor: '#e0e7ff', borderRadius: '4px', color: '#4f46e5' }}><TruckIcon sx={{ fontSize: 10 }} /></Box>
                            <Box>
                              <Typography sx={{ color: '#64748b', display: 'block', lineHeight: 1, fontSize: 7 }}>Vehículo</Typography>
                              <Typography sx={{ fontWeight: 900, color: '#1e293b', fontSize: 8 }}>{route.vehicle_plate || '—'}</Typography>
                            </Box>
                          </Box>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <Box sx={{ p: 0.3, bgcolor: '#dbeafe', borderRadius: '4px', color: '#2563eb' }}><DriverIcon sx={{ fontSize: 10 }} /></Box>
                            <Box>
                              <Typography sx={{ color: '#64748b', display: 'block', lineHeight: 1, fontSize: 7 }}>Conductor</Typography>
                              <Typography sx={{ fontWeight: 900, color: '#1e293b', fontSize: 8 }}>{route.driver_name?.substring(0, 14) || '—'}</Typography>
                            </Box>
                          </Box>
                        </Box>
                        <Box sx={{ borderTop: '1px solid #e2e8f0', pt: 0.5 }}>
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.3 }}>
                            <Typography sx={{ fontWeight: 900, color: '#64748b', fontSize: 7 }}>VALOR CARGA</Typography>
                            <Typography sx={{ fontWeight: 900, color: '#10b981', fontSize: 7 }}>
                              {new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(Number(route.total_value || 0))}
                            </Typography>
                          </Box>
                          {(() => {
                            const tw = Number(route.total_weight_kg || 0), mw = Number(route.max_weight_kg || 0);
                            const tv = Number(route.total_volume_m3 || 0), mv = Number(route.max_volume_m3 || 0);
                            const wp = mw > 0 ? Math.min(100, Math.round((tw / mw) * 100)) : 0;
                            const vp = mv > 0 ? Math.min(100, Math.round((tv / mv) * 100)) : 0;
                            return (
                              <Box>
                                <Box sx={{ mb: 0.3 }}>
                                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.2 }}>
                                    <Typography sx={{ fontWeight: 800, fontSize: 7 }}>PESO ({tw.toFixed(0)} kg)</Typography>
                                    <Typography sx={{ fontWeight: 800, fontSize: 7, color: wp > 90 ? '#ef4444' : '#64748b' }}>{wp}%</Typography>
                                  </Box>
                                  <LinearProgress variant="determinate" value={wp} sx={{ height: 3, borderRadius: 2, bgcolor: '#e2e8f0', '& .MuiLinearProgress-bar': { bgcolor: wp > 90 ? '#ef4444' : '#3b82f6' } }} />
                                </Box>
                                {mv > 0 && (
                                  <Box>
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.2 }}>
                                      <Typography sx={{ fontWeight: 800, fontSize: 7 }}>VOL ({tv.toFixed(1)} m³)</Typography>
                                      <Typography sx={{ fontWeight: 800, fontSize: 7, color: vp > 90 ? '#ef4444' : '#64748b' }}>{vp}%</Typography>
                                    </Box>
                                    <LinearProgress variant="determinate" value={vp} sx={{ height: 3, borderRadius: 2, bgcolor: '#e2e8f0', '& .MuiLinearProgress-bar': { bgcolor: vp > 90 ? '#ef4444' : '#3b82f6' } }} />
                                  </Box>
                                )}
                              </Box>
                            );
                          })()}
                        </Box>
                      </Box>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Chip icon={route.status === 'completed' ? <CheckCircleIcon /> : undefined}
                          label={route.status === 'completed' ? 'COMPLETADA' : (route.status === 'in_transit' ? 'EN TRÁNSITO' : (route.status === 'draft' ? 'BORRADOR' : route.status.toUpperCase()))} size="small"
                          sx={{ fontWeight: 'bold', fontSize: 7, height: 18, bgcolor: route.status === 'completed' ? '#d1fae5' : (route.status === 'in_transit' ? '#dbeafe' : '#fef3c7'), color: route.status === 'completed' ? '#059669' : (route.status === 'in_transit' ? '#2563eb' : '#d97706') }} />
                        <Box sx={{ display: 'flex', gap: 0.3 }}>
                          <Button size="small" onClick={() => window.open(`/driver/route/${route.id}`, '_blank')}
                            sx={{ borderRadius: '4px', fontWeight: 'bold', bgcolor: '#3b82f6', color: 'white', fontSize: 7, px: 0.5, minWidth: 0, height: 18 }}>APP</Button>
                          <Button size="small" onClick={() => handleOpenRouteDetails(route.id)}
                            sx={{ borderRadius: '4px', fontWeight: 'bold', fontSize: 7, px: 0.5, minWidth: 0, height: 18, border: '1px solid #e2e8f0', color: '#475569' }}>VER</Button>
                          <IconButton size="small" onClick={() => setPrintRouteId(route.id)} sx={{ bgcolor: '#f1f5f9', borderRadius: '4px', width: 18, height: 18 }}>
                            <DownloadIcon sx={{ fontSize: 9 }} />
                          </IconButton>
                        </Box>
                      </Box>
                    </CardContent>
                  </Card>
                ))
              )}
            </Box>
          </Paper>
        </Box>
      )}

      {/* CREATE ROUTE MODAL */}
      <Modal open={showPlanModal} onClose={() => setShowPlanModal(false)}>
        <Box sx={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: 340, bgcolor: 'white', p: 2, borderRadius: '16px', color: '#1e293b', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
          <Typography sx={{ fontWeight: 900, mb: 0.5, fontSize: 11 }}>ASIGNAR RECURSOS</Typography>
          <Typography sx={{ mb: 1.5, color: '#64748b', fontSize: 8 }}>Complete los datos para generar la hoja de ruta oficial.</Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <TextField select size="small" label="Vehículo" fullWidth value={newPlanning.vehicleId} onChange={(e) => setNewPlanning({ ...newPlanning, vehicleId: e.target.value })}
              sx={{ '& .MuiInputBase-root': { fontSize: 10, height: 28 } }}>
              {vehicles.map(v => <MenuItem key={v.id} value={v.id} sx={{ fontSize: 10 }}>{v.brand} {v.model} - {v.plate}</MenuItem>)}
            </TextField>
            <TextField select size="small" label="Chofer" fullWidth value={newPlanning.driverId} onChange={(e) => setNewPlanning({ ...newPlanning, driverId: e.target.value })}
              sx={{ '& .MuiInputBase-root': { fontSize: 10, height: 28 } }}>
              {drivers.map(d => <MenuItem key={d.id} value={d.id} sx={{ fontSize: 10 }}>{d.name}</MenuItem>)}
            </TextField>
            <TextField size="small" label="Salida" type="datetime-local" fullWidth slotProps={{ inputLabel: { shrink: true } }} value={newPlanning.departureDate} onChange={(e) => setNewPlanning({ ...newPlanning, departureDate: e.target.value })}
              sx={{ '& .MuiInputBase-root': { fontSize: 10, height: 28 } }} />
            <Box sx={{ p: 1, bgcolor: newPlanning.requireFiscalDocs ? '#f0fdf4' : '#f8fafc', borderRadius: '8px', border: `1.5px solid ${newPlanning.requireFiscalDocs ? '#22c55e' : '#e2e8f0'}`, display: 'flex', alignItems: 'center', gap: 1, cursor: 'pointer' }}
              onClick={() => setNewPlanning({ ...newPlanning, requireFiscalDocs: !newPlanning.requireFiscalDocs })}>
              <input type="checkbox" checked={newPlanning.requireFiscalDocs} onChange={() => { }} style={{ width: '14px', height: '14px', cursor: 'pointer' }} />
              <Typography sx={{ fontWeight: 900, color: newPlanning.requireFiscalDocs ? '#166534' : '#64748b', fontSize: 8 }}>Remito AFIP</Typography>
            </Box>
            {(() => {
              const selectedOrdersData = pedidos.filter(p => selectedPedidos.includes(p.id));
              const totalMoney = selectedOrdersData.reduce((acc, p) => acc + Number(p.total || 0), 0);
              const totalWeight = selectedOrdersData.reduce((acc, p) => acc + Number(p.total_weight_kg || 0), 0);
              const totalVolume = selectedOrdersData.reduce((acc, p) => acc + Number(p.total_volume_m3 || 0), 0);
              const sv = vehicles.find(v => v.id === newPlanning.vehicleId);
              const mw = sv ? Number(sv.max_weight_kg || 0) : 0;
              const mv = sv ? Number(sv.max_volume_m3 || 0) : 0;
              const wp = mw > 0 ? Math.min(100, Math.round((totalWeight / mw) * 100)) : 0;
              const vp = mv > 0 ? Math.min(100, Math.round((totalVolume / mv) * 100)) : 0;
              return (
                <Box sx={{ bgcolor: '#f8fafc', p: 1, borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.3 }}>
                    <Typography sx={{ fontWeight: 800, color: '#64748b', fontSize: 7 }}>VALOR TOTAL</Typography>
                    <Typography sx={{ fontWeight: 900, color: '#10b981', fontSize: 8 }}>{new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(totalMoney)}</Typography>
                  </Box>
                  {sv && (
                    <Box>
                      <LinearProgress variant="determinate" value={wp} sx={{ height: 3, borderRadius: 2, mb: 0.3, bgcolor: '#e2e8f0', '& .MuiLinearProgress-bar': { bgcolor: wp > 90 ? '#ef4444' : '#3b82f6' } }} />
                      <Typography sx={{ fontWeight: 800, color: '#64748b', fontSize: 6 }}>{totalWeight.toFixed(1)}kg/{mw}kg · {totalVolume.toFixed(1)}m³/{mv}m³</Typography>
                    </Box>
                  )}
                </Box>
              );
            })()}
            <Button variant="contained" fullWidth size="small" onClick={handleCreateRoute} disabled={!newPlanning.vehicleId}
              sx={{ borderRadius: '8px', bgcolor: '#3b82f6', fontWeight: 900, fontSize: 9, height: 26 }}>GENERAR HOJA DE RUTA</Button>
          </Box>
        </Box>
      </Modal>

      {/* FLEET DRAWER */}
      <Modal open={showFleetDrawer} onClose={() => setShowFleetDrawer(false)}>
        <Box sx={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: { xs: '100%', md: 320 }, bgcolor: 'white', p: 2, borderLeft: '1px solid #e2e8f0', overflowY: 'auto' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
            <Typography sx={{ fontWeight: 900, fontSize: 11 }}>GESTIÓN DE FLOTA</Typography>
            <IconButton size="small" onClick={() => setShowFleetDrawer(false)}><CloseIcon sx={{ fontSize: 14 }} /></IconButton>
          </Box>
          <Box sx={{ mb: 2, p: 1.5, bgcolor: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
            <Typography sx={{ mb: 1, fontWeight: 900, fontSize: 9 }}>{fleetFormData.id ? 'EDITAR' : 'AÑADIR'}</Typography>
            <TextField select size="small" fullWidth value={fleetFormData.type} onChange={(e) => setFleetFormData({ ...fleetFormData, type: e.target.value })}
              sx={{ mb: 1, '& .MuiInputBase-root': { fontSize: 10, height: 26 } }}>
              <MenuItem value="vehicle">Vehículo / Camión</MenuItem>
              <MenuItem value="driver">Chofer / Conductor</MenuItem>
            </TextField>
            {fleetFormData.type === 'vehicle' ? (
              <>
                <TextField size="small" label="Patente" fullWidth sx={{ mb: 0.8, '& .MuiInputBase-root': { fontSize: 10, height: 26 } }} value={fleetFormData.plate} onChange={(e) => setFleetFormData({ ...fleetFormData, plate: e.target.value })} />
                <TextField size="small" label="Marca/Modelo" fullWidth sx={{ mb: 0.8, '& .MuiInputBase-root': { fontSize: 10, height: 26 } }} value={fleetFormData.model} onChange={(e) => setFleetFormData({ ...fleetFormData, model: e.target.value })} />
                <Box sx={{ display: 'flex', gap: 1, mb: 0.8 }}>
                  <TextField type="number" size="small" label="Peso Max (Kg)" fullWidth value={fleetFormData.max_weight_kg} onChange={(e) => setFleetFormData({ ...fleetFormData, max_weight_kg: Number(e.target.value) })}
                    sx={{ '& .MuiInputBase-root': { fontSize: 10, height: 26 } }} />
                  <TextField type="number" size="small" label="Vol Max (m³)" fullWidth value={fleetFormData.max_volume_m3} onChange={(e) => setFleetFormData({ ...fleetFormData, max_volume_m3: Number(e.target.value) })}
                    sx={{ '& .MuiInputBase-root': { fontSize: 10, height: 26 } }} />
                </Box>
                <TextField size="small" label="Acoplado" fullWidth sx={{ mb: 0.8, '& .MuiInputBase-root': { fontSize: 10, height: 26 } }} value={fleetFormData.trailer} onChange={(e) => setFleetFormData({ ...fleetFormData, trailer: e.target.value })} />
                <TextField size="small" label="Patente Acoplado" fullWidth sx={{ mb: 0.8, '& .MuiInputBase-root': { fontSize: 10, height: 26 } }} value={fleetFormData.trailer_plate} onChange={(e) => setFleetFormData({ ...fleetFormData, trailer_plate: e.target.value })} />
              </>
            ) : (
              <>
                <TextField size="small" label="Nombre Completo" fullWidth sx={{ mb: 0.8, '& .MuiInputBase-root': { fontSize: 10, height: 26 } }} value={fleetFormData.name} onChange={(e) => setFleetFormData({ ...fleetFormData, name: e.target.value })} />
                <TextField size="small" label="Nº Licencia" fullWidth sx={{ mb: 0.8, '& .MuiInputBase-root': { fontSize: 10, height: 26 } }} value={fleetFormData.license} onChange={(e) => setFleetFormData({ ...fleetFormData, license: e.target.value })} />
                <TextField size="small" label="Usuario (App)" fullWidth sx={{ mb: 0.8, '& .MuiInputBase-root': { fontSize: 10, height: 26 } }} value={fleetFormData.username || ''} onChange={(e) => setFleetFormData({ ...fleetFormData, username: e.target.value })} />
                <TextField size="small" label="Contraseña" type="password" fullWidth sx={{ mb: 0.8, '& .MuiInputBase-root': { fontSize: 10, height: 26 } }} value={fleetFormData.password || ''} onChange={(e) => setFleetFormData({ ...fleetFormData, password: e.target.value })} />
              </>
            )}
            <Box sx={{ display: 'flex', gap: 0.5 }}>
              <Button variant="contained" fullWidth sx={{ borderRadius: '6px', py: 0.5, bgcolor: '#0f172a', fontWeight: 'bold', fontSize: 9, height: 24 }} onClick={handleSaveFleet}>{fleetFormData.id ? 'ACTUALIZAR' : 'GUARDAR'}</Button>
              {fleetFormData.id && (
                <Button variant="outlined" sx={{ borderRadius: '6px', py: 0.5, fontWeight: 'bold', fontSize: 9, height: 24, minWidth: 60 }}
                  onClick={() => setFleetFormData({ id: null, type: fleetFormData.type, plate: '', model: '', brand: '', name: '', license: '', trailer: '', trailer_plate: '', max_weight_kg: 0, max_volume_m3: 0, username: '', password: '' })}>
                  CANCELAR
                </Button>
              )}
            </Box>
          </Box>
          <Typography sx={{ fontWeight: 900, color: '#64748b', fontSize: 8, mb: 0.5 }}>VEHÍCULOS</Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, mb: 1.5 }}>
            {vehicles.map(v => (
              <Box key={v.id} sx={{ p: 0.8, bgcolor: '#f1f5f9', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Box><Typography sx={{ fontWeight: 'bold', fontSize: 9 }}>{v.plate}</Typography><Typography sx={{ color: '#64748b', fontSize: 8 }}>{v.model} ({v.max_weight_kg || 0}kg)</Typography></Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  {v.trailer && <Typography sx={{ bgcolor: '#dbeafe', px: 0.5, borderRadius: '4px', fontSize: 7 }}>+{v.trailer_plate}</Typography>}
                  <IconButton size="small" onClick={() => handleEditVehicle(v)} sx={{ bgcolor: 'white', border: '1px solid #e2e8f0', width: 20, height: 20 }}><EditIcon sx={{ fontSize: 10 }} /></IconButton>
                </Box>
              </Box>
            ))}
          </Box>
          <Typography sx={{ fontWeight: 900, color: '#64748b', fontSize: 8, mb: 0.5 }}>CHOFERES</Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
            {drivers.map(d => (
              <Box key={d.id} sx={{ p: 0.8, bgcolor: '#f1f5f9', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Box><Typography sx={{ fontWeight: 'bold', fontSize: 9 }}>{d.name}</Typography><Typography sx={{ color: '#64748b', fontSize: 8 }}>Lic: {d.license_number}</Typography></Box>
                <IconButton size="small" onClick={() => handleEditDriver(d)} sx={{ bgcolor: 'white', border: '1px solid #e2e8f0', width: 20, height: 20 }}><EditIcon sx={{ fontSize: 10 }} /></IconButton>
              </Box>
            ))}
          </Box>
        </Box>
      </Modal>

      {/* ZONE MODAL */}
      <Modal open={showZoneModal} onClose={() => { setShowZoneModal(false); setDrawingZoneMode(false); setZoneForm({ id: null, name: '', color: '#3b82f6', vehicle_id: '', driver_id: '', polygon: null }); }}>
        <Box sx={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: 340, bgcolor: 'white', p: 2, borderRadius: '16px', color: '#1e293b', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
          <Typography sx={{ fontWeight: 900, mb: 1, fontSize: 11 }}>{zoneForm.id ? 'EDITAR ZONA' : (zoneForm.polygon ? 'NUEVA ZONA (polígono dibujado)' : 'GESTIÓN DE ZONAS')}</Typography>
          {zoneForm.id || zoneForm.polygon ? (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <TextField size="small" label="Nombre" fullWidth value={zoneForm.name} onChange={e => setZoneForm({ ...zoneForm, name: e.target.value })}
                sx={{ '& .MuiInputBase-root': { fontSize: 10, height: 28 } }} />
              <TextField size="small" label="Color" type="color" fullWidth value={zoneForm.color} onChange={e => setZoneForm({ ...zoneForm, color: e.target.value })}
                sx={{ '& .MuiInputBase-root': { fontSize: 10, height: 28 } }} />
              <TextField select size="small" label="Vehículo asignado" fullWidth value={zoneForm.vehicle_id} onChange={e => setZoneForm({ ...zoneForm, vehicle_id: e.target.value })}
                sx={{ '& .MuiInputBase-root': { fontSize: 10, height: 28 } }}>
                <MenuItem value="">Sin vehículo</MenuItem>
                {vehicles.map(v => <MenuItem key={v.id} value={v.id} sx={{ fontSize: 10 }}>{v.plate} {v.model}</MenuItem>)}
              </TextField>
              <TextField select size="small" label="Conductor asignado" fullWidth value={zoneForm.driver_id} onChange={e => setZoneForm({ ...zoneForm, driver_id: e.target.value })}
                sx={{ '& .MuiInputBase-root': { fontSize: 10, height: 28 } }}>
                <MenuItem value="">Sin conductor</MenuItem>
                {drivers.map(d => <MenuItem key={d.id} value={d.id} sx={{ fontSize: 10 }}>{d.name}</MenuItem>)}
              </TextField>
              <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5 }}>
                <Button variant="contained" size="small" onClick={handleSaveZone} disabled={!zoneForm.name}
                  sx={{ borderRadius: '6px', fontWeight: 700, bgcolor: '#0f172a', fontSize: 9, height: 26, flex: 1 }}>{zoneForm.id ? 'ACTUALIZAR' : 'CREAR ZONA'}</Button>
                <Button variant="outlined" size="small" onClick={() => { setShowZoneModal(false); setZoneForm({ id: null, name: '', color: '#3b82f6', vehicle_id: '', driver_id: '', polygon: null }); }}
                  sx={{ borderRadius: '6px', fontWeight: 700, fontSize: 9, height: 26 }}>CANCELAR</Button>
                {zoneForm.id && (
                  <Button variant="outlined" size="small" color="error" onClick={() => { handleDeleteZone(zoneForm.id); setShowZoneModal(false); }}
                    sx={{ borderRadius: '6px', fontWeight: 700, fontSize: 9, height: 26, borderColor: '#ef4444', color: '#ef4444' }}>ELIMINAR</Button>
                )}
              </Box>
            </Box>
          ) : (
            <Box>
              <Typography sx={{ color: '#64748b', fontSize: 9, mb: 1.5 }}>Seleccione una zona existente para editar, o dibuje un polígono en el mapa.</Typography>
              {zones.length === 0 ? (
                <Typography sx={{ color: '#94a3b8', fontSize: 8, fontStyle: 'italic', mb: 1 }}>Sin zonas. Presione "ZONAS" en el mapa y dibuje un polígono.</Typography>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, mb: 1.5, maxHeight: 200, overflow: 'auto' }}>
                  {zones.map(z => (
                    <Box key={z.id} sx={{ display: 'flex', alignItems: 'center', gap: 0.5, p: 0.5, borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                      <Box sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: z.color || '#3b82f6', flexShrink: 0 }} />
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Typography sx={{ fontWeight: 900, fontSize: 8 }}>{z.name}</Typography>
                        <Typography sx={{ color: '#64748b', fontSize: 7 }}>{z.vehicle_plate || 'Sin vehículo'} · {z.driver_name || 'Sin chofer'}</Typography>
                      </Box>
                      <Button size="small" onClick={() => handleOptimizeZone(z.id)}
                        sx={{ borderRadius: '4px', fontWeight: 700, bgcolor: '#3b82f6', color: 'white', fontSize: 7, px: 0.5, minWidth: 0, height: 18 }}>OPT</Button>
                      <IconButton size="small" onClick={() => { setZoneForm({ id: z.id, name: z.name, color: z.color || '#3b82f6', vehicle_id: z.vehicle_id || '', driver_id: z.driver_id || '', polygon: null }); }}
                        sx={{ width: 18, height: 18 }}><EditIcon sx={{ fontSize: 10 }} /></IconButton>
                    </Box>
                  ))}
                </Box>
              )}
              <Button variant="outlined" size="small" onClick={() => { setShowZoneModal(false); setDrawingZoneMode(true); }}
                sx={{ borderRadius: '6px', fontWeight: 700, fontSize: 9, height: 24, width: '100%' }}>+ DIBUJAR NUEVA ZONA EN MAPA</Button>
            </Box>
          )}
        </Box>
      </Modal>

      {/* ROUTE DETAILS MODAL */}
      <Modal open={showRouteModal} onClose={() => { setShowRouteModal(false); setSelectedRouteDetails(null); }}>
        <Box sx={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: { xs: '95%', md: '80%', lg: '60%' }, maxHeight: '90vh', bgcolor: 'white', display: 'flex', flexDirection: 'column', borderRadius: '16px', color: '#1e293b', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', overflow: 'hidden' }}>
          <Box sx={{ p: 1.5, bgcolor: '#0f172a', color: 'white', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography sx={{ fontWeight: 900, fontSize: 11 }}>RUTA {selectedRouteDetails ? `#${selectedRouteDetails.id}` : ''}</Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              {selectedRouteDetails && (
                <Button size="small" startIcon={<TruckIcon />}
                  onClick={() => window.open(`/driver/route/${selectedRouteDetails.id}?token=${selectedRouteDetails.driver_token}`, '_blank')}
                  sx={{ borderRadius: '6px', fontWeight: 'bold', bgcolor: '#3b82f6', color: 'white', fontSize: 8, height: 20 }}>APP</Button>
              )}
              <Button size="small" onClick={() => { setPrintRouteId(selectedRouteDetails.id); setShowRouteModal(false); }}
                sx={{ borderRadius: '6px', fontWeight: 'bold', bgcolor: 'white', color: '#0f172a', fontSize: 8, height: 20 }}>REMITO</Button>
              <IconButton size="small" onClick={() => { setShowRouteModal(false); setSelectedRouteDetails(null); }} sx={{ color: 'white' }}><CloseIcon sx={{ fontSize: 14 }} /></IconButton>
            </Box>
          </Box>
          <Box sx={{ p: 1.5, flex: 1, overflowY: 'auto' }}>
            {loadingRouteDetails || !selectedRouteDetails ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={20} /></Box>
            ) : (
              <Box>
                <Box sx={{ display: 'flex', gap: 1, mb: 1.5, flexWrap: 'wrap' }}>
                  <Paper sx={{ flex: 1, minWidth: 120, p: 0.8, bgcolor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <Typography sx={{ color: '#64748b', fontWeight: 900, display: 'block', mb: 0.3, fontSize: 7 }}>VEHÍCULO</Typography>
                    <Typography sx={{ fontWeight: 900, fontSize: 9 }}>{selectedRouteDetails.vehicle_plate || 'Sin asignar'}</Typography>
                    <Typography sx={{ color: '#64748b', fontSize: 7 }}>{selectedRouteDetails.driver_name || 'Sin Asignar'}</Typography>
                  </Paper>
                  <Paper sx={{ flex: 1, minWidth: 120, p: 0.8, bgcolor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <Typography sx={{ color: '#64748b', fontWeight: 900, display: 'block', mb: 0.3, fontSize: 7 }}>SALIDA</Typography>
                    <Typography sx={{ fontWeight: 900, fontSize: 9 }}>{new Date(selectedRouteDetails.departure_date).toLocaleDateString('es-AR', { weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</Typography>
                    <Typography sx={{ color: '#64748b', fontSize: 7 }}>{selectedRouteDetails.status.toUpperCase()}</Typography>
                  </Paper>
                  <Paper sx={{ flex: 1, minWidth: 120, p: 0.8, bgcolor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                    <Typography sx={{ color: '#64748b', fontWeight: 900, display: 'block', mb: 0.3, fontSize: 7 }}>TOTAL</Typography>
                    <Typography sx={{ fontWeight: 900, fontSize: 9 }}>{selectedRouteDetails.items?.length || 0} Paradas</Typography>
                    <Typography sx={{ color: '#64748b', fontSize: 7 }}>{selectedRouteDetails.total_weight_kg}kg / {selectedRouteDetails.total_volume_m3}m³</Typography>
                  </Paper>
                </Box>
                <Typography sx={{ fontWeight: 900, mb: 1, fontSize: 9 }}>CIRCUITO DE ENTREGAS</Typography>
                <Box sx={{ display: 'flex', flexDirection: { xs: 'column', lg: 'row' }, gap: 1.5 }}>
                  <Box sx={{ flex: 1 }}>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                      {selectedRouteDetails.items?.map((item: any) => (
                        <Paper key={item.id} sx={{ p: 0.8, borderRadius: '8px', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: 1 }}>
                          <Box sx={{ width: 20, height: 20, borderRadius: '50%', bgcolor: item.status === 'completed' ? '#10b981' : (item.status === 'failed' ? '#ef4444' : '#3b82f6'), color: 'white', display: 'flex', justifyContent: 'center', alignItems: 'center', fontWeight: 900, fontSize: 9, flexShrink: 0 }}>
                            {item.sequence_order}
                          </Box>
                          <Box sx={{ flex: 1 }}>
                            <Typography sx={{ fontWeight: 900, fontSize: 8 }}>{item.customer_name || 'Cliente'}</Typography>
                            <Typography sx={{ color: '#64748b', display: 'flex', alignItems: 'center', gap: 0.3, fontSize: 7 }}>
                              <PinIcon sx={{ fontSize: 9 }} /> {item.customer_address?.substring(0, 35) || 'Sin Dirección'}
                            </Typography>
                          </Box>
                          <Chip label={item.status === 'completed' ? 'OK' : (item.status === 'failed' ? 'X' : '...')} size="small"
                            sx={{ fontWeight: 900, bgcolor: item.status === 'completed' ? '#d1fae5' : (item.status === 'failed' ? '#fee2e2' : '#fef3c7'), color: item.status === 'completed' ? '#059669' : (item.status === 'failed' ? '#ef4444' : '#d97706'), height: 16, fontSize: 7 }} />
                        </Paper>
                      ))}
                    </Box>
                  </Box>
                  <Box sx={{ flex: 1, minHeight: 250 }}>
                    <Paper sx={{ height: '100%', borderRadius: '12px', overflow: 'hidden', position: 'relative', border: '1px solid #e2e8f0' }}>
                      {isMapLoaded ? (
                        <div ref={detailMapRef} style={{ width: '100%', height: '100%' }} />
                      ) : (
                        <Box sx={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: '#f8fafc', fontSize: 8 }}>
                          {mapLoadError ? 'Error cargando mapa' : 'Cargando mapa...'}
                        </Box>
                      )}
                    </Paper>
                  </Box>
                </Box>
              </Box>
            )}
          </Box>
        </Box>
      </Modal>

      {/* PRINTABLE ROUTE */}
      {printRouteId && <PrintableRoute routeId={printRouteId} onClose={() => setPrintRouteId(null)} />}
    </Box>
  );
};

export default TMSDashboard;
