import { useState, useEffect, useRef, useCallback } from 'react';
import jsQR from 'jsqr';
import { ArrowLeft, Camera, StopCircle, CheckCircle, CornerDownLeft, X, Scan, MapPin, Trash2 } from 'lucide-react';
import { api } from '../../services/api';

// ── Audio feedback ──
let audioCtx: AudioContext | null = null;
function beep(freq: number, duration: number, type: OscillatorType = 'sine') {
  try {
    if (!audioCtx) audioCtx = new AudioContext();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = 0.15;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.stop(audioCtx.currentTime + duration);
  } catch (_) {}
}
const soundSuccess = () => { beep(880, 0.15); setTimeout(() => beep(1100, 0.15), 120); };
const soundError = () => { beep(300, 0.25, 'sawtooth'); };
const soundDuplicate = () => { beep(660, 0.1); setTimeout(() => beep(440, 0.15), 100); };

interface Props {
  plan: any;
  onBack: () => void;
}

export default function DeviceCountingInterface({ plan, onBack }: Props) {
  const byLocation = plan.counting_mode === 'by_location';
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [countedItems, setCountedItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [lastScanned, setLastScanned] = useState<any>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [camError, setCamError] = useState('');
  const [finishing, setFinishing] = useState(false);
  const [showFinishSummary, setShowFinishSummary] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<{ id: number; code: string; name: string; warehouse_name: string } | null>(null);
  const [awaitingLocation, setAwaitingLocation] = useState(byLocation);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animRef = useRef<number>(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastCodeRef = useRef('');
  const lastCodeTimeRef = useRef(0);
  const sessionIdRef = useRef(sessionId);
  const quantityRef = useRef(quantity);
  const locationIdRef = useRef<number | null>(null);
  const awaitingLocRef = useRef(byLocation);
  const byLocRef = useRef(byLocation);
  const scanFlashRef = useRef<HTMLDivElement>(null);
  const scannedCodesRef = useRef<Set<string>>(new Set());
  sessionIdRef.current = sessionId;
  quantityRef.current = quantity;

  const submitCountRef = useRef(async (_code: string) => {});

  useEffect(() => {
    submitCountRef.current = async (code: string) => {
      const sid = sessionIdRef.current;
      if (!sid || !code.trim()) return;
      const trimmed = code.trim();

      // ── Location-first ──
      if (byLocRef.current && awaitingLocRef.current) {
        try {
          const locRes = await api.get(`/inventory-counts/location-by-code?code=${encodeURIComponent(trimmed)}`);
          if (locRes.data?.id) {
            soundSuccess();
            setCurrentLocation(locRes.data);
            locationIdRef.current = locRes.data.id;
            awaitingLocRef.current = false;
            setAwaitingLocation(false);
            setBarcodeInput('');
            flashScan();
            setLastScanned({
              counted_quantity: 0,
              article_name: `📍 ${locRes.data.code} — ${locRes.data.warehouse_name}`
            });
            setTimeout(() => setLastScanned(null), 2500);
            if (inputRef.current) inputRef.current.focus();
            return;
          }
        } catch (_) {}
        soundError();
        setLastError(`Código de ubicación no reconocido: ${trimmed}`);
        setTimeout(() => setLastError(null), 2500);
        return;
      }

      // ── Normal scan ──
      if (scannedCodesRef.current.has(trimmed)) {
        soundDuplicate();
        setBarcodeInput('');
        setLastError(`⚠️ Duplicado: ${trimmed} (ya escaneado)`);
        setTimeout(() => setLastError(null), 2500);
        if (inputRef.current) inputRef.current.focus();
        return;
      }
      flashScan();
      setBarcodeInput(trimmed);
      try {
        let variantId: number | null = null;
        let articleName = trimmed;
        let extra: any = {};

        try {
          const serialRes = await api.get(`/production/labels/lookup?serial=${encodeURIComponent(trimmed)}`);
          if (serialRes.data?.variant_id) {
            variantId = serialRes.data.variant_id;
            articleName = serialRes.data.product_name || serialRes.data.article_name || serialRes.data.sku || trimmed;
            extra.color_code = serialRes.data.color_name;
            extra.size_code = serialRes.data.size_code;
            extra.barcode = serialRes.data.barcode || serialRes.data.sku || trimmed;
            if (extra.color_code) articleName += ` - ${extra.color_code}`;
            if (extra.size_code) articleName += ` ${extra.size_code}`;
          }
        } catch (_) {}

        // Fallback: try serial_items traceability lookup
        if (!variantId) {
          try {
            const traceRes = await api.get(`/production/trace/${encodeURIComponent(trimmed)}`);
            if (traceRes.data?.variant_id) {
              variantId = traceRes.data.variant_id;
              articleName = traceRes.data.article_name || traceRes.data.article_sku || trimmed;
              extra.barcode = traceRes.data.barcode || traceRes.data.article_sku;
              extra.color_code = traceRes.data.color_name;
              extra.size_code = traceRes.data.size_code;
              if (extra.color_code) articleName += ` - ${extra.color_code}`;
              if (extra.size_code) articleName += ` ${extra.size_code}`;
            }
          } catch (_) {}
        }

        if (!variantId) {
          const lookupRes = await api.get(`/articles/search?q=${encodeURIComponent(trimmed)}&limit=1`);
          if (lookupRes.data.length > 0) {
            const art = lookupRes.data[0];
            if (art.variant_id) {
              variantId = art.variant_id;
              articleName = art.name;
              extra = { barcode: art.barcode || art.sku, color_code: art.color_code, size_code: art.size_code, color_name: art.color_name };
              if (extra.color_name) articleName += ` - ${extra.color_name}`;
              if (extra.size_code) articleName += ` ${extra.size_code}`;
            } else { articleName = art.name; }
          }
        }

        if (!variantId) { soundError(); setBarcodeInput(''); setLastError(`Código no reconocido: ${trimmed}`); setTimeout(() => setLastError(null), 2500); if (inputRef.current) inputRef.current.focus(); return; }

        const submitRes = await api.post(`/inventory-counts/plans/${plan.id}/sessions/${sid}/count`, {
          variant_id: variantId, location_id: locationIdRef.current,
          counted_quantity: quantityRef.current, notes: `Escaneado: ${trimmed}${locationIdRef.current ? ' en ubicación' : ''}`
        });
        soundSuccess();
        const newItem = { ...submitRes.data, scanned_code: trimmed, article_name: articleName, ...extra };
        scannedCodesRef.current.add(trimmed);
        setCountedItems(prev => [newItem, ...prev]);
        setLastScanned({ article_name: articleName, barcode: trimmed, counted_quantity: quantityRef.current });
        setQuantity(1);
        setBarcodeInput('');
        setTimeout(() => setLastScanned(null), 2500);
        if (inputRef.current) inputRef.current.focus();
      } catch (e: any) {
        soundError();
        setBarcodeInput('');
        setLastError('Error al registrar: ' + (e.response?.data?.error || e.message));
        setTimeout(() => setLastError(null), 3000);
        if (inputRef.current) inputRef.current.focus();
      }
    };
  }, [plan.id]);

  const flashScan = () => {
    const el = scanFlashRef.current;
    if (!el) return;
    el.style.opacity = '0.6';
    setTimeout(() => { el.style.opacity = '0'; }, 200);
  };

  useEffect(() => {
    (async () => {
      try {
        const planRes = await api.get(`/inventory-counts/plans/${plan.id}`);
        const active = planRes.data.sessions?.find((s: any) => s.status === 'active');
        if (active) {
          setSessionId(active.id);
          const itemsRes = await api.get(`/inventory-counts/plans/${plan.id}/sessions/${active.id}/items`);
          setCountedItems((itemsRes.data || []).map((it: any) => ({
            ...it,
            scanned_code: it.scanned_code || (it.notes?.startsWith('Escaneado:') ? it.notes.slice(10).trim().split(' ')[0] : '')
          })));
          (itemsRes.data || []).forEach((it: any) => {
            const code = it.scanned_code || (it.notes?.startsWith('Escaneado:') ? it.notes.slice(10).trim().split(' ')[0] : '');
            if (code) scannedCodesRef.current.add(code);
          });
          // Restore location state if plan is by_location
          if (byLocation && itemsRes.data?.length > 0) {
            const locItem = itemsRes.data.find((it: any) => it.location_id);
            if (locItem) {
              try {
                const locRes = await api.get(`/inventory-counts/location-by-code?code=${encodeURIComponent(locItem.location_code)}`);
                if (locRes.data?.id) {
                  setCurrentLocation(locRes.data);
                  locationIdRef.current = locRes.data.id;
                  awaitingLocRef.current = false;
                  setAwaitingLocation(false);
                }
              } catch (_) {}
            }
          }
        } else {
          const res = await api.post(`/inventory-counts/plans/${plan.id}/sessions`, { device_id: 'web', device_name: 'Navegador Web' });
          setSessionId(res.data.id);
        }
      } catch (e: any) { setLastError('Error iniciando sesión: ' + (e.response?.data?.error || e.message)); setTimeout(() => setLastError(null), 4000); }
      setLoading(false);
    })();
    return () => stopCamera();
  }, []);

  const stopCamera = useCallback(() => {
    if (animRef.current) { cancelAnimationFrame(animRef.current); animRef.current = 0; }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    setCameraOn(false);
  }, []);

  const decodeLoop = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) {
      animRef.current = requestAnimationFrame(decodeLoop);
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) { animRef.current = requestAnimationFrame(decodeLoop); return; }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = jsQR(imageData.data, imageData.width, imageData.height);

    if (code) {
      const now = Date.now();
      if (code.data !== lastCodeRef.current || now - lastCodeTimeRef.current > 2000) {
        lastCodeRef.current = code.data;
        lastCodeTimeRef.current = now;
        submitCountRef.current(code.data);
      }
    }
    animRef.current = requestAnimationFrame(decodeLoop);
  }, []);

  const startCamera = useCallback(async () => {
    setCamError('');
    setCameraOn(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 640 }, height: { ideal: 480 } }
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) { stream.getTracks().forEach(t => t.stop()); return; }
      video.srcObject = stream;
      await video.play();
      setCameraOn(true);
      lastCodeRef.current = '';
      animRef.current = requestAnimationFrame(decodeLoop);
    } catch (err: any) {
      console.error('Camera error:', err);
      setCamError(err.message || 'Error al abrir cámara');
    }
  }, [decodeLoop]);

  const handleManualSubmit = async () => {
    if (!barcodeInput.trim() || !sessionId) return;
    await submitCountRef.current(barcodeInput.trim());
  };

  const deleteItem = async (itemId: number, scannedCode: string) => {
    try {
      await api.delete(`/inventory-counts/plans/${plan.id}/sessions/${sessionId}/count/${itemId}`);
      scannedCodesRef.current.delete(scannedCode);
      setCountedItems(prev => prev.filter(i => i.id !== itemId));
    } catch (e: any) {
      setLastError('Error al eliminar: ' + (e.response?.data?.error || e.message));
      setTimeout(() => setLastError(null), 3000);
    }
  };

  const finishSession = async () => {
    setShowFinishSummary(true);
  };

  const confirmFinish = async () => {
    if (!sessionId) return;
    setFinishing(true);
    stopCamera();
    try {
      await api.post(`/inventory-counts/plans/${plan.id}/sessions/${sessionId}/finish`);
      onBack();
    } catch (e: any) { setLastError('Error: ' + (e.response?.data?.error || e.message)); setTimeout(() => setLastError(null), 4000); }
    setFinishing(false);
    setShowFinishSummary(false);
  };

  if (loading) return (
    <div style={{
      padding: 40, textAlign: 'center', color: 'var(--text-secondary)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12
    }}>
      <div style={{
        width: 40, height: 40, borderRadius: 12,
        background: 'linear-gradient(135deg,#6366f122,#8b5cf622)',
        animation: 'pulse 1.5s ease-in-out infinite'
      }} />
      <span style={{ fontSize: 13, fontWeight: 600 }}>Iniciando sesión de conteo...</span>
    </div>
  );

  return (
    <div style={{ padding: '12px', maxWidth: 480, margin: '0 auto' }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        marginBottom: 12, gap: 8
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, flex: 1 }}>
          <button type="button" onClick={onBack}
            style={{
              width: 40, height: 40, borderRadius: 12, border: '1px solid var(--border-color)',
              background: 'var(--bg-surface)', color: 'var(--text-secondary)',
              cursor: 'pointer', display: 'flex', alignItems: 'center',
              justifyContent: 'center', flexShrink: 0
            }}>
            <ArrowLeft size={18} />
          </button>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {plan.name}
            </div>
            <span style={{ fontSize: 11, color: 'var(--text-secondary)', fontWeight: 500 }}>
              {countedItems.length} item{countedItems.length !== 1 ? 's' : ''} contado{countedItems.length !== 1 ? 's' : ''}
              {countedItems[0]?.counted_by_name && <> · <strong>{countedItems[0].counted_by_name}</strong></>}
            </span>
          </div>
        </div>
        <button type="button" onClick={finishSession} disabled={finishing}
          style={{
            height: 40, padding: '0 14px', borderRadius: 10, border: 'none',
            background: 'linear-gradient(135deg,#22c55e,#16a34a)', color: '#fff',
            fontSize: 11, fontWeight: 700, cursor: finishing ? 'default' : 'pointer',
            opacity: finishing ? 0.6 : 1, display: 'flex', alignItems: 'center', gap: 5,
            boxShadow: '0 1px 4px rgba(34,197,94,0.3)', flexShrink: 0
          }}>
          <StopCircle size={14} /> Finalizar
        </button>
      </div>

      {/* Location banner */}
      {byLocation && (
        <div style={{
          borderRadius: 12, border: '1px solid',
          borderColor: awaitingLocation ? 'var(--border-color)' : '#6366f144',
          background: awaitingLocation ? 'var(--bg-surface)' : '#6366f110',
          padding: '10px 14px', marginBottom: 12,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8
        }}>
          {awaitingLocation ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <MapPin size={16} style={{ color: '#6366f1', flexShrink: 0 }} />
                <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>
                  Escaneá el código de la <strong>ubicación</strong>
                </span>
              </div>
              <span style={{ fontSize: 18, flexShrink: 0 }}>📍</span>
            </>
          ) : currentLocation && (
            <>
              <div>
                <span style={{ fontSize: 9, fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em', display: 'block' }}>
                  Ubicación actual
                </span>
                <span style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)' }}>
                  {currentLocation.code}
                </span>
                <span style={{ fontSize: 11, color: 'var(--text-secondary)', marginLeft: 6 }}>
                  {currentLocation.warehouse_name}
                </span>
              </div>
              <button type="button" onClick={() => {
                setCurrentLocation(null); locationIdRef.current = null;
                awaitingLocRef.current = true; setAwaitingLocation(true);
              }}
                style={{
                  height: 32, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border-color)',
                  background: 'transparent', color: 'var(--text-secondary)', fontSize: 10,
                  fontWeight: 700, cursor: 'pointer', flexShrink: 0
                }}>
                Cambiar
              </button>
            </>
          )}
        </div>
      )}

      {/* Camera + Input Card */}
      <div style={{
        background: 'var(--bg-surface)', borderRadius: 16, border: '1px solid var(--border-color)',
        padding: 14, marginBottom: 12, position: 'relative'
      }}>
        {/* Scan flash overlay */}
        <div ref={scanFlashRef} style={{
          position: 'absolute', inset: 0, borderRadius: 16, pointerEvents: 'none',
          background: 'rgba(99,102,241,0.3)', opacity: 0, transition: 'opacity 0.15s',
          zIndex: 5
        }} />

        {/* Video area */}
        <div style={{
          width: '100%', aspectRatio: '1', maxHeight: 280,
          borderRadius: 12, overflow: 'hidden', background: '#000',
          position: 'relative', marginBottom: 12
        }}>
          <video ref={videoRef} autoPlay playsInline muted style={{
            width: '100%', height: '100%', objectFit: 'cover',
            display: cameraOn ? 'block' : 'none'
          }} />
          <canvas ref={canvasRef} style={{ display: 'none' }} />

          {/* Scan frame overlay */}
          {cameraOn && (
            <div style={{
              position: 'absolute', inset: '15%', border: '2px solid rgba(99,102,241,0.5)',
              borderRadius: 12, pointerEvents: 'none',
              boxShadow: '0 0 0 9999px rgba(0,0,0,0.3)'
            }}>
              <div style={{
                position: 'absolute', top: -24, left: '50%', transform: 'translateX(-50%)',
                fontSize: 10, color: '#fff', fontWeight: 700, letterSpacing: '0.08em',
                textTransform: 'uppercase', textShadow: '0 1px 4px rgba(0,0,0,0.5)'
              }}>
                <Scan size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                Enfocá el código QR / barras
              </div>
            </div>
          )}

          {/* Camera start / error states */}
          {!cameraOn && !camError && (
            <div style={{
              position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: 10,
              background: 'linear-gradient(180deg,#1a1a2e,#000)'
            }}>
              <button type="button" onClick={startCamera}
                style={{
                  width: 64, height: 64, borderRadius: 20,
                  background: 'linear-gradient(135deg,#6366f1,#8b5cf6)',
                  border: 'none', color: '#fff', cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 4px 16px rgba(99,102,241,0.4)'
                }}>
                <Camera size={28} />
              </button>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#888' }}>
                Tocar para abrir cámara
              </span>
            </div>
          )}
          {camError && (
            <div style={{
              position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
              alignItems: 'center', justifyContent: 'center', gap: 10, padding: 16,
              background: '#1a1a2e'
            }}>
              <span style={{ color: '#ef4444', fontSize: 11, textAlign: 'center' }}>{camError}</span>
              <button type="button" onClick={startCamera}
                style={{
                  height: 40, padding: '0 16px', borderRadius: 10,
                  border: '1.5px solid #ef4444', background: 'transparent',
                  color: '#ef4444', fontSize: 12, fontWeight: 700, cursor: 'pointer'
                }}>
                Reintentar
              </button>
            </div>
          )}
        </div>

        {/* Camera toggle */}
        {cameraOn && (
          <button type="button" onClick={stopCamera}
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              width: '100%', height: 40, borderRadius: 10, border: '1.5px solid #ef4444',
              background: '#ef444411', color: '#ef4444', fontSize: 11, fontWeight: 700,
              cursor: 'pointer', marginBottom: 12
            }}>
            <X size={14} /> Detener Cámara
          </button>
        )}

        {/* Input row */}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input ref={inputRef}
            value={barcodeInput} onChange={e => setBarcodeInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleManualSubmit()}
            placeholder={awaitingLocation ? 'Código de ubicación...' : 'Escanear código...'}
            style={{
              flex: 1, height: 48, padding: '0 12px', borderRadius: 10,
              border: '1.5px solid var(--border-color)',
              background: 'var(--bg-main)', color: 'var(--text-primary)',
              fontSize: 16, fontWeight: 700, outline: 'none',
              letterSpacing: '0.08em', fontFamily: 'monospace'
            }}
          />
          <button type="button" onClick={handleManualSubmit}
            style={{
              width: 48, height: 48, borderRadius: 12, border: 'none',
              background: 'linear-gradient(135deg,#6366f1,#8b5cf6)', color: '#fff',
              cursor: 'pointer', display: 'flex', alignItems: 'center',
              justifyContent: 'center', flexShrink: 0,
              boxShadow: '0 2px 6px rgba(99,102,241,0.3)'
            }}>
            <CornerDownLeft size={18} />
          </button>
        </div>
      </div>

      {/* Scan feedback toast */}
      {lastScanned && (
        <div style={{
          borderRadius: 12, padding: '10px 14px', marginBottom: 12,
          display: 'flex', alignItems: 'center', gap: 10,
          background: 'linear-gradient(135deg,#22c55e,#16a34a)',
          color: '#fff', boxShadow: '0 2px 8px rgba(34,197,94,0.3)',
          animation: 'slideDown 0.3s ease'
        }}>
          <CheckCircle size={18} style={{ flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {lastScanned.article_name}
            </div>
            <div style={{ fontSize: 11, opacity: 0.85 }}>
              Cantidad: {lastScanned.counted_quantity}
            </div>
          </div>
        </div>
      )}
      {lastError && (
        <div style={{
          borderRadius: 12, padding: '10px 14px', marginBottom: 12,
          display: 'flex', alignItems: 'center', gap: 10,
          background: 'linear-gradient(135deg,#ef4444,#dc2626)',
          color: '#fff', boxShadow: '0 2px 8px rgba(239,68,68,0.3)',
          animation: 'slideDown 0.3s ease'
        }}>
          <X size={18} style={{ flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700 }}>
              {lastError}
            </div>
          </div>
        </div>
      )}

      {/* Scanned count indicator */}
      <div style={{
        display: 'flex', gap: 8, marginBottom: 10,
        fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em'
      }}>
        <div style={{
          flex: 1, borderRadius: 8, padding: '8px 10px', textAlign: 'center',
          background: 'linear-gradient(135deg,#22c55e22,#16a34a22)',
          color: '#22c55e'
        }}>
          <div style={{ fontSize: 18, fontWeight: 900 }}>{countedItems.length}</div>
          <div style={{ fontSize: 9, opacity: 0.8 }}>Items</div>
        </div>
        <div style={{
          flex: 1, borderRadius: 8, padding: '8px 10px', textAlign: 'center',
          background: 'linear-gradient(135deg,#6366f122,#8b5cf622)',
          color: '#8b5cf6'
        }}>
          <div style={{ fontSize: 18, fontWeight: 900 }}>
            {countedItems.reduce((s: number, i: any) => s + (parseFloat(i.counted_quantity) || 0), 0)}
          </div>
          <div style={{ fontSize: 9, opacity: 0.8 }}>Unidades</div>
        </div>
        <div style={{
          flex: 1, borderRadius: 8, padding: '8px 10px', textAlign: 'center',
          background: 'linear-gradient(135deg,#f59e0b22,#d9770622)',
          color: '#f59e0b'
        }}>
          <div style={{ fontSize: 18, fontWeight: 900 }}>
            {new Set(countedItems.map((i: any) => i.location_code).filter(Boolean)).size}
          </div>
          <div style={{ fontSize: 9, opacity: 0.8 }}>Ubic.</div>
        </div>
      </div>

      {/* Counted items list */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        marginBottom: 8
      }}>
        <h3 style={{
          fontSize: 10, fontWeight: 700, color: 'var(--text-secondary)', margin: 0,
          textTransform: 'uppercase', letterSpacing: '0.08em'
        }}>
          Items Contados ({countedItems.length})
        </h3>
        {countedItems.length > 0 && (
          <span style={{ fontSize: 10, color: 'var(--text-secondary)', fontWeight: 600 }}>
            Total: {countedItems.reduce((s, i) => s + (parseFloat(i.counted_quantity) || 0), 0)} u.
          </span>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 300, overflowY: 'auto' }}>
        {countedItems.map((item: any) => (
          <div key={item.id} style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            background: 'var(--bg-surface)', borderRadius: 10, border: '1px solid var(--border-color)',
            padding: '10px 14px', minHeight: 44
          }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)', fontFamily: 'monospace', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {item.barcode || `SKU #${item.variant_id}`}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontFamily: 'monospace', marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {item.scanned_code}
              </div>
            </div>
            <button onClick={() => deleteItem(item.id, item.scanned_code)} style={{
              marginLeft: 8, background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444',
              display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 4, flexShrink: 0
            }} title="Eliminar">
              <Trash2 size={16} />
            </button>
            <div style={{
              marginLeft: 10, minWidth: 36, height: 36, borderRadius: 10,
              background: 'linear-gradient(135deg,#22c55e22,#16a34a22)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 16, fontWeight: 900, color: '#22c55e', flexShrink: 0,
              padding: '0 10px'
            }}>
              {item.counted_quantity}
            </div>
          </div>
        ))}
        {countedItems.length === 0 && (
          <div style={{
            padding: '40px 20px', textAlign: 'center', color: 'var(--text-secondary)',
            fontSize: 13, fontWeight: 500
          }}>
            <Scan size={32} style={{ opacity: 0.3, marginBottom: 8, display: 'block', margin: '0 auto 8px' }} />
            Escaneá o ingresá códigos para comenzar el conteo
          </div>
        )}
      </div>

      {/* Bottom spacing */}
      <div style={{ height: 24 }} />

      {/* Finish summary modal */}
      {showFinishSummary && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: 'rgba(0,0,0,0.6)', padding: 16
        }}>
          <div style={{
            background: '#fff', borderRadius: 20,
            boxShadow: '0 8px 32px rgba(0,0,0,0.2)', maxWidth: 440, width: '100%',
            padding: 28, maxHeight: '85vh', overflow: 'auto'
          }}>
            <h3 style={{ margin: '0 0 20px', fontSize: 18, fontWeight: 800, textAlign: 'center', color: '#1e293b' }}>
              Resumen de Conteo
            </h3>
            {countedItems[0]?.counted_by_name && (
              <div style={{ textAlign: 'center', fontSize: 12, color: '#64748b', marginBottom: 16 }}>
                Contado por: <strong>{countedItems[0].counted_by_name}</strong>
              </div>
            )}

            {/* Totals */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 20 }}>
              {[
                { label: 'Items', value: countedItems.length, color: '#22c55e', bg: '#f0fdf4' },
                { label: 'Series', value: countedItems.filter((i: any) => i.scanned_code?.length > 5).length, color: '#3b82f6', bg: '#eff6ff' },
                { label: 'Unidades', value: countedItems.reduce((s: number, i: any) => s + (parseFloat(i.counted_quantity) || 0), 0), color: '#8b5cf6', bg: '#f5f3ff' },
                { label: 'Ubic.', value: new Set(countedItems.map((i: any) => i.location_code).filter(Boolean)).size, color: '#f59e0b', bg: '#fffbeb' }
              ].map(b => (
                <div key={b.label} style={{
                  borderRadius: 12, padding: '14px 12px', textAlign: 'center',
                  background: b.bg
                }}>
                  <div style={{ fontSize: 24, fontWeight: 900, color: b.color }}>{b.value}</div>
                  <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#64748b', marginTop: 2 }}>{b.label}</div>
                </div>
              ))}
            </div>

            {/* Per SKU breakdown */}
            {(() => {
              const skuMap = new Map<string, { barcode: string; qty: number }>();
              for (const it of countedItems) {
                const key = it.barcode || it.scanned_code || `#${it.variant_id}`;
                if (!skuMap.has(key)) skuMap.set(key, { barcode: key, qty: 0 });
                const e = skuMap.get(key)!;
                e.qty += parseFloat(it.counted_quantity) || 0;
              }
              return (
                <div style={{ marginBottom: 20 }}>
                  <div style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#64748b', marginBottom: 8 }}>Detalle por SKU</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {[...skuMap.entries()].map(([key, e]) => (
                      <div key={key} style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        padding: '8px 12px', borderRadius: 10, background: '#f8fafc'
                      }}>
                        <span style={{ fontWeight: 700, fontSize: 13, fontFamily: 'monospace', color: '#1e293b' }}>{e.barcode}</span>
                        <span style={{ fontWeight: 900, fontSize: 15, color: '#22c55e' }}>{e.qty}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* Actions */}
            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={() => setShowFinishSummary(false)} style={{
                flex: 1, padding: '14px 0', borderRadius: 12, border: '1.5px solid #e2e8f0',
                background: '#fff', color: '#475569', fontWeight: 700, fontSize: 14, cursor: 'pointer'
              }}>
                Seguir escaneando
              </button>
              <button onClick={confirmFinish} disabled={finishing} style={{
                flex: 1, padding: '14px 0', borderRadius: 12, border: 'none',
                background: 'linear-gradient(135deg,#22c55e,#16a34a)', color: '#fff', fontWeight: 700, fontSize: 14, cursor: 'pointer',
                opacity: finishing ? 0.6 : 1
              }}>
                {finishing ? 'Finalizando...' : 'Finalizar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
