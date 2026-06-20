import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { 
  Box, Typography, Button, Paper, CircularProgress, Chip, TextField, IconButton 
} from '@mui/material';
import { 
  LocalShipping as TruckIcon,
  CheckCircle as CheckIcon,
  Cancel as CancelIcon,
  Navigation as NavIcon,
  WhatsApp as WaIcon,
  ExitToApp as LogoutIcon,
  FormatListBulleted as ListIcon,
  Refresh as RefreshIcon
} from '@mui/icons-material';
import { useToast } from '../Toast';

export default function DriverApp() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const baseURL = import.meta.env.VITE_API_URL || '/api';

  const [token, setToken] = useState<string | null>(localStorage.getItem('driver_token'));
  const [driverData, setDriverData] = useState<any>(JSON.parse(localStorage.getItem('driver_data') || 'null'));
  
  // Views: 'login', 'dashboard', 'route'
  const [view, setView] = useState<'login' | 'dashboard' | 'route'>(token ? (id ? 'route' : 'dashboard') : 'login');
  
  // Login State
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  // Data State
  const [myRoutes, setMyRoutes] = useState<any[]>([]);
  const [route, setRoute] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  // Sync token changes
  useEffect(() => {
      if (token) {
          if (id) {
              setView('route');
              fetchRoute(id);
          } else {
              setView('dashboard');
              fetchMyRoutes();
          }
      } else {
          setView('login');
      }
  }, [id, token]);

  // Geolocation effect for active route
  useEffect(() => {
    let watchId: number;
    if (view === 'route' && route && route.status === 'in_transit' && token) {
      if (navigator.geolocation) {
        watchId = navigator.geolocation.watchPosition(
          (position) => {
            const { latitude, longitude } = position.coords;
            axios.put(`${baseURL}/driver/routes/${route.id}/location`, { lat: latitude, lng: longitude }, {
                headers: { 'Authorization': `Bearer ${token}` }
            }).catch(console.error);
          },
          (error) => {
            console.error('Error obteniendo ubicación', error);
          },
          { enableHighAccuracy: true, maximumAge: 10000, timeout: 5000 }
        );
      }
    }
    return () => {
      if (watchId) navigator.geolocation.clearWatch(watchId);
    };
  }, [route?.status, view, token]);

  const handleLogin = async (e: React.FormEvent) => {
      e.preventDefault();
      setLoginLoading(true);
      try {
          const res = await axios.post(`${baseURL}/driver/login`, { username, password });
          const { token, driver } = res.data;
          localStorage.setItem('driver_token', token);
          localStorage.setItem('driver_data', JSON.stringify(driver));
          setToken(token);
          setDriverData(driver);
          if (id) {
              setView('route');
          } else {
              setView('dashboard');
          }
          showToast('Sesión iniciada', 'success');
      } catch (err: any) {
          showToast(err.response?.data?.error || 'Credenciales inválidas', 'error');
      } finally {
          setLoginLoading(false);
      }
  };

  const handleLogout = () => {
      localStorage.removeItem('driver_token');
      localStorage.removeItem('driver_data');
      setToken(null);
      setDriverData(null);
      setView('login');
  };

  const fetchMyRoutes = async () => {
      setLoading(true);
      try {
          const res = await axios.get(`${baseURL}/driver/my-routes`, {
              headers: { 'Authorization': `Bearer ${token}` }
          });
          setMyRoutes(res.data);
      } catch (e: any) {
          if (e.response?.status === 401 || e.response?.status === 403) handleLogout();
          else showToast('Error al obtener rutas', 'error');
      } finally {
          setLoading(false);
      }
  };

  const fetchRoute = async (routeId: string) => {
    try {
      setLoading(true);
      const res = await axios.get(`${baseURL}/driver/routes/${routeId}`, {
          headers: { 'Authorization': `Bearer ${token}` }
      });
      setRoute(res.data);
    } catch (e: any) {
        if (e.response?.status === 401 || e.response?.status === 403) handleLogout();
        else showToast('Error al obtener el viaje', 'error');
    } finally {
      setLoading(false);
    }
  };

  const updateRouteStatus = async (status: string) => {
    try {
      await axios.put(`${baseURL}/driver/routes/${route.id}/status`, { status }, {
          headers: { 'Authorization': `Bearer ${token}` }
      });
      fetchRoute(route.id);
    } catch (e) {
      alert('Error actualizando estado del viaje');
    }
  };

  const updateStopStatus = async (stopId: number, status: string) => {
    try {
      await axios.put(`${baseURL}/driver/routes/${route.id}/stops/${stopId}`, { status }, {
          headers: { 'Authorization': `Bearer ${token}` }
      });
      fetchRoute(route.id);
    } catch (e) {
      alert('Error actualizando parada');
    }
  };

  const getStatusColor = (status: string) => {
      switch(status) {
          case 'completed': return '#10b981';
          case 'failed': return '#ef4444';
          case 'in_transit': return '#3b82f6';
          default: return '#f59e0b';
      }
  };

  if (view === 'login') {
      return (
          <Box sx={{ minHeight: '100vh', bgcolor: '#0f172a', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', p: 3, fontFamily: 'sans-serif' }}>
              <Box sx={{ w: '100%', maxWidth: '400px', width: '100%' }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', mb: 4, color: 'white' }}>
                      <TruckIcon sx={{ fontSize: 40, mr: 1 }} />
                      <Typography variant="h4" sx={{ fontWeight: 900, tracking: '-1px' }}>DriverApp</Typography>
                  </Box>
                  <Paper sx={{ p: 4, borderRadius: '24px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)' }}>
                      <Typography variant="h6" sx={{ fontWeight: 900, mb: 3, textAlign: 'center', color: '#1e293b' }}>Portal del Conductor</Typography>
                      <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                          <TextField 
                              label="Usuario" 
                              variant="outlined" 
                              fullWidth 
                              required
                              value={username}
                              onChange={(e) => setUsername(e.target.value)}
                              sx={{ '& .MuiOutlinedInput-root': { borderRadius: '12px' } }}
                          />
                          <TextField 
                              label="Contraseña" 
                              type="password" 
                              variant="outlined" 
                              fullWidth 
                              required
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              sx={{ '& .MuiOutlinedInput-root': { borderRadius: '12px' } }}
                          />
                          <Button 
                              type="submit" 
                              variant="contained" 
                              size="large"
                              disabled={loginLoading}
                              sx={{ mt: 2, py: 2, borderRadius: '16px', bgcolor: '#3b82f6', fontWeight: 900 }}
                          >
                              {loginLoading ? 'ACCEDIENDO...' : 'INGRESAR'}
                          </Button>
                      </form>
                  </Paper>
                  <Typography variant="caption" sx={{ color: '#94a3b8', display: 'block', textAlign: 'center', mt: 2 }}>Si olvidaste tu clave, pídela al Administrador del TMS.</Typography>
                  <Typography variant="caption" sx={{ color: '#64748b', display: 'block', textAlign: 'center', mt: 2 }}>
                      SendaSoft Logistics © 2026
                  </Typography>
              </Box>
          </Box>
      );
  }

  if (view === 'dashboard') {
      return (
          <Box sx={{ minHeight: '100vh', bgcolor: '#f1f5f9', pb: 10, fontFamily: 'sans-serif' }}>
              <Box sx={{ bgcolor: '#0f172a', color: 'white', p: 3, pt: 5, borderRadius: '0 0 32px 32px', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <Box>
                      <Typography variant="overline" sx={{ opacity: 0.7, letterSpacing: 2, fontWeight: 900 }}>BIENVENIDO</Typography>
                      <Typography variant="h5" sx={{ fontWeight: 900 }}>{driverData?.name}</Typography>
                  </Box>
                  <IconButton onClick={handleLogout} sx={{ color: 'white', bgcolor: 'rgba(255,255,255,0.1)' }}>
                      <LogoutIcon />
                  </IconButton>
              </Box>

              <Box sx={{ p: 3 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 2, ml: 1 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 900, color: '#64748b' }}>TUS VIAJES ACTIVOS</Typography>
                    <IconButton size="small" onClick={fetchMyRoutes} disabled={loading} sx={{ color: '#94a3b8', '&:hover': { color: '#0f172a', bgcolor: 'transparent' } }}>
                      <RefreshIcon sx={{ fontSize: 18 }} />
                    </IconButton>
                  </Box>
                  {loading ? (
                      <Box sx={{ display: 'flex', justifyContent: 'center', p: 5 }}><CircularProgress /></Box>
                  ) : myRoutes.length === 0 ? (
                      <Paper sx={{ p: 5, borderRadius: '24px', textAlign: 'center', border: '1px dashed #cbd5e1', bgcolor: 'transparent' }}>
                          <CheckIcon sx={{ fontSize: 40, color: '#94a3b8', mb: 1 }} />
                          <Typography variant="body1" sx={{ fontWeight: 'bold', color: '#64748b' }}>No tienes viajes pendientes.</Typography>
                      </Paper>
                  ) : (
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          {myRoutes.map(r => (
                              <Paper 
                                key={r.id} 
                                onClick={() => navigate(`/driver/route/${r.id}`)}
                                sx={{ p: 3, borderRadius: '24px', border: '1px solid #e2e8f0', cursor: 'pointer', transition: 'all 0.2s', '&:active': { transform: 'scale(0.98)' } }}
                              >
                                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                                      <Typography variant="h6" sx={{ fontWeight: 900, color: '#0f172a' }}>Ruta #{r.id}</Typography>
                                      <Chip 
                                          label={r.status === 'in_transit' ? 'EN CURSO' : 'LISTA'} 
                                          size="small" 
                                          sx={{ fontWeight: 'bold', bgcolor: r.status === 'in_transit' ? '#dbeafe' : '#fef3c7', color: r.status === 'in_transit' ? '#2563eb' : '#d97706' }} 
                                      />
                                  </Box>
                                  <Typography variant="body2" sx={{ color: '#64748b', display: 'flex', alignItems: 'center', gap: 1 }}>
                                      <TruckIcon fontSize="small" /> {r.vehicle_plate}
                                  </Typography>
                                  <Typography variant="caption" sx={{ color: '#94a3b8', display: 'block', mt: 2 }}>
                                      Asignado el: {new Date(r.created_at).toLocaleDateString('es-AR', { day: '2-digit', month: 'short' })}
                                  </Typography>
                              </Paper>
                          ))}
                      </Box>
                  )}
              </Box>
          </Box>
      );
  }

  // view === 'route'
  if (loading && !route) return <Box sx={{ display: 'flex', justifyContent: 'center', p: 10 }}><CircularProgress /></Box>;
  if (!route) return <Box sx={{ p: 4, textAlign: 'center' }}><Typography>Ruta no encontrada</Typography><Button onClick={() => navigate('/driver')}>Volver</Button></Box>;

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#f1f5f9', pb: 10, fontFamily: 'sans-serif' }}>
      {/* HEADER */}
      <Box sx={{ bgcolor: '#0f172a', color: 'white', p: 3, pt: 5, borderRadius: '0 0 32px 32px', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)' }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <Box>
                <Typography variant="overline" sx={{ opacity: 0.7, letterSpacing: 2, fontWeight: 900 }}>VIAJE ASIGNADO</Typography>
                <Typography variant="h4" sx={{ fontWeight: 900, mb: 2 }}>Ruta #{route.id}</Typography>
            </Box>
            <IconButton onClick={() => navigate('/driver')} sx={{ color: 'white', bgcolor: 'rgba(255,255,255,0.1)' }}>
                <ListIcon />
            </IconButton>
        </Box>
        
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1 }}>
            <Box sx={{ bgcolor: 'rgba(255,255,255,0.1)', p: 1, borderRadius: '12px' }}>
                <TruckIcon />
            </Box>
            <Box>
                <Typography variant="body2" sx={{ fontWeight: 'bold' }}>{route.vehicle_plate}</Typography>
                <Typography variant="caption" sx={{ opacity: 0.7 }}>{route.driver_name}</Typography>
            </Box>
        </Box>
      </Box>

      {/* MAIN ACTION */}
      <Box sx={{ px: 3, mt: -3 }}>
         {route.status === 'optimized' && (
            <Button 
                variant="contained" 
                fullWidth 
                size="large"
                onClick={() => updateRouteStatus('in_transit')}
                sx={{ bgcolor: '#10b981', color: 'white', py: 2, borderRadius: '16px', fontWeight: 900, boxShadow: '0 10px 15px -3px rgba(16, 185, 129, 0.4)' }}
            >
                INICIAR RECORRIDO
            </Button>
         )}
         {route.status === 'in_transit' && (
            <Button 
                variant="contained" 
                fullWidth 
                size="large"
                onClick={() => {
                   if(window.confirm('¿Seguro que desea finalizar este viaje?')) updateRouteStatus('completed');
                }}
                sx={{ bgcolor: '#0f172a', color: 'white', py: 2, borderRadius: '16px', fontWeight: 900, boxShadow: '0 10px 15px -3px rgba(15, 23, 42, 0.4)' }}
            >
                FINALIZAR VIAJE COMPLETO
            </Button>
         )}
         {route.status === 'completed' && (
            <Box sx={{ bgcolor: '#10b981', color: 'white', p: 2, borderRadius: '16px', textAlign: 'center', fontWeight: 900 }}>
                RECORRIDO FINALIZADO
            </Box>
         )}
      </Box>

      {/* STOPS LIST */}
      <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 900, color: '#64748b', ml: 1 }}>PARADAS ({route.items?.length || 0})</Typography>
        
        {route.items?.map((item: any, idx: number) => {
            const isCompleted = item.status === 'completed';
            const isFailed = item.status === 'failed';
            const isPending = !isCompleted && !isFailed;

            return (
                <Paper key={item.id} sx={{ p: 3, borderRadius: '24px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)', opacity: (isCompleted || isFailed) ? 0.6 : 1 }}>
                    <Box sx={{ display: 'flex', gap: 2, mb: 2 }}>
                        <Box sx={{ bgcolor: getStatusColor(item.status), color: 'white', width: 32, height: 32, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, flexShrink: 0 }}>
                            {idx + 1}
                        </Box>
                        <Box sx={{ flex: 1 }}>
                            <Typography variant="body1" sx={{ fontWeight: 900, color: '#0f172a', lineHeight: 1.1 }}>{item.customer_name}</Typography>
                            <Typography variant="body2" sx={{ color: '#64748b', mt: 0.5 }}>{item.customer_address}</Typography>
                            <Typography variant="caption" sx={{ color: '#94a3b8', display: 'block', mt: 0.5 }}>Pedido #{item.sale_order_id}</Typography>
                        </Box>
                    </Box>

                    {/* Navigation Actions */}
                    <Box sx={{ display: 'flex', gap: 1, mb: 3 }}>
                        <Button 
                            variant="outlined" 
                            size="small" 
                            startIcon={<NavIcon />}
                            onClick={() => window.open(`https://waze.com/ul?ll=${item.order_lat},${item.order_lng}&navigate=yes`, '_blank')}
                            sx={{ borderRadius: '10px', flex: 1, fontWeight: 'bold' }}
                        >
                            GPS
                        </Button>
                        <Button 
                            variant="outlined" 
                            size="small" 
                            color="success"
                            startIcon={<WaIcon />}
                            onClick={() => {
                                const msg = encodeURIComponent(`Hola ${item.customer_name || ''}! Tu pedido #${item.sale_order_id} de TalleColor ya está en camino hacia tu domicilio.`);
                                window.open(`https://wa.me/?text=${msg}`, '_blank');
                            }}
                            sx={{ borderRadius: '10px', fontWeight: 'bold' }}
                        >
                            AVISAR
                        </Button>
                    </Box>

                    {/* Status Actions */}
                    {isPending && route.status === 'in_transit' && (
                        <Box sx={{ display: 'flex', gap: 2 }}>
                            <Button 
                                variant="contained" 
                                color="success" 
                                fullWidth 
                                onClick={() => updateStopStatus(item.id, 'completed')}
                                sx={{ py: 1.5, borderRadius: '12px', fontWeight: 900 }}
                            >
                                ENTREGADO
                            </Button>
                            <Button 
                                variant="contained" 
                                color="error" 
                                onClick={() => updateStopStatus(item.id, 'failed')}
                                sx={{ py: 1.5, borderRadius: '12px', fontWeight: 900, minWidth: '80px' }}
                            >
                                <CancelIcon />
                            </Button>
                        </Box>
                    )}
                    
                    {isCompleted && <Chip icon={<CheckIcon />} label="ENTREGA EXITOSA" color="success" sx={{ fontWeight: 'bold', width: '100%', py: 2, borderRadius: '12px' }} />}
                    {isFailed && <Chip icon={<CancelIcon />} label="ENTREGA FALLIDA" color="error" sx={{ fontWeight: 'bold', width: '100%', py: 2, borderRadius: '12px' }} />}
                </Paper>
            );
        })}
      </Box>
    </Box>
  );
}
