import React, { useState, useEffect } from 'react';
import { api, extractRows } from '../../services/api';
import { 
  Box, Grid, Paper, Typography, Button, IconButton, 
  Tooltip, Modal, TextField, MenuItem, CircularProgress,
  Zoom, Badge, Chip
} from '@mui/material';
import { useThemeColors } from '../../hooks/useThemeColors';
import { 
  Add as AddIcon, 
  Close as XIcon, 
  Apps as GridIcon, 
  Layers as LayersIcon,
  Settings as SettingsIcon,
  MoreVert as MoreIcon,
  Inventory as StockIcon,
  InfoOutlined as InfoIcon,
  AutoGraph as SmartIcon,
  QrCodeScanner as QrCodeScannerIcon,
  RemoveCircle as RemoveIcon,
  MoveToInbox as InboxIcon
} from '@mui/icons-material';

// const API_BASE = ...

const WarehouseInteractiveMap: React.FC = () => {
  const tc = useThemeColors();
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [selectedWarehouse, setSelectedWarehouse] = useState<number | ''>('');
  const [locations, setLocations] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [openModal, setOpenModal] = useState(false);
  const [formData, setFormData] = useState({ code: '', name: '', x: 0, y: 0, level: 0 });
  const [config, setConfig] = useState({ aisles: 4, sections: 10, levels: 5, capacityPerLevel: 100 });
  const [showConfig, setShowConfig] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState<any>(null);
  const [storageData, setStorageData] = useState<any>({ sku: '', qty: 1, targetLevel: 0 });
  const [filterLevel, setFilterLevel] = useState<number | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isStoring, setIsStoring] = useState(false);

  const [showSmartModal, setShowSmartModal] = useState(false);
  const [smartCart, setSmartCart] = useState<{sku: string, qty: number}[]>([]);
  const [currentSku, setCurrentSku] = useState('');
  const [currentQty, setCurrentQty] = useState(1);
  const [smartPlan, setSmartPlan] = useState<any>(null);
  const [isPlanning, setIsPlanning] = useState(false);

  const [removeModalOpen, setRemoveModalOpen] = useState(false);
  const [removeData, setRemoveData] = useState({ locationId: 0, level: 0, code: '', sku: '', maxQty: 0, qty: 1, reason: '' });
  const [inboundQueue, setInboundQueue] = useState<any[]>([]);
  const [showInboundQueue, setShowInboundQueue] = useState(false);

  useEffect(() => {
    loadWarehouses();
  }, []);

  useEffect(() => {
    if (selectedWarehouse) {
      const wh = warehouses.find(w => w.id === selectedWarehouse);
      if (wh) {
        setConfig({
          aisles: wh.aisles_count ?? 2,
          sections: wh.sections_count ?? 5,
          levels: wh.levels_count ?? 2,
          capacityPerLevel: wh.capacity_per_level ?? 100
        });
      }
      loadLocations();
    }
  }, [selectedWarehouse]);

  const loadWarehouses = async () => {
    try {
      const res = await api.get('/warehouses');
      setWarehouses(res.data);
      if (res.data.length > 0) setSelectedWarehouse(res.data[0].id);
    } catch (e) {
      console.error('Error loading warehouses');
    }
  };

  const loadLocations = async () => {
    setLoading(true);
    try {
      const [resLocs, resQueue] = await Promise.all([
        api.get(`/logistics/locations?warehouse_id=${selectedWarehouse}`),
        api.get(`/logistics/inbound-queue?warehouse_id=${selectedWarehouse}`)
      ]);
      setLocations(resLocs.data);
      setInboundQueue(resQueue.data);
    } catch (e) {
      console.error('Error loading locations and queue');
    } finally {
      setLoading(false);
    }
  };

  
  const handleAddSmartCart = async (e: React.FormEvent) => {
      e.preventDefault();
      const skuToValidate = currentSku.trim();
      if (!skuToValidate || currentQty <= 0) return;

      // Validate SKU via dedicated validation endpoint
      try {
          const res = await api.get(`/logistics/validate-sku?sku=${encodeURIComponent(skuToValidate)}`);
          const theArticle = res.data;
          
          if (!theArticle) {
              alert('VALIDACIÓN FALLIDA: El artículo escaneado no existe en el catálogo maestro.');
              return;
          }

          // Validate warehouse type against article type to prevent user wasting time
          const currentWarehouse = warehouses.find((w: any) => w.id === selectedWarehouse);
          if (currentWarehouse && currentWarehouse.type !== theArticle.type) {
             alert(`RESTRICCIÓN DE ALMACÉN: No puedes ingresar un artículo tipo [${theArticle.type}] en un depósito tipo [${currentWarehouse.type}].`);
             return;
          }

          const existing = smartCart.find(i => i.sku.toLowerCase() === skuToValidate.toLowerCase());
          if (existing) {
              setSmartCart(smartCart.map(i => i.sku.toLowerCase() === skuToValidate.toLowerCase() ? { ...i, qty: i.qty + currentQty } : i));
          } else {
              setSmartCart([...smartCart, { sku: skuToValidate.toUpperCase(), qty: currentQty }]);
          }
          setCurrentSku('');
          setCurrentQty(1);

      } catch(err: any) {
          alert(`Error de validación: ${err.response?.data?.error || 'No encontrado en el servidor.'}`);
      }
  };

  const handleRemoveSmartCart = (sku: string) => {
      setSmartCart(smartCart.filter(i => i.sku !== sku));
  };

  const handleSmartPlan = async () => {
      if (smartCart.length === 0) return alert('Agregue artículos al listado.');
      setIsPlanning(true);
      try {
          const res = await api.post('/logistics/smart-putaway/plan', {
              warehouse_id: selectedWarehouse,
              items: smartCart,
              capacity_per_level: config.capacityPerLevel || 100,
              grid_config: config
          });
          setSmartPlan(res.data);
      } catch (e: any) {
          alert(e.response?.data?.error || 'Error al planificar el almacenamiento.');
      } finally {
          setIsPlanning(false);
      }
  };

  const handleExecuteSmartPlan = async () => {
      if (!smartPlan) return;
      setLoading(true);
      try {
          await api.post('/logistics/smart-putaway/execute', {
              plan: smartPlan.plan,
              warehouse_id: selectedWarehouse
          });
          setShowSmartModal(false);
          setSmartPlan(null);
          setSmartCart([]);
          loadLocations();
          alert('Almacenamiento Inteligente ejecutado con éxito.');
      } catch (e: any) {
          alert(e.response?.data?.error || 'Error al ejecutar el plan.');
      } finally {
          setLoading(false);
      }
  };

  const handleConfirmStorage = async (targetLevel: number) => {
    const skuToValidate = storageData.sku?.trim();
    if (!skuToValidate) {
      alert('Por favor, escanee un artículo primero.');
      return;
    }
    setLoading(true);
    try {
      // Validate SKU via dedicated validation endpoint
      let theArticle;
      try {
          const res = await api.get(`/logistics/validate-sku?sku=${encodeURIComponent(skuToValidate)}`);
          theArticle = res.data;
      } catch(err) {
          alert('VALIDACIÓN FALLIDA: El artículo escaneado no existe en el catálogo maestro.');
          setLoading(false);
          return;
      }

      // Validate warehouse type against article type on frontend to prevent ghost locations
      const currentWarehouse = warehouses.find((w: any) => w.id === selectedWarehouse);
      if (currentWarehouse && theArticle && currentWarehouse.type !== theArticle.type) {
         alert(`RESTRICCIÓN DE ALMACÉN: No puedes ingresar un artículo tipo [${theArticle.type}] en un depósito tipo [${currentWarehouse.type}].`);
         setLoading(false);
         return;
      }

      let finalLocationId = null;
      const existingLoc = selectedLocation.locations.find((l: any) => Number(l.level) === targetLevel);
      
      if (existingLoc) {
        finalLocationId = existingLoc.id;
      } else {
        // Create it on the fly
        try {
          const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
          const codeName = `P${alphabet[selectedLocation.y]}-C${selectedLocation.x + 1}-L${targetLevel}`;
          const res = await api.post('/logistics/locations', {
            warehouse_id: selectedWarehouse,
            code: codeName,
            name: codeName,
            x_coord: selectedLocation.x,
            y_coord: selectedLocation.y,
            level: targetLevel
          });
          finalLocationId = res.data.id;
        } catch (e: any) {
          alert('Error creando nueva ubicación de nivel: ' + (e.response?.data?.error || e.message));
          setLoading(false);
          return;
        }
      }

      await api.post('/logistics/storage', {
        location_id: finalLocationId,
        sku: storageData.sku,
        quantity: storageData.qty
      });
      
      alert('ALMACENAMIENTO EXITOSO: Producto validado y registrado en estantería.');
      setIsStoring(false);
      setStorageData({ sku: '', qty: 1 });
      loadLocations();
    } catch (e: any) {
      alert(`Error en almacenamiento: ${e.response?.data?.error || e.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenRemoveModal = (item: any) => {
      setRemoveData({
          locationId: item.locId,
          level: item.level,
          code: item.code,
          sku: item.sku,
          maxQty: item.qty,
          qty: 1,
          reason: ''
      });
      setRemoveModalOpen(true);
  };

  const handleRemoveStock = async () => {
      if (removeData.qty <= 0 || removeData.qty > removeData.maxQty) {
          alert(`Cantidad inválida. Máximo disponible: ${removeData.maxQty}`);
          return;
      }
      if (!removeData.reason.trim()) {
          alert('Por favor ingrese un motivo para la eliminación.');
          return;
      }
      
      setLoading(true);
      try {
          await api.post('/logistics/remove-stock', {
              location_id: removeData.locationId,
              sku: removeData.sku,
              quantity: removeData.qty,
              reason: removeData.reason
          });
          alert('Stock retirado exitosamente.');
          setRemoveModalOpen(false);
          loadLocations();
      } catch (e: any) {
          alert(e.response?.data?.error || 'Error al retirar el stock.');
      } finally {
          setLoading(false);
      }
  };

  const handleCreateLocation = async () => {
    if (!selectedWarehouse) {
      alert('Error: Debe seleccionar un depósito antes de crear ubicaciones.');
      return;
    }
    if (!formData.code) {
      alert('Error: Debe ingresar un código (Barcode) para la ubicación.');
      return;
    }

    try {
      console.log('Creating location with payload:', {
        warehouse_id: selectedWarehouse,
        ...formData
      });

      await api.post('/logistics/locations', {
        warehouse_id: selectedWarehouse,
        code: formData.code,
        name: formData.name,
        x_coord: formData.x,
        y_coord: formData.y,
        level: formData.level
      });
      setOpenModal(false);
      loadLocations();
    } catch (e: any) {
      console.error('Error creating location:', e);
      alert(`Error creating location: ${e.response?.data?.error || e.message}`);
    }
  };

  // Modern Grid Rendering
  // Modern Grid Rendering with CSS Grid for stability and precision
  const renderGrid = () => {
    const { sections, aisles } = config;
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

    return (
      <Box sx={{ 
        display: 'flex', 
        flexDirection: 'column', 
        gap: 1, 
        mt: 2,
        userSelect: 'none'
      }}>
        {/* X-Axis Labels (Sections/Columns) */}
        <Box sx={{ display: 'grid', gridTemplateColumns: `repeat(${sections}, 1fr)`, ml: '40px', mb: 1 }}>
          {Array.from({ length: sections }).map((_, i) => (
            <Typography key={i} variant="caption" sx={{ textAlign: 'center', color: tc.textSec, fontWeight: 800 }}>
              C{i + 1}
            </Typography>
          ))}
        </Box>

        <Box sx={{ display: 'flex', gap: 1 }}>
          {/* Y-Axis Labels (Aisles) */}
          <Box sx={{ 
            display: 'grid', 
            gridTemplateRows: `repeat(${aisles}, 1fr)`,
            gap: 1.5,
            minWidth: '40px', 
            py: 2,
            border: '1px solid transparent'
          }}>
            {Array.from({ length: aisles }).map((_, i) => (
              <Box key={i} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
                <Typography variant="caption" sx={{ color: tc.textSec, fontWeight: 800, pr: 1.5 }}>
                  P{alphabet[i] || i + 1}
                </Typography>
              </Box>
            ))}
          </Box>

          {/* Actual Grid Content */}
          <Box sx={{ 
            flex: 1,
            display: 'grid', 
            gridTemplateColumns: `repeat(${sections}, 1fr)`, 
            gridTemplateRows: `repeat(${aisles}, 1fr)`,
            gap: 1.5,
            bgcolor: 'rgba(0,0,0,0.02)',
            p: 2,
            borderRadius: '16px',
            border: '1px solid var(--border-color)',
            minWidth: 500
          }}>
            {Array.from({ length: aisles * sections }).map((_, index) => {
              const x = index % sections;
              const y = Math.floor(index / sections);
              const locationCount = locations.filter(l => l.x_coord === x && l.y_coord === y).length;
              const isAisle = y % 2 === 1; // Paths between racks

              return (
                <Zoom in={true} style={{ transitionDelay: `${(x + y) * 20}ms` }} key={`${x}-${y}`}>
                  <Paper
                    elevation={locationCount > 0 ? 4 : 0}
                    onClick={() => {
                      const existing = locations.filter(l => l.x_coord === x && l.y_coord === y);
                      if (existing.length > 0) {
                        setSelectedLocation({ x, y, locations: existing });
                        setStorageData({ sku: '', qty: 1, targetLevel: existing[0].level });
                        setFilterLevel('all');
                        setSearchQuery('');
                        setOpenModal(true);
                      } else {
                        setFormData({ ...formData, x, y, level: 0 });
                        setSelectedLocation(null);
                        setOpenModal(true);
                      }
                    }}
                    sx={{
                      aspectRatio: '1/1',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      position: 'relative',
                      overflow: 'hidden',
                      transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                      background: locationCount > 0 
                        ? `linear-gradient(135deg, var(--brand-primary) 0%, var(--accent) 100%)`
                        : isAisle 
                          ? 'rgba(0,0,0,0.03)' 
                          : tc.bg,
                      border: locationCount > 0 
                        ? 'none' 
                        : isAisle 
                          ? 'none' 
                          : '1px dashed var(--border-color)',
                      '&:hover': {
                        transform: 'scale(1.05)',
                        zIndex: 10,
                        boxShadow: '0 12px 24px var(--shadow-color, rgba(0,0,0,0.2))',
                        background: locationCount > 0 
                          ? `linear-gradient(135deg, var(--accent) 0%, var(--brand-primary) 100%)`
                          : 'var(--accent-glow)'
                      }
                    }}
                  >
                    {locationCount > 0 ? (
                      <>
                        <Typography variant="caption" sx={{ fontWeight: 900, fontSize: '0.7rem', color: 'white' }}>
                          P{alphabet[y]} C{x+1}
                        </Typography>
                        <Badge badgeContent={locationCount} color="error" sx={{ '& .MuiBadge-badge': { fontSize: 10, height: 16, minWidth: 16 } }}>
                          <StockIcon sx={{ fontSize: '1rem', color: 'white' }} />
                        </Badge>
                      </>
                    ) : !isAisle && (
                      <AddIcon sx={{ fontSize: '0.8rem', color: tc.textSec, opacity: 0.5 }} />
                    )}
                  </Paper>
                </Zoom>
              );
            })}
          </Box>
        </Box>
      </Box>
    );
  };

  const IsometricRack = ({ activeLevels, maxLevels }: { activeLevels: any[], maxLevels: number }) => (
    <Box sx={{ width: 180, height: 220, position: 'relative', perspective: '1000px', display: 'flex', alignItems: 'flex-end', gap: 2 }}>
      <Box sx={{ position: 'relative', width: 100, height: '100%' }}>
        {Array.from({ length: maxLevels }).map((_, i) => {
          const isOccupied = activeLevels.find(l => l.level === i);
          return (
            <Box 
              key={i}
              sx={{ 
                position: 'absolute', 
                bottom: i * 36, 
                left: 0, 
                width: '100%', 
                height: 28, 
                bgcolor: isOccupied ? (i > 2 ? '#ef4444' : '#10b981') : 'rgba(255,255,255,0.05)',
                border: `1.5px solid ${isOccupied ? 'rgba(255,255,255,0.3)' : 'var(--border-color)'}`,
                transform: 'rotateX(45deg) rotateZ(-15deg)',
                transition: 'all 0.4s',
                boxShadow: isOccupied ? `0 8px 15px ${i > 2 ? '#ef444444' : '#10b98144'}` : 'none',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'white',
                fontSize: '9px',
                fontWeight: 900,
                opacity: isOccupied ? 1 : 0.3
              }}
            >
              LEVEL {i}
            </Box>
          );
        })}
        {/* Support Pillars */}
        <Box sx={{ position: 'absolute', bottom: 0, left: -5, width: 6, height: '100%', bgcolor: tc.textSec, opacity: 0.3, borderRadius: '2px' }} />
        <Box sx={{ position: 'absolute', bottom: 0, right: -5, width: 6, height: '100%', bgcolor: tc.textSec, opacity: 0.3, borderRadius: '2px' }} />
      </Box>

      {/* Quantities Labeling */}
      <Box sx={{ display: 'flex', flexDirection: 'column-reverse', height: '100%', justifyContent: 'flex-start', pb: 1, gap: '14px' }}>
         {Array.from({ length: maxLevels }).map((_, i) => {
           const levelData = activeLevels.filter(l => l.level === i);
           const totalQty = levelData.reduce((acc, l) => acc + Number(l.current_stock || 0), 0);
           return (
             <Box key={i} sx={{ display: 'flex', alignItems: 'center', gap: 1, minHeight: '22px' }}>
                <Typography variant="caption" sx={{ fontWeight: 900, color: totalQty > 0 ? 'var(--brand-primary)' : tc.textSec, fontSize: '0.65rem' }}>
                  {totalQty > 0 ? `${totalQty} UB` : '—'}
                </Typography>
                {totalQty > 0 && <Box sx={{ width: 4, height: 4, borderRadius: '50%', bgcolor: i > 2 ? '#ef4444' : '#10b981' }} />}
             </Box>
           );
         })}
      </Box>
    </Box>
  );


  return (
    <Box sx={{ p: 4, bgcolor: tc.bg, minHeight: '100vh', color: 'var(--text-primary)' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 4 }}>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 800, background: 'linear-gradient(45deg, var(--brand-primary), var(--accent))', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            WMS Interactivo
          </Typography>
          <Typography variant="body2" sx={{ color: tc.textSec }}>Gestión de posiciones binarias y optimización de estantería</Typography>
        </Box>
        
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
          <TextField
            select
            size="small"
            label="Seleccionar Depósito"
            value={selectedWarehouse || ''}
            onChange={(e) => setSelectedWarehouse(Number(e.target.value))}
            sx={{ 
              width: 250, 
              '& .MuiOutlinedInput-root': { 
                borderRadius: '12px', bgcolor: 'var(--bg-surface)',
                '& fieldset': { borderColor: 'var(--border-color)' }
              }
            }}
          >
            {warehouses.map(w => <MenuItem key={w.id} value={w.id}>{w.name}</MenuItem>)}
            {warehouses.length === 0 && <MenuItem disabled>No hay depósitos</MenuItem>}
          </TextField>

          <Button 
            variant="outlined" 
            startIcon={<SettingsIcon />} 
            sx={{ borderRadius: '12px', color: 'var(--text-primary)', borderColor: 'var(--border-color)' }}
            onClick={() => setShowConfig(!showConfig)}
          >
            Parámetros
          </Button>
          
          <Button 
            variant="contained" 
            startIcon={<SmartIcon />} 
            sx={{ borderRadius: '12px', bgcolor: '#8b5cf6', '&:hover': { bgcolor: '#7c3aed' } }}
            onClick={() => setShowSmartModal(true)}
          >
            Almacenamiento Inteligente
          </Button>

          <Button 
            variant="contained" 
            startIcon={<AddIcon />} 
            sx={{ borderRadius: '12px', bgcolor: 'var(--brand-primary)', '&:hover': { bgcolor: 'var(--brand-secondary)' } }}
            onClick={() => { setFormData({ code: '', name: '', x: 0, y: 0, level: 0 }); setSelectedLocation(null); setOpenModal(true); }}
          >
            Nueva Ubicación
          </Button>
        </Box>
      </Box>

      {showConfig && (
        <Paper sx={{ p: 3, mb: 4, borderRadius: '24px', bgcolor: 'var(--bg-surface)', border: '1px solid var(--border-color)', animation: 'slideDown 0.3s' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: "bold" }} gutterBottom>Configuración de Grilla del Depósito</Typography>
          <Typography variant="caption" sx={{ color: tc.textSec, display: 'block', mb: 2 }}>
            Los valores se persisten en la configuración del depósito. Al achicar, se verifica que no haya stock en las posiciones a eliminar.
          </Typography>
          <Box sx={{ display: 'flex', gap: 4, mt: 2 }}>
            <Box sx={{ flex: 1 }}>
              <Typography variant="caption" sx={{ display: "block", fontWeight: 700 }}>Pasillos (Aisles)</Typography>
              <TextField type="number" size="small" fullWidth value={config.aisles} onChange={(e) => setConfig({...config, aisles: Number(e.target.value)})} slotProps={{ htmlInput: { min: 1 } }} />
            </Box>
            <Box sx={{ flex: 1 }}>
              <Typography variant="caption" sx={{ display: "block", fontWeight: 700 }}>Columnas (Bays)</Typography>
              <TextField type="number" size="small" fullWidth value={config.sections} onChange={(e) => setConfig({...config, sections: Number(e.target.value)})} slotProps={{ htmlInput: { min: 1 } }} />
            </Box>
            <Box sx={{ flex: 1 }}>
              <Typography variant="caption" sx={{ display: "block", fontWeight: 700 }}>Niveles (Levels)</Typography>
              <TextField type="number" size="small" fullWidth value={config.levels} onChange={(e) => setConfig({...config, levels: Number(e.target.value)})} slotProps={{ htmlInput: { min: 1 } }} />
            </Box>
            <Box sx={{ flex: 1 }}>
              <Typography variant="caption" sx={{ display: "block", fontWeight: 700 }}>Capacidad x Nivel</Typography>
              <TextField type="number" size="small" fullWidth value={config.capacityPerLevel} onChange={(e) => setConfig({...config, capacityPerLevel: Number(e.target.value)})} slotProps={{ htmlInput: { min: 1 } }} />
            </Box>
            <Box sx={{ flex: 0.5, display: 'flex', alignItems: 'flex-end' }}>
              <Button 
                variant="contained" 
                fullWidth 
                sx={{ borderRadius: '12px', bgcolor: '#10b981' }}
                onClick={async () => {
                  const wh = warehouses.find(w => w.id === selectedWarehouse);
                  if (!wh) return;
                  const oldAisles = wh.aisles_count ?? 2;
                  const oldSections = wh.sections_count ?? 5;
                  if (config.aisles < oldAisles || config.sections < oldSections) {
                    const removed = locations.filter(l => 
                      (config.aisles < oldAisles && l.y_coord >= config.aisles) ||
                      (config.sections < oldSections && l.x_coord >= config.sections)
                    );
                    const withStock = removed.filter(l => Number(l.current_stock || 0) > 0);
                    if (withStock.length > 0) {
                      alert(`No se puede achicar: ${withStock.length} ubicación(es) fuera de la nueva grilla tienen stock. Retiré el stock primero o reubique la mercadería.`);
                      return;
                    }
                  }
                  try {
                    await api.put(`/warehouses/${selectedWarehouse}`, {
                      name: wh.name,
                      type: wh.type,
                      is_default: wh.is_default,
                      pto_vta_remito: wh.pto_vta_remito || 1,
                      uses_wms: wh.uses_wms !== false,
                      aisles_count: config.aisles,
                      sections_count: config.sections,
                      levels_count: config.levels,
                      capacity_per_level: config.capacityPerLevel
                    });
                    const updated = warehouses.map(w => w.id === selectedWarehouse ? { ...w, aisles_count: config.aisles, sections_count: config.sections, levels_count: config.levels, capacity_per_level: config.capacityPerLevel } : w);
                    setWarehouses(updated);
                    setShowConfig(false);
                    loadLocations();
                  } catch (e: any) {
                    alert('Error al guardar configuración: ' + (e.response?.data?.error || e.message));
                  }
                }}
              >
                Guardar
              </Button>
            </Box>
          </Box>
        </Paper>
      )}

      <Grid container spacing={4}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Paper 
            sx={{ 
              p: 3, borderRadius: '24px', bgcolor: 'var(--bg-surface)', 
              border: '1px solid var(--border-color)',
              boxShadow: '0 10px 30px var(--shadow-color, rgba(0,0,0,0.05))'
            }}
          >
            <Box sx={{ mb: 3, display: 'flex', alignItems: 'center', gap: 1 }}>
              <GridIcon sx={{ color: 'var(--brand-primary)' }} />
              <Typography variant="h6" sx={{ color: 'var(--text-primary)' }}>Layout del Depósito</Typography>
              <Tooltip title="Haz click en un espacio vacío para crear una nueva posición binaria">
                <IconButton size="small"><InfoIcon sx={{ fontSize: 18, color: tc.textSec }} /></IconButton>
              </Tooltip>
            </Box>
            
            <Box sx={{ overflowX: 'auto', p: 1 }}>
              {loading ? (
                <Box sx={{ width: '100%', py: 10, display: 'flex', justifyContent: 'center' }}><CircularProgress /></Box>
              ) : renderGrid()}
            </Box>
          </Paper>
        </Grid>

        <Grid size={{ xs: 12, lg: 4 }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <Paper sx={{ p: 3, borderRadius: '24px', bgcolor: 'var(--bg-surface)', border: '1px solid var(--border-color)' }}>
              <Typography variant="h6" gutterBottom sx={{ color: 'var(--text-primary)' }}>Métricas de Espacio</Typography>
              
              {(() => {
                const totalBins = config.aisles * config.sections * config.levels;
                const totalCapacity = totalBins * config.capacityPerLevel;
                const totalStock = locations.reduce((acc, loc) => acc + Number(loc.current_stock || 0), 0);
                const occupancyPercentage = totalCapacity > 0 ? Math.min(100, Math.round((totalStock / totalCapacity) * 100)) : 0;
                
                return (
                  <>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                      <Typography variant="body2" sx={{ color: tc.textSec }}>Ocupación de Unidades</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 'bold', color: 'var(--text-primary)' }}>{occupancyPercentage}%</Typography>
                    </Box>
                    <Box sx={{ height: 8, bgcolor: tc.bg, borderRadius: 4, mb: 3 }}>
                      <Box sx={{ height: '100%', width: `${occupancyPercentage}%`, bgcolor: occupancyPercentage > 90 ? '#ef4444' : 'var(--brand-primary)', borderRadius: 4 }} />
                    </Box>
                    
                    <Typography variant="body2" sx={{ mb: 2, color: tc.textSec }}>Resumen General:</Typography>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                      <Box sx={{ p: 1.5, bgcolor: tc.bg, borderRadius: '12px', display: 'flex', alignItems: 'center', gap: 2 }}>
                        <StockIcon sx={{ color: 'var(--accent)' }} />
                        <Box sx={{ flex: 1 }}>
                          <Typography variant="subtitle2" sx={{ color: 'var(--text-primary)' }}>{totalStock} / {totalCapacity}</Typography>
                          <Typography variant="caption" sx={{ color: tc.textSec }}>Artículos Físicos Almacenados</Typography>
                        </Box>
                      </Box>
                      <Box sx={{ p: 1.5, bgcolor: tc.bg, borderRadius: '12px', display: 'flex', alignItems: 'center', gap: 2 }}>
                        <LayersIcon sx={{ color: 'var(--accent)' }} />
                        <Box sx={{ flex: 1 }}>
                          <Typography variant="subtitle2" sx={{ color: 'var(--text-primary)' }}>{locations.length} / {totalBins}</Typography>
                          <Typography variant="caption" sx={{ color: tc.textSec }}>Niveles (Bins) Asignados</Typography>
                        </Box>
                      </Box>
                    </Box>
                  </>
                );
              })()}
            </Paper>

            <Paper sx={{ p: 3, borderRadius: '24px', bgcolor: 'var(--bg-surface)', border: '1px solid var(--border-color)' }}>
              <Typography variant="h6" gutterBottom sx={{ color: 'var(--text-primary)' }}>Leyenda</Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <Box sx={{ width: 16, height: 16, borderRadius: 1, bgcolor: 'var(--brand-primary)' }} />
                  <Typography variant="body2" sx={{ color: 'var(--text-primary)' }}>Posición Asignada</Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <Box sx={{ width: 16, height: 16, borderRadius: 1, border: '1px dashed var(--text-secondary)' }} />
                  <Typography variant="body2" sx={{ color: 'var(--text-primary)' }}>Espacio Disponible</Typography>
                </Box>
              </Box>
            </Paper>
          </Box>
        </Grid>
      </Grid>

      {/* Enhanced Detail / Create Modal */}
      <Modal 
        open={openModal} 
        onClose={() => setOpenModal(false)}
        sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      >
        <Zoom in={openModal}>
          <Box sx={{ 
            position: 'relative',
            width: '95%',
            maxWidth: selectedLocation ? 700 : 450, 
            maxHeight: '90vh',
            bgcolor: 'var(--bg-surface)', 
            p: { xs: 3, md: 5 }, 
            borderRadius: '32px', 
            boxShadow: '0 25px 100px -20px rgba(0, 0, 0, 0.5)', 
            border: '1px solid var(--border-color)',
            color: 'var(--text-primary)',
            overflowY: 'auto',
            outline: 'none'
          }}>
            {/* Close Button for Mobile */}
            <IconButton 
              onClick={() => setOpenModal(false)} 
              sx={{ position: 'absolute', top: 16, right: 16, color: tc.textSec }}
            >
              <MoreIcon sx={{ transform: 'rotate(90deg)' }} />
            </IconButton>

            {selectedLocation ? (
              <Box>
                <Typography variant="overline" sx={{ color: 'var(--brand-primary)', fontWeight: 900, letterSpacing: 2 }}>UBICACIÓN SELECCIONADA</Typography>
                <Typography variant="h2" sx={{ 
                  fontWeight: 900, mb: 1, 
                  textAlign: { xs: 'left', md: 'center' },
                  fontSize: { xs: '2.5rem', md: '3.75rem' },
                  background: 'linear-gradient(45deg, var(--brand-primary), var(--accent))',
                  WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                  fontFamily: 'monospace'
                }}>
                  P{'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[selectedLocation.y]}-C{selectedLocation.x + 1}
                </Typography>
                
                <Grid container spacing={2} sx={{ mt: 1 }}>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                        <Typography variant="overline" sx={{ color: tc.textSec, fontWeight: 900, fontSize: '0.65rem' }}>DATOS POR NIVEL</Typography>
                        <Box sx={{ display: 'flex', gap: 1 }}>
                            <TextField 
                                size="small" 
                                placeholder="Buscar SKU..." 
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                sx={{ width: 110, '& .MuiOutlinedInput-root': { borderRadius: '8px', height: '28px', fontSize: '0.7rem', bgcolor: 'white' } }}
                            />
                            <TextField
                                select
                                size="small"
                                value={filterLevel}
                                onChange={(e) => setFilterLevel(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                                sx={{ width: 80, '& .MuiOutlinedInput-root': { borderRadius: '8px', height: '28px', fontSize: '0.7rem', bgcolor: 'white' } }}
                            >
                                <MenuItem value="all" sx={{ fontSize: '0.7rem' }}>Todos</MenuItem>
                                {Array.from({ length: config.levels }).map((_, i) => (
                                    <MenuItem key={i} value={i} sx={{ fontSize: '0.7rem' }}>L{i}</MenuItem>
                                ))}
                            </TextField>
                        </Box>
                    </Box>
                    <Box sx={{ 
                      display: 'flex', 
                      flexDirection: 'column', 
                      gap: 0.8, 
                      maxHeight: '350px', 
                      overflowY: 'auto', 
                      pr: 1,
                      '&::-webkit-scrollbar': { width: '3px' },
                      '&::-webkit-scrollbar-thumb': { bgcolor: 'var(--border-color)', borderRadius: '10px' }
                    }}>
                      {(() => {
                          // Flatten elements
                          const allItems = selectedLocation.locations.flatMap((loc: any) => {
                              const details = loc.stored_skus_details || [];
                              if (details.length === 0) {
                                  return [{ locId: loc.id, level: loc.level, code: loc.code, sku: '', qty: 0, isEmpty: true }];
                              }
                              return details.map((d: any) => ({
                                  locId: loc.id, level: loc.level, code: loc.code, sku: d.sku, qty: d.qty, isEmpty: false
                              }));
                          });

                          // Filter elements
                          const filteredItems = allItems.filter((item: any) => {
                              const matchLevel = filterLevel === 'all' || Number(item.level) === filterLevel;
                              const matchSearch = item.sku.toLowerCase().includes(searchQuery.toLowerCase()) || 
                                                  item.code.toLowerCase().includes(searchQuery.toLowerCase());
                              return matchLevel && matchSearch;
                          });

                          if (filteredItems.length === 0) {
                              return <Typography variant="caption" sx={{ color: tc.textSec, textAlign: 'center', display: 'block', mt: 4 }}>No hay resultados para tu búsqueda</Typography>;
                          }

                          return filteredItems.map((item: any, idx: number) => (
                              <Paper key={`${item.locId}-${idx}`} sx={{ p: 1, bgcolor: tc.bg, borderRadius: '100px', border: '1px solid var(--border-color)', transition: 'all 0.2s', '&:hover': { transform: 'scale(1.02)', bgcolor: 'var(--bg-surface)', borderColor: 'var(--brand-primary)' } }}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 0.5 }}>
                                  <Box sx={{ px: 1.5, py: 0.3, borderRadius: '100px', bgcolor: Number(item.level) > 2 ? '#ef4444' : '#10b981', color: 'white', fontWeight: 900, fontSize: '0.65rem', minWidth: '65px', textAlign: 'center' }}>
                                    NIVEL {item.level ?? 0}
                                  </Box>
                                  <Typography variant="caption" sx={{ fontWeight: 600, color: 'var(--text-primary)', flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                    {item.isEmpty ? (
                                      <>
                                        <span style={{ color: tc.textSec, fontWeight: 400 }}>{item.code}</span>
                                        <span style={{ marginLeft: 8, opacity: 0.6 }}>| <span style={{color:tc.textSec}}>Vacío</span></span>
                                      </>
                                    ) : (
                                      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                          <Box>
                                            <span style={{ color: 'var(--text-primary)', fontWeight: 800 }}>{item.sku}</span>
                                            <span style={{ marginLeft: 8, opacity: 0.6 }}>| Stock: <b style={{color:'var(--brand-primary)'}}>{item.qty} u.</b></span>
                                          </Box>
                                          <IconButton size="small" onClick={() => handleOpenRemoveModal(item)} sx={{ color: '#ef4444' }}>
                                              <RemoveIcon fontSize="small" />
                                          </IconButton>
                                      </Box>
                                    )}
                                  </Typography>
                                </Box>
                              </Paper>
                          ));
                      })()}
                    </Box>
                    <Button 
                      variant="contained" 
                      startIcon={<StockIcon />} 
                      fullWidth
                      sx={{ mt: 2, borderRadius: '100px', py: 1, fontSize: '0.7rem', background: 'var(--brand-primary)', color: 'white' }} 
                      onClick={() => setIsStoring(true)}
                    >
                      Almacenar Producto Aquí
                    </Button>

                    {isStoring && (
                      <Paper sx={{ mt: 2, p: 1.5, borderRadius: '16px', bgcolor: 'var(--accent-glow)', border: '1px solid var(--brand-primary)' }}>
                        <Typography variant="caption" sx={{ fontWeight: 900, color: 'var(--brand-primary)', mb: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                           ALMACENAR
                           <IconButton size="small" onClick={() => setIsStoring(false)} sx={{ p: 0, color: tc.textSec }}><XIcon sx={{ fontSize: 16 }} /></IconButton>
                        </Typography>
                        <Box sx={{ display: 'flex', gap: 0.5 }}>
                          <TextField
                            select
                            size="small"
                            value={storageData.targetLevel !== undefined ? storageData.targetLevel : (selectedLocation.locations.length > 0 ? selectedLocation.locations[0].level : 0)}
                            onChange={(e) => setStorageData({...storageData, targetLevel: Number(e.target.value)})}
                            sx={{ minWidth: 65, '& .MuiOutlinedInput-root': { borderRadius: '8px', bgcolor: 'white', fontSize: '0.75rem', height: '32px' }, '& .MuiSelect-select': { py: 0.5, px: 1 } }}
                          >
                            {Array.from({ length: config.levels }).map((_, i) => (
                              <MenuItem key={i} value={i} sx={{ fontSize: '0.75rem' }}>L{i}</MenuItem>
                            ))}
                          </TextField>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: 1 }}>
                            <TextField 
                                size="small" placeholder="SKU" fullWidth autoFocus
                                value={storageData.sku} onChange={(e) => setStorageData({...storageData, sku: e.target.value})}
                                sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px', bgcolor: 'white', fontSize: '0.75rem', height: '32px' }, '& input': { py: 0.5, px: 1 } }}
                            />
                            <IconButton color="primary" sx={{ p: 0.5 }}>
                                <QrCodeScannerIcon sx={{ fontSize: 20 }} />
                            </IconButton>
                        </Box>
                          <TextField 
                            type="number" size="small" style={{ width: 80 }} 
                            value={storageData.qty} onChange={(e) => setStorageData({...storageData, qty: Number(e.target.value)})}
                            sx={{ '& .MuiOutlinedInput-root': { borderRadius: '8px', bgcolor: 'white', fontSize: '0.75rem', height: '32px' }, '& input': { py: 0.5, px: 1, textAlign: 'center' } }}
                          />
                        </Box>
                        <Box sx={{ display: 'flex', gap: 0.5, mt: 1 }}>
                           <Button variant="contained" fullWidth sx={{ borderRadius: '8px', bgcolor: 'var(--brand-primary)', fontSize: '0.7rem', py: 0.5, height: '32px', fontWeight: 800 }} onClick={() => handleConfirmStorage(storageData.targetLevel !== undefined ? storageData.targetLevel : selectedLocation.locations[0].level)}>CONFIRMAR</Button>
                        </Box>
                      </Paper>
)}
                  </Grid>
                  <Grid size={{ xs: 12, md: 6 }} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', bgcolor: 'rgba(0,0,0,0.01)', borderRadius: '24px', p: 1 }}>
                    <Typography variant="caption" sx={{ mb: 1, fontWeight: 900, color: tc.textSec, fontSize: '0.6rem' }}>VISTA INTEGRADA DEL RACK</Typography>
                    <IsometricRack activeLevels={selectedLocation.locations} maxLevels={config.levels} />
                  </Grid>
                </Grid>
              </Box>
            ) : (
              <Box>
                <Typography variant="h5" sx={{ mb: 3, fontWeight: 900 }}>Crear Ubicación Binaria</Typography>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <TextField 
                    label="Código Único (Barcode)" 
                    fullWidth 
                    value={formData.code} 
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '16px' } }}
                  />
                  <Box sx={{ display: 'flex', gap: 2, flexDirection: { xs: 'column', sm: 'row' } }}>
                    <TextField 
                      select 
                      label="Nivel de Altura" 
                      fullWidth 
                      value={formData.level} 
                      onChange={(e) => setFormData({...formData, level: Number(e.target.value)})}
                      sx={{ '& .MuiOutlinedInput-root': { borderRadius: '16px' } }}
                    >
                      {Array.from({ length: config.levels }).map((_, i) => (
                        <MenuItem key={i} value={i}>Nivel {i} {i === 0 ? '(Piso/Suelo)' : ''}</MenuItem>
                      ))}
                    </TextField>
                    <Paper variant="outlined" sx={{ flex: 1, p: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', borderRadius: '16px', borderStyle: 'dashed' }}>
                      <Typography variant="caption">Columna</Typography>
                      <Typography variant="h6" sx={{ fontWeight: "bold" }}>C{formData.x + 1}</Typography>
                    </Paper>
                  </Box>
                  <Button 
                    variant="contained" 
                    fullWidth 
                    onClick={handleCreateLocation}
                    sx={{ py: 2, borderRadius: '16px', bgcolor: 'var(--brand-primary)', fontWeight: 'bold', fontSize: '1rem' }}
                  >
                    Guardar Ubicación
                  </Button>
                </Box>
              </Box>
            )}
          </Box>
        </Zoom>
      </Modal>
      <Modal open={showSmartModal} onClose={() => { setShowSmartModal(false); setSmartPlan(null); }}>
        <Box sx={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: { xs: '95%', md: 600 }, bgcolor: 'white', p: 4, borderRadius: '32px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', maxHeight: '90vh', overflowY: 'auto' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                <Box>
                    <Typography variant="h5" sx={{ fontWeight: 900, display: 'flex', alignItems: 'center', gap: 1 }}>
                        <SmartIcon sx={{ color: '#8b5cf6' }} /> Almacenamiento Inteligente
                    </Typography>
                    <Typography variant="body2" sx={{ color: tc.textSec }}>Distribución automática equitativa según FIFO y capacidad.</Typography>
                </Box>
                <IconButton onClick={() => { setShowSmartModal(false); setSmartPlan(null); }}><XIcon/></IconButton>
            </Box>

            <form onSubmit={handleAddSmartCart}>
                <Box sx={{ display: 'flex', gap: 2, mb: 3, alignItems: 'center' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: 1 }}>
                        <TextField 
                            size="small" 
                            label="SKU del Artículo" 
                            fullWidth 
                            autoFocus
                            value={currentSku} 
                            onChange={e => setCurrentSku(e.target.value)}
                            sx={{ '& .MuiOutlinedInput-root': { borderRadius: '12px' } }}
                        />
                        <IconButton color="primary">
                            <QrCodeScannerIcon />
                        </IconButton>
                    </Box>
                    <TextField 
                        type="number" 
                        size="small" 
                        label="Cantidad" 
                        value={currentQty} 
                        onChange={e => setCurrentQty(Number(e.target.value))}
                        sx={{ width: 120, '& .MuiOutlinedInput-root': { borderRadius: '12px' } }}
                    />
                    <Button 
                        type="submit"
                        variant="contained" 
                        sx={{ borderRadius: '12px', bgcolor: '#3b82f6', fontWeight: 'bold' }}
                    >
                        Agregar
                    </Button>
                </Box>
            </form>

            {smartCart.length > 0 && !smartPlan && (
                <Box sx={{ mb: 3 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 900, mb: 2 }}>ARTÍCULOS A ALMACENAR</Typography>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mb: 2 }}>
                        {smartCart.map((item, idx) => (
                            <Box key={idx} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', p: 1.5, bgcolor: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                                <Typography variant="body2" sx={{ fontWeight: 'bold' }}>{item.sku}</Typography>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <Chip label={`${item.qty} uds.`} size="small" sx={{ fontWeight: 'bold' }} />
                                    <IconButton size="small" onClick={() => handleRemoveSmartCart(item.sku)} color="error"><XIcon fontSize="small"/></IconButton>
                                </Box>
                            </Box>
                        ))}
                    </Box>
                    <Button 
                        variant="contained" 
                        fullWidth
                        onClick={handleSmartPlan}
                        disabled={isPlanning}
                        sx={{ borderRadius: '12px', bgcolor: '#8b5cf6', fontWeight: 'bold', py: 1.5 }}
                    >
                        {isPlanning ? 'Calculando Rutas...' : 'Planificar Almacenamiento'}
                    </Button>
                </Box>
            )}

            {smartPlan && (
                <Box sx={{ mt: 2, p: 3, bgcolor: '#f8fafc', borderRadius: '24px', border: '1px solid #e2e8f0' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 900, color: '#0f172a' }}>PLAN DE ALMACENAMIENTO MÚLTIPLE</Typography>
                        <Button size="small" onClick={() => setSmartPlan(null)}>Volver a editar</Button>
                    </Box>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, maxHeight: '40vh', overflowY: 'auto' }}>
                        {smartPlan.plan.map((step: any, idx: number) => (
                            <Box key={idx} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', p: 1.5, bgcolor: 'white', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                                <Box>
                                    <Typography variant="body2" sx={{ fontWeight: 'bold', color: step.action === 'PENDING' ? '#ef4444' : '#0f172a' }}>
                                        {step.action === 'PENDING' ? 'NUEVO ESPACIO NECESARIO' : step.code}
                                    </Typography>
                                    <Typography variant="caption" sx={{ color: '#64748b' }}>{step.sku} - {step.reason}</Typography>
                                </Box>
                                <Chip label={`+ ${step.qty} uds.`} size="small" sx={{ fontWeight: 'bold', bgcolor: step.action === 'PENDING' ? '#fee2e2' : '#d1fae5', color: step.action === 'PENDING' ? '#ef4444' : '#059669' }} />
                            </Box>
                        ))}
                    </Box>

                    <Box sx={{ mt: 3, p: 2, bgcolor: 'white', borderRadius: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Box>
                            <Typography variant="caption" sx={{ fontWeight: 'bold', color: '#64748b', display: 'block' }}>TOTAL ASIGNADO</Typography>
                            <Typography variant="h6" sx={{ fontWeight: 900, color: '#10b981', lineHeight: 1 }}>{smartPlan.plan.filter((p:any) => p.action === 'UPDATE' || p.action === 'CREATE').reduce((acc: number, p:any) => acc + p.qty, 0)} uds.</Typography>
                        </Box>
                        <Button 
                            variant="contained" 
                            onClick={handleExecuteSmartPlan}
                            disabled={smartPlan.plan.filter((p:any) => p.action === 'UPDATE' || p.action === 'CREATE').length === 0 || loading}
                            sx={{ borderRadius: '12px', bgcolor: '#0f172a', fontWeight: 'bold' }}
                        >
                            CONFIRMAR Y EJECUTAR
                        </Button>
                    </Box>

                    {smartPlan.plan.some((p:any) => p.action === 'PENDING') && (
                        <Typography variant="caption" sx={{ color: '#ef4444', fontWeight: 'bold', display: 'block', mt: 2, textAlign: 'center' }}>
                            Atención: Hay unidades que no entran en el depósito actual (Capacidad máxima de bin superada).
                        </Typography>
                    )}
                </Box>
            )}
        </Box>
      </Modal>

      <Modal open={removeModalOpen} onClose={() => setRemoveModalOpen(false)}>
        <Box sx={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: { xs: '95%', md: 400 }, bgcolor: 'white', p: 4, borderRadius: '32px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
            <Typography variant="h6" sx={{ fontWeight: 900, display: 'flex', alignItems: 'center', gap: 1, color: '#ef4444', mb: 2 }}>
                <RemoveIcon /> Retirar Stock
            </Typography>
            <Typography variant="body2" sx={{ color: tc.textSec, mb: 3 }}>
                Retirar unidades de {removeData.sku} de la ubicación {removeData.code}. (Disponible: {removeData.maxQty})
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <TextField 
                    type="number" 
                    label="Cantidad a retirar" 
                    fullWidth 
                    value={removeData.qty} 
                    onChange={e => setRemoveData({...removeData, qty: Number(e.target.value)})}
                    slotProps={{ htmlInput: { min: 1, max: removeData.maxQty } }}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '12px' } }}
                />
                <TextField 
                    label="Motivo del retiro" 
                    fullWidth 
                    value={removeData.reason} 
                    onChange={e => setRemoveData({...removeData, reason: e.target.value})}
                    placeholder="Ej. Ajuste de inventario, merma..."
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '12px' } }}
                />
                <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end', mt: 1 }}>
                    <Button onClick={() => setRemoveModalOpen(false)} sx={{ fontWeight: 'bold', color: '#64748b' }}>
                        Cancelar
                    </Button>
                    <Button 
                        variant="contained" 
                        color="error" 
                        onClick={handleRemoveStock}
                        disabled={loading || removeData.qty <= 0 || removeData.qty > removeData.maxQty || !removeData.reason.trim()}
                        sx={{ borderRadius: '12px', fontWeight: 'bold' }}
                    >
                        Retirar
                    </Button>
                </Box>
            </Box>
        </Box>
      </Modal>
    </Box>
  );
};

export default WarehouseInteractiveMap;
