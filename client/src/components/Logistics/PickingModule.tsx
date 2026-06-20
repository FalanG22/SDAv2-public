import React, { useState, useEffect, useRef, useLayoutEffect, useCallback, useMemo } from 'react';
import { api, extractRows } from '../../services/api';
import {
  Box, Typography, Paper, TextField, Button,
  IconButton, CircularProgress, Chip, alpha
} from '@mui/material';
import {
  QrCodeScanner as ScanIcon,
  CheckCircle as DoneIcon,
  RadioButtonUnchecked as PendingIcon,
  ArrowBack as BackIcon,
  Warning as AlertIcon,
  Close as CloseIcon,
  CheckCircleOutlined as AllDoneIcon
} from '@mui/icons-material';
import { Html5Qrcode } from 'html5-qrcode';

import { useThemeColors } from '../../hooks/useThemeColors';

const PickingModule: React.FC = () => {
  const themeColors = useThemeColors();
  const [routes, setRoutes] = useState<any[]>([]);
  const [selectedRoute, setSelectedRoute] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [scannedSerials, setScannedSerials] = useState<Record<number, string[]>>({});
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanSuccess, setScanSuccess] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<any>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  const playBeep = (type: 'ok' | 'error') => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      gain.gain.value = 0.15;
      if (type === 'ok') { osc.frequency.value = 880; osc.type = 'sine'; }
      else { osc.frequency.value = 220; osc.type = 'sawtooth'; }
      osc.start(); osc.stop(ctx.currentTime + 0.2);
    } catch {}
  };

  useEffect(() => { loadPendingRoutes(); }, []);

  const loadPendingRoutes = async () => {
    setLoading(true);
    try {
      const res = await api.get('/logistics/routes');
      const rows = extractRows(res.data);
      setRoutes(rows.filter((r: any) => r.status === 'draft'));
    } catch (e) { console.error('Error loading routes', e); }
    finally { setLoading(false); }
  };

  const startPicking = async (route: any) => {
    setSelectedRoute(route); setLoading(true); setConfirmError(null);
    try {
      const res = await api.get(`/logistics/routes/${route.id}/picking`);
      const sortedItems = res.data.items.sort((a: any, b: any) => {
        const aAisle = a.aisle || 999, aBay = a.bay || 999, aLevel = a.level || 999;
        const bAisle = b.aisle || 999, bBay = b.bay || 999, bLevel = b.level || 999;
        if (aAisle !== bAisle) return aAisle - bAisle;
        if (aBay !== bBay) return aBay - bBay;
        return aLevel - bLevel;
      });
      const newItems = sortedItems.map((i: any) => ({
        ...i, id: i.variant_id,
        quantity: Number(i.quantity) || 0,
        picked: Number(i.picked_quantity) || 0,
        trazable: i.trazable === true || i.trazable === 'true' || i.trazable === 1,
        required_serials: (i.assigned_serials || []).length,
      }));
      setItems(newItems);
      setScannedSerials({});
    } catch (e) { console.error('Error loading items'); }
    finally { setLoading(false); }
  };

  // ── CRITICAL: validation before confirming ──
  const validateBeforeConfirm = useCallback((): string | null => {
    for (const item of items) {
      if (!item.trazable || item.required_serials === 0) continue;
      const scanned = (scannedSerials[item.variant_id] || []).length;
      if (scanned < item.required_serials) {
        return `${item.article_name}: requiere ${item.required_serials} seriales, escaneaste ${scanned}`;
      }
    }
    return null;
  }, [items, scannedSerials]);

  const finalizePicking = async () => {
    setConfirmError(null);

    // CLIENT-SIDE VALIDATION: block if serials missing for trazable items
    const validationError = validateBeforeConfirm();
    if (validationError) {
      setConfirmError(`Faltan escanear seriales: ${validationError}`);
      return;
    }

    setConfirming(true);
    try {
      await api.post('/logistics/picking/confirm', {
        route_id: selectedRoute.id,
        items: items.map(i => ({
          variant_id: i.variant_id,
          picked: i.picked,
          serials: (scannedSerials[i.variant_id] || []),
        })),
      });
      alert('Picking de Hoja de Ruta finalizado con éxito');
      setSelectedRoute(null); setScannedSerials({}); loadPendingRoutes();
    } catch (e: any) {
      const msg = e?.response?.data?.error || e?.message || 'Error al finalizar el picking';
      setConfirmError(msg);
    }
    finally { setConfirming(false); }
  };

  const processCode = async (code: string) => {
    setScanError(null); setScanSuccess(null); setConfirmError(null);
    if (!selectedRoute || loading) return;
    const targetItem = items.find(i => i.trazable);
    if (targetItem) {
      try {
        const res = await api.post('/logistics/picking/scan-serial', { route_id: selectedRoute.id, serial: code });
        if (res.data.valid) {
          const variantId = res.data.serial.variant_id;
          const newScannedSerials = { ...scannedSerials };
          if (!newScannedSerials[variantId]) newScannedSerials[variantId] = [];
          if (newScannedSerials[variantId].includes(code)) {
            setScanError('Este serial ya fue escaneado'); playBeep('error'); return;
          }
          if ((items.find(i => i.variant_id === variantId)?.picked || 0) >= (items.find(i => i.variant_id === variantId)?.quantity || 0)) {
            setScanError('Cantidad excedida para este artículo'); playBeep('error'); return;
          }
          newScannedSerials[variantId].push(code);
          setScannedSerials(newScannedSerials);
          setItems(prev => prev.map(i => i.variant_id === variantId ? { ...i, picked: i.picked + 1 } : i));
          setScanSuccess(`✓ ${res.data.serial.article_name}`); playBeep('ok');
        } else { setScanError(res.data.error || 'Serie inválida'); playBeep('error'); }
      } catch (e: any) { setScanError('Error de conexión al validar serie'); playBeep('error'); }
      return;
    }
    const newItems = [...items];
    const index = newItems.findIndex(i => i.barcode === code || i.sku === code);
    if (index !== -1) {
      if (newItems[index].picked < newItems[index].quantity) {
        newItems[index].picked += 1; setItems(newItems); playBeep('ok');
      } else { setScanError('Cantidad excedida para este artículo'); playBeep('error'); }
    } else { setScanError('Código no encontrado en este pedido'); playBeep('error'); }
  };

  const processCodeRef = useRef(processCode);
  processCodeRef.current = processCode;

  // ── Camera: open → set state, useLayoutEffect handles the actual start ──
  const openCamera = () => { setScanning(true); };

  const closeCamera = useCallback(() => {
    if (camRef.current) {
      try { camRef.current.stop(); } catch {}
      camRef.current = null;
    }
    setScanning(false);
  }, []);

  // Close camera on overlay background click
  const handleOverlayClick = (e: React.MouseEvent) => {
    if (e.target === overlayRef.current) closeCamera();
  };

  // Start/stop camera via layout effect (DOM is committed before this runs)
  useLayoutEffect(() => {
    if (!scanning) return;
    const scanner = new Html5Qrcode("qr-reader");
    camRef.current = scanner;
    scanner.start(
      { facingMode: "environment" },
      { fps: 10, qrbox: { width: 250, height: 250 } },
      async (decodedText: string) => {
        try { await scanner.stop(); } catch {}
        camRef.current = null;
        setScanning(false);
        await processCodeRef.current(decodedText);
      },
      () => {}
    ).catch(() => { setScanning(false); });
    return () => {
      if (camRef.current) {
        try { camRef.current.stop(); } catch {}
        camRef.current = null;
      }
    };
  }, [scanning]);

  useEffect(() => {
    if (!scanning) setTimeout(() => inputRef.current?.focus(), 200);
  }, [scanning]);

  // ── Derive computed values ──
  const nextItem = items.find(i => i.picked < i.quantity);
  const totalPicked = items.reduce((s, i) => s + i.picked, 0);
  const totalQty = items.reduce((s, i) => s + i.quantity, 0);
  const allDone = !nextItem && items.length > 0;
  const progressPct = totalQty > 0 ? Math.min(100, (totalPicked / totalQty) * 100) : 0;
  const allSerialsOk = useMemo(() => {
    for (const item of items) {
      if (!item.trazable || item.required_serials === 0) continue;
      if ((scannedSerials[item.variant_id] || []).length < item.required_serials) return false;
    }
    return true;
  }, [items, scannedSerials]);

  // ── ROUTE LIST SCREEN ──
  if (!selectedRoute) {
    return (
      <Box sx={{ p: { xs: 2, md: 4 }, bgcolor: themeColors.bg, minHeight: '100vh', color: themeColors.text }}>
        <Typography sx={{ mb: 3, fontWeight: 800, fontSize: { xs: 20, md: 24 } }}>
          Preparación de Pedidos
        </Typography>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 10 }}>
            <CircularProgress sx={{ color: themeColors.accent }} />
          </Box>
        ) : routes.length > 0 ? (
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)' }, gap: 2 }}>
            {routes.map((route: any) => (
              <Paper key={route.id} onClick={() => startPicking(route)}
                sx={{
                  p: 2.5, borderRadius: '16px', bgcolor: themeColors.surface,
                  border: '1px solid', borderColor: themeColors.border,
                  cursor: 'pointer', transition: 'all 0.2s',
                  '&:hover': { borderColor: themeColors.accent, transform: 'translateY(-2px)', boxShadow: 3 },
                  '&:active': { transform: 'scale(0.98)' },
                }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                  <Typography sx={{ fontWeight: 700, fontSize: 15, color: themeColors.text }}>
                    Ruta #{route.id}
                  </Typography>
                  <Chip label="PICKING" size="small" sx={{ fontWeight: 700, fontSize: 8, bgcolor: alpha('#6366f1', 0.15), color: themeColors.accent, height: 20 }} />
                </Box>
                <Typography sx={{ color: themeColors.textSec, fontSize: 11 }}>
                  {route.vehicle_plate || 'Sin vehículo'} • {route.driver_name || 'Sin chofer'}
                </Typography>
                {route.departure_date && (
                  <Typography sx={{ color: themeColors.textSec, fontSize: 10, mt: 1 }}>
                    Salida: {new Date(route.departure_date).toLocaleDateString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </Typography>
                )}
              </Paper>
            ))}
          </Box>
        ) : (
          <Box sx={{ textAlign: 'center', py: 10, px: 4, bgcolor: themeColors.surface, borderRadius: '20px', border: '2px dashed', borderColor: themeColors.border }}>
            <AlertIcon sx={{ fontSize: 48, color: themeColors.textSec, mb: 1.5 }} />
            <Typography sx={{ fontWeight: 700, fontSize: 16, color: themeColors.textSec, mb: 1 }}>
              No hay rutas pendientes
            </Typography>
            <Typography sx={{ color: themeColors.textSec, fontSize: 12, mb: 3 }}>
              Planificá pedidos en Hojas de Ruta desde el TMS para comenzar el picking.
            </Typography>
            <Button variant="outlined" onClick={loadPendingRoutes}
              sx={{ borderRadius: '100px', borderColor: themeColors.border, color: themeColors.textSec }}>
              Actualizar
            </Button>
          </Box>
        )}
      </Box>
    );
  }

  // ── PICKING SCREEN ──
  return (
    <Box sx={{
      minHeight: '100vh', bgcolor: themeColors.bg, color: themeColors.text,
      display: 'flex', flexDirection: 'column', pb: { xs: 16, md: 8 },
    }}>
      {/* ── HEADER ── */}
      <Box sx={{
        px: { xs: 2, md: 4 }, pt: { xs: 3, md: 4 }, pb: 2,
        bgcolor: themeColors.surface, borderBottom: '1px solid', borderColor: themeColors.border,
        position: 'sticky', top: 0, zIndex: 100,
      }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
          <IconButton onClick={() => setSelectedRoute(null)}
            sx={{ color: themeColors.textSec, bgcolor: themeColors.bg, borderRadius: '10px', p: 0.8 }}>
            <BackIcon sx={{ fontSize: 18 }} />
          </IconButton>
          <Box sx={{ flex: 1 }}>
            <Typography sx={{ fontWeight: 700, fontSize: 16, lineHeight: 1.2 }}>
              Ruta #{selectedRoute.id}
            </Typography>
            <Typography sx={{ color: themeColors.textSec, fontSize: 11 }}>
              {totalPicked} de {totalQty} · {Math.round(progressPct)}%
            </Typography>
          </Box>
          <Box sx={{
            textAlign: 'center', px: 2.5, py: 1,
            bgcolor: allDone ? alpha('#10b981', 0.12) : alpha(themeColors.accent, 0.1),
            borderRadius: '12px',
          }}>
            <Typography sx={{ fontWeight: 900, fontSize: 22, lineHeight: 1.1, color: allDone ? '#10b981' : themeColors.accent }}>
              {totalPicked}
            </Typography>
            <Typography sx={{ color: themeColors.textSec, fontSize: 8, fontWeight: 700, letterSpacing: 1 }}>
              PICKED
            </Typography>
          </Box>
        </Box>
        <Box sx={{ width: '100%', height: 4, bgcolor: themeColors.bg, borderRadius: 4, overflow: 'hidden' }}>
          <Box sx={{
            width: `${progressPct}%`, height: '100%',
            bgcolor: allDone ? '#10b981' : themeColors.accent,
            borderRadius: 4, transition: 'width 0.4s ease, background-color 0.3s',
          }} />
        </Box>
      </Box>

      {/* ── BODY: two columns on desktop ── */}
      <Box sx={{ flex: 1, display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: { md: 3 }, px: { md: 4 }, pt: { md: 3 } }}>

        {/* ── LEFT COLUMN: Item list (desktop) / hidden on mobile ── */}
        <Box sx={{
          display: { xs: 'none', md: 'block' },
          width: { md: 360 }, flexShrink: 0,
          overflow: 'auto', maxHeight: 'calc(100vh - 180px)',
        }}>
          <Typography sx={{ fontWeight: 700, fontSize: 11, color: themeColors.textSec, mb: 1.5, letterSpacing: 1, textTransform: 'uppercase' }}>
            Artículos en la ruta
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {items.map((item: any, idx: number) => {
              const isActive = item.variant_id === nextItem?.variant_id;
              const done = item.picked >= item.quantity;
              const itemScanned = (scannedSerials[item.variant_id] || []).length;
              const serialNeeded = item.required_serials || 0;
              const serialOk = !item.trazable || serialNeeded === 0 || itemScanned >= serialNeeded;
              return (
                <Paper key={item.variant_id} sx={{
                  p: 1.5, borderRadius: '12px',
                  bgcolor: isActive ? alpha(themeColors.accent, 0.08) : themeColors.surface,
                  border: '1px solid',
                  borderColor: isActive ? themeColors.accent : themeColors.border,
                  opacity: done ? 0.6 : 1,
                  transition: 'all 0.2s',
                }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <DoneIcon sx={{
                      fontSize: 16, color: done ? '#10b981' : themeColors.textSec,
                      opacity: done ? 1 : 0.3,
                    }} />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 600, fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: themeColors.text }}>
                        {item.article_name || `SKU ${item.variant_id}`}
                      </Typography>
                      <Typography sx={{ color: themeColors.textSec, fontSize: 9 }}>
                        {item.barcode || item.sku || '-'}
                        {item.trazable && serialNeeded > 0 && ` · ${itemScanned}/${serialNeeded} seriales`}
                      </Typography>
                    </Box>
                    <Chip label={`${item.picked}/${item.quantity}`} size="small"
                      sx={{
                        fontWeight: 700, fontSize: 8, height: 18,
                        bgcolor: done ? alpha('#10b981', 0.15) : alpha(themeColors.accent, 0.1),
                        color: done ? '#10b981' : themeColors.text,
                      }} />
                  </Box>
                  {item.trazable && serialNeeded > 0 && !serialOk && (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.5, ml: 3 }}>
                      <AlertIcon sx={{ fontSize: 10, color: '#f59e0b' }} />
                      <Typography sx={{ color: '#f59e0b', fontSize: 8, fontWeight: 600 }}>
                        Faltan {serialNeeded - itemScanned} seriales
                      </Typography>
                    </Box>
                  )}
                </Paper>
              );
            })}
          </Box>
        </Box>

        {/* ── RIGHT COLUMN: Current item + scan ── */}
        <Box sx={{ flex: 1, px: { xs: 2, md: 0 }, pt: { xs: 2.5, md: 0 }, overflow: 'auto' }}>
          {confirmError && (
            <Paper sx={{
              p: 1.5, borderRadius: '12px', bgcolor: alpha('#ef4444', 0.1),
              border: '1px solid', borderColor: alpha('#ef4444', 0.3),
              display: 'flex', alignItems: 'center', gap: 1, mb: 2,
            }}>
              <AlertIcon sx={{ color: '#ef4444', fontSize: 16, flexShrink: 0 }} />
              <Typography sx={{ color: '#ef4444', fontWeight: 600, fontSize: 11 }}>{confirmError}</Typography>
            </Paper>
          )}

          {nextItem ? (
            <>
              {/* ── LOCATION CARD ── */}
              <Paper sx={{
                p: 2.5, borderRadius: '20px',
                background: `linear-gradient(135deg, ${themeColors.surface} 0%, ${themeColors.bg} 100%)`,
                border: '1px solid', borderColor: themeColors.border,
                textAlign: 'center', mb: 2,
              }}>
                <Typography sx={{ color: themeColors.textSec, fontSize: 8, fontWeight: 800, letterSpacing: 2.5, mb: 1 }}>
                  UBICACIÓN
                </Typography>
                <Box sx={{ display: 'flex', justifyContent: 'center', gap: 2.5, mb: 1.5 }}>
                  {[
                    { label: 'PASILLO', value: nextItem.aisle || '-', color: themeColors.accent },
                    { label: 'COLUMNA', value: nextItem.bay || '-', color: themeColors.text },
                    { label: 'NIVEL', value: nextItem.level ?? '-', color: (nextItem.level ?? 0) > 2 ? '#ef4444' : '#10b981' },
                  ].map(({ label, value, color }) => (
                    <Box key={label} sx={{ bgcolor: themeColors.bg, px: 2.5, py: 1.5, borderRadius: '14px', minWidth: 60 }}>
                      <Typography sx={{ fontSize: { xs: 30, md: 36 }, fontWeight: 900, color, lineHeight: 1.1 }}>
                        {value}
                      </Typography>
                      <Typography sx={{ color: themeColors.textSec, fontSize: 7, fontWeight: 800, letterSpacing: 1 }}>
                        {label}
                      </Typography>
                    </Box>
                  ))}
                </Box>
                <Typography sx={{ fontWeight: 700, fontSize: 9, letterSpacing: 2, color: themeColors.textSec }}>
                  {nextItem.location_code || 'SIN UBICACIÓN'}
                </Typography>
                {(nextItem.level ?? 0) > 2 && (
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5, mt: 1 }}>
                    <AlertIcon sx={{ fontSize: 12, color: '#ef4444' }} />
                    <Typography sx={{ color: '#ef4444', fontSize: 9, fontWeight: 800 }}>USAR ELEVADOR</Typography>
                  </Box>
                )}
              </Paper>

              {/* ── ITEM CARD ── */}
              <Paper sx={{
                p: 2, borderRadius: '16px', bgcolor: themeColors.surface,
                border: '1px solid', borderColor: themeColors.border, mb: 2,
              }}>
                <Typography sx={{ color: themeColors.textSec, fontSize: 8, fontWeight: 800, letterSpacing: 2, mb: 0.3 }}>
                  ARTÍCULO
                </Typography>
                <Typography sx={{ fontWeight: 800, fontSize: 18, mb: 0.3 }}>
                  {nextItem.article_name || 'Sin nombre'}
                </Typography>
                <Typography sx={{ color: themeColors.textSec, fontSize: 11 }}>
                  SKU: {nextItem.barcode || nextItem.sku || '-'}
                </Typography>
                <Box sx={{ display: 'flex', gap: 0.5, mt: 0.8, flexWrap: 'wrap' }}>
                  <Chip label={`${Math.max(0, nextItem.quantity - nextItem.picked)} PEND`} size="small"
                    sx={{ fontWeight: 700, fontSize: 8, bgcolor: alpha('#3b82f6', 0.15), color: '#60a5fa', height: 20 }} />
                  {nextItem.color_name && (
                    <Chip label={nextItem.color_name} size="small"
                      sx={{ fontWeight: 700, fontSize: 8, bgcolor: alpha(themeColors.textSec, 0.1), color: themeColors.textSec, height: 20 }} />
                  )}
                  {nextItem.size_code && (
                    <Chip label={nextItem.size_code} size="small"
                      sx={{ fontWeight: 700, fontSize: 8, bgcolor: alpha(themeColors.textSec, 0.1), color: themeColors.textSec, height: 20 }} />
                  )}
                </Box>
              </Paper>

              {/* ── SERIAL LIST ── */}
              {nextItem.trazable && nextItem.assigned_serials && nextItem.assigned_serials.length > 0 && (
                <Paper sx={{
                  p: 1.5, borderRadius: '16px', bgcolor: themeColors.surface,
                  border: '1px solid', borderColor: themeColors.border, mb: 2,
                }}>
                  <Typography sx={{ color: themeColors.accent, fontSize: 8, fontWeight: 800, letterSpacing: 2, mb: 0.8 }}>
                    SERIALES ASIGNADOS
                  </Typography>
                  {nextItem.assigned_serials.map((s: any, i: number) => {
                    const done = scannedSerials[nextItem.variant_id]?.includes(s.serial_number);
                    return (
                      <Box key={i} sx={{
                        display: 'flex', alignItems: 'center', gap: 1, py: 0.6, px: 1,
                        bgcolor: done ? alpha('#10b981', 0.08) : 'transparent',
                        borderRadius: '10px', mb: 0.3,
                      }}>
                        {done ? (
                          <DoneIcon sx={{ color: '#10b981', fontSize: 15 }} />
                        ) : (
                          <PendingIcon sx={{ color: themeColors.textSec, fontSize: 15 }} />
                        )}
                        <Typography sx={{ fontWeight: 600, fontSize: 12, fontFamily: 'monospace', flex: 1, color: done ? '#10b981' : themeColors.text }}>
                          {s.serial_number}
                        </Typography>
                        <Chip label={done ? 'OK' : 'PEND'} size="small"
                          sx={{
                            fontWeight: 800, fontSize: 7, height: 16,
                            bgcolor: done ? '#10b981' : alpha(themeColors.textSec, 0.15),
                            color: done ? 'white' : themeColors.textSec,
                          }} />
                      </Box>
                    );
                  })}
                </Paper>
              )}

              {/* ── FEEDBACK MESSAGES ── */}
              {scanError && (
                <Paper sx={{
                  p: 1.5, borderRadius: '12px', bgcolor: alpha('#ef4444', 0.1),
                  border: '1px solid', borderColor: alpha('#ef4444', 0.3),
                  display: 'flex', alignItems: 'center', gap: 1, mb: 1.5,
                }}>
                  <AlertIcon sx={{ color: '#ef4444', fontSize: 16 }} />
                  <Typography sx={{ color: '#fca5a5', fontWeight: 700, fontSize: 11 }}>{scanError}</Typography>
                </Paper>
              )}
              {scanSuccess && (
                <Paper sx={{
                  p: 1.5, borderRadius: '12px', bgcolor: alpha('#10b981', 0.1),
                  border: '1px solid', borderColor: alpha('#10b981', 0.3),
                  display: 'flex', alignItems: 'center', gap: 1, mb: 1.5,
                }}>
                  <DoneIcon sx={{ color: '#10b981', fontSize: 16 }} />
                  <Typography sx={{ color: '#86efac', fontWeight: 700, fontSize: 11 }}>{scanSuccess}</Typography>
                </Paper>
              )}

              {/* ── MANUAL INPUT ── */}
              <TextField
                fullWidth
                inputRef={inputRef}
                placeholder="Escanear o ingresar serie..."
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                onKeyDown={async (e) => {
                  if (e.key === 'Enter' && manualCode.trim()) {
                    e.preventDefault();
                    await processCode(manualCode.trim());
                    setManualCode('');
                    setTimeout(() => inputRef.current?.focus(), 50);
                  }
                }}
                autoFocus
                sx={{
                  mb: 1.5,
                  '& .MuiOutlinedInput-root': {
                    borderRadius: '14px',
                    bgcolor: themeColors.surface,
                    color: themeColors.text,
                    fontSize: 17,
                    fontWeight: 600,
                    '& fieldset': { borderColor: themeColors.border },
                    '&:hover fieldset': { borderColor: themeColors.textSec },
                    '&.Mui-focused fieldset': { borderColor: themeColors.accent },
                  },
                }}
                slotProps={{
                  input: {
                    sx: {
                      '&::placeholder': { color: themeColors.textSec, fontWeight: 500, opacity: 0.6 },
                    },
                  },
                }}
              />

              {/* ── ACTION BUTTONS (mobile: sticky bottom) ── */}
              <Box sx={{
                display: 'flex', gap: 1.5,
                position: { xs: 'fixed', md: 'static' },
                bottom: { xs: 0, md: 'auto' },
                left: 0, right: 0,
                p: { xs: 2, md: 0 },
                bgcolor: { xs: themeColors.surface, md: 'transparent' },
                borderTop: { xs: '1px solid', md: 'none' },
                borderColor: { xs: themeColors.border, md: 'transparent' },
                zIndex: { xs: 100, md: 'auto' },
              }}>
                <Button
                  variant="outlined"
                  fullWidth
                  startIcon={<ScanIcon />}
                  onClick={openCamera}
                  disabled={scanning}
                  sx={{
                    borderRadius: '14px', fontWeight: 700, fontSize: 11, py: 1.8,
                    borderColor: themeColors.border, color: themeColors.text,
                    '&:hover': { borderColor: themeColors.accent, color: themeColors.accent, bgcolor: alpha(themeColors.accent, 0.05) },
                  }}>
                  CÁMARA
                </Button>
                <Button
                  variant="contained"
                  fullWidth
                  onClick={finalizePicking}
                  disabled={confirming}
                  sx={{
                    borderRadius: '14px', fontWeight: 700, fontSize: 11, py: 1.8,
                    bgcolor: allSerialsOk ? '#10b981' : alpha(themeColors.textSec, 0.2),
                    color: allSerialsOk ? 'white' : themeColors.textSec,
                    '&:hover': { bgcolor: allSerialsOk ? '#059669' : alpha(themeColors.textSec, 0.3) },
                  }}>
                  {confirming ? 'CONFIRMANDO...' : 'FINALIZAR'}
                </Button>
              </Box>
            </>
          ) : allDone ? (
            // ── ALL DONE SCREEN ──
            <Box sx={{
              flex: 1, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', px: 4, py: 8,
            }}>
              <Box sx={{
                width: 80, height: 80, borderRadius: '50%',
                bgcolor: alpha('#10b981', 0.15),
                display: 'flex', alignItems: 'center', justifyContent: 'center', mb: 2.5,
              }}>
                <AllDoneIcon sx={{ fontSize: 40, color: '#10b981' }} />
              </Box>
              <Typography sx={{ fontWeight: 900, fontSize: 24, mb: 0.5, color: themeColors.text }}>
                ¡Carga lista!
              </Typography>
              <Typography sx={{ color: themeColors.textSec, fontSize: 13, mb: 4, textAlign: 'center', maxWidth: 320 }}>
                Todos los artículos han sido pickeados y están listos para despacho.
              </Typography>
              <Button
                variant="contained"
                fullWidth
                size="large"
                onClick={finalizePicking}
                disabled={confirming}
                sx={{
                  py: 2, borderRadius: '16px',
                  bgcolor: allSerialsOk ? '#10b981' : alpha(themeColors.textSec, 0.3),
                  color: allSerialsOk ? 'white' : themeColors.textSec,
                  fontWeight: 800, fontSize: 13, maxWidth: 320,
                  '&:hover': { bgcolor: allSerialsOk ? '#059669' : alpha(themeColors.textSec, 0.4) },
                }}>
                {confirming ? 'CONFIRMANDO...' : allSerialsOk ? 'FINALIZAR Y DESPACHAR' : 'FALTAN SERIALES'}
              </Button>
              {!allSerialsOk && (
                <Typography sx={{ color: '#f59e0b', fontSize: 11, mt: 1.5, fontWeight: 600 }}>
                  Hay artículos trazables sin todos los seriales escaneados
                </Typography>
              )}
            </Box>
          ) : null}
        </Box>
      </Box>

      {/* ── CAMERA OVERLAY ── */}
      <Box
        ref={overlayRef}
        onClick={handleOverlayClick}
        sx={{
          position: 'fixed', inset: 0, zIndex: 99999,
          bgcolor: 'rgba(0,0,0,0.92)',
          display: scanning ? 'flex' : 'none',
          flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          transition: 'opacity 0.2s',
        }}>
        {/* Close button — always visible, top-right */}
        <IconButton
          onClick={closeCamera}
          sx={{
            position: 'absolute', top: { xs: 48, md: 24 }, right: { xs: 20, md: 24 },
            color: 'white', bgcolor: 'rgba(255,255,255,0.12)',
            borderRadius: '50%', p: 1.2,
            '&:hover': { bgcolor: 'rgba(255,255,255,0.2)' },
            zIndex: 999999,
          }}>
          <CloseIcon sx={{ fontSize: 24 }} />
        </IconButton>

        <Box id="qr-reader" sx={{
          width: { xs: '88%', sm: 400 },
          maxWidth: 440,
          borderRadius: '24px',
          overflow: 'hidden',
          '& video': { borderRadius: '24px !important' },
        }} />

        <Typography sx={{ color: 'rgba(255,255,255,0.5)', mt: 3, fontSize: 11, fontWeight: 600, letterSpacing: 2 }}>
          ESCANEANDO...
        </Typography>

        <Button
          onClick={closeCamera}
          sx={{
            color: 'rgba(255,255,255,0.4)', mt: 1.5,
            fontSize: 12, fontWeight: 600,
            textTransform: 'none',
            '&:hover': { color: 'white', bgcolor: 'transparent' },
          }}>
          Cancelar
        </Button>
      </Box>
    </Box>
  );
};

export default PickingModule;
