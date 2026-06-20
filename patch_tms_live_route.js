const fs = require('fs');
const file = 'client/src/components/Logistics/TMSDashboard.tsx';
let code = fs.readFileSync(file, 'utf8');

// 1. Add state for live route
code = code.replace(
    "const [loadingRouteDetails, setLoadingRouteDetails] = useState(false);",
    "const [loadingRouteDetails, setLoadingRouteDetails] = useState(false);\n  const [liveRoutePolyline, setLiveRoutePolyline] = useState<[number, number][]>([]);"
);

// 2. Add useEffect to calculate live route
const useEffectLiveRoute = `
  useEffect(() => {
      const fetchLiveRoute = async () => {
          if (!selectedRouteDetails || !selectedRouteDetails.current_lat || !selectedRouteDetails.current_lng) {
              setLiveRoutePolyline([]);
              return;
          }
          
          const pendingStops = selectedRouteDetails.items?.filter((i: any) => i.status === 'pending') || [];
          const nextStop = pendingStops.length > 0 ? pendingStops[0] : null;
          
          if (!nextStop || !nextStop.order_lat || !nextStop.order_lng) {
              setLiveRoutePolyline([]);
              return;
          }

          try {
              const res = await axios.get(\`http://router.project-osrm.org/route/v1/driving/\${selectedRouteDetails.current_lng},\${selectedRouteDetails.current_lat};\${nextStop.order_lng},\${nextStop.order_lat}?overview=full&geometries=geojson\`);
              if (res.data.code === 'Ok') {
                  const decoded = res.data.routes[0].geometry.coordinates.map((p: any) => [p[1], p[0]] as [number, number]);
                  setLiveRoutePolyline(decoded);
              }
          } catch(e) {}
      };
      fetchLiveRoute();
  }, [selectedRouteDetails?.current_lat, selectedRouteDetails?.current_lng, selectedRouteDetails?.items]);
`;

code = code.replace(
    "useEffect(() => {\n    loadData();\n  }, []);",
    useEffectLiveRoute + "\n  useEffect(() => {\n    loadData();\n  }, []);"
);

// We need to import axios if not imported
if (!code.includes("import axios")) {
    code = code.replace(
        "import { api, extractRows } from '../../services/api';",
        "import { api, extractRows } from '../../services/api';\nimport axios from 'axios';"
    );
}

// 3. Fix the Truck Icon and the Polyline in the map
const oldLiveTruckStr = /\{selectedRouteDetails\.current_lat && selectedRouteDetails\.current_lng && \([\s\S]*?className="live-route-line"[\s\S]*?\/>\s*\);\s*\}\s*return null;\s*\}\)\(\)\}\s*<Marker[\s\S]*?iconAnchor: \[18, 36\]\s*\}\)\}[\s\S]*?<\/Marker>\s*<\/>\s*\)\}/;

const newLiveTruckStr = `{selectedRouteDetails.current_lat && selectedRouteDetails.current_lng && (
                                              <>
                                                  {liveRoutePolyline.length > 0 && (
                                                      <Polyline 
                                                          positions={liveRoutePolyline} 
                                                          color="#3b82f6" 
                                                          weight={5} 
                                                          dashArray="10, 10" 
                                                          className="live-route-line"
                                                      />
                                                  )}
                                                  <Marker 
                                                      position={[Number(selectedRouteDetails.current_lat), Number(selectedRouteDetails.current_lng)]} 
                                                      icon={L.divIcon({
                                                          html: \`<div style="background-color: #0f172a; color: white; border-radius: 8px; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; border: 2px solid white; box-shadow: 0 4px 10px rgba(0,0,0,0.4);"><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 17h4V5H2v12h3"/><path d="M20 17h2v-3.34a4 4 0 0 0-1.17-2.83L19 9h-5"/><path d="M14 17h1"/><circle cx="7.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg></div>\`,
                                                          className: 'custom-truck-icon',
                                                          iconSize: [36, 36],
                                                          iconAnchor: [18, 36]
                                                      })}
                                                  >
                                                      <Popup>
                                                          <Typography variant="subtitle2">📍 Ubicación en Vivo</Typography>
                                                          <Typography variant="caption">Actualizado: {new Date(selectedRouteDetails.last_location_update).toLocaleTimeString('es-AR')}</Typography>
                                                      </Popup>
                                                  </Marker>
                                              </>
                                          )}`;

code = code.replace(oldLiveTruckStr, newLiveTruckStr);

fs.writeFileSync(file, code);
