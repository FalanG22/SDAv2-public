import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Printer, Warehouse, Search, CheckSquare, Square, MapPin, Eye, X } from 'lucide-react';

interface Location {
  id: number;
  code: string;
  name: string;
  warehouse_id: number;
  warehouse_name: string;
  x_coord: number;
  y_coord: number;
  z_coord: number;
}

const LABEL_TEMPLATES = [
  { name: 'Estante chico (70x25mm)', width: 70, height: 25 },
  { name: 'Estante grande (70x40mm)', width: 70, height: 40 },
  { name: 'Producto (50x30mm)', width: 50, height: 30 },
  { name: 'Grande (100x50mm)', width: 100, height: 50 },
  { name: 'Personalizado', width: 0, height: 0, custom: true },
];

const SHEET_SIZES = {
  A4: { w: 210, h: 297, label: 'A4 (210×297mm)' },
  Carta: { w: 216, h: 279, label: 'Carta (216×279mm)' },
};

const MARGIN_MM = 10;

function computeFontSizes(w: number, h: number) {
  const area = w * h;
  if (area >= 5000) return { code: 22, info: 10, qr: 12 };
  if (area >= 2500) return { code: 16, info: 7, qr: 8 };
  if (area >= 1500) return { code: 12, info: 6, qr: 6.5 };
  return { code: 10, info: 5, qr: 5.5 };
}

function singleLabelHtml(loc: Location, wMm: number, hMm: number) {
  const f = computeFontSizes(wMm, hMm);
  const qrSize = Math.min(f.qr * 1.8, wMm * 0.3);
  const qrApiSize = Math.round(qrSize * 3.78);
  const innerPad = Math.max(1, Math.min(3, wMm * 0.04));
  const hasRoomForInfo = hMm >= 22;
  const hasRoomForQr = hMm >= 16;
  const infoLine = `${loc.warehouse_name}${loc.x_coord != null ? ' F:' + loc.x_coord : ''}${loc.y_coord != null ? ' C:' + loc.y_coord : ''}${loc.z_coord != null ? ' N:' + loc.z_coord : ''}`;
  return `
    <div style="
      width: ${wMm}mm; height: ${hMm}mm;
      border: 1.5px solid #000;
      padding: ${innerPad}mm;
      margin: 1.5mm;
      display: inline-flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      box-sizing: border-box;
      page-break-inside: avoid;
      overflow: hidden;
    ">
      <div style="font-size: ${f.code}px; font-weight: 900; font-family: monospace; letter-spacing: 0.06em; line-height: 1.15; text-align: center; word-break: break-all;">
        ${loc.code}
      </div>
      ${hasRoomForInfo ? `<div style="font-size: ${f.info}px; color: #555; margin-top: 0.3mm; text-align: center; line-height: 1.2;">${infoLine}</div>` : ''}
      ${hasRoomForQr ? `<div style="margin-top: 0.3mm;"><img src="https://api.qrserver.com/v1/create-qr-code/?size=${qrApiSize}x${qrApiSize}&data=${encodeURIComponent(loc.code)}" style="width: ${qrSize}mm; height: ${qrSize}mm;" alt="${loc.code}" /></div>` : ''}
    </div>
  `;
}

export default function InventoryLocationLabels() {
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [whId, setWhId] = useState<number | ''>('');
  const [locations, setLocations] = useState<Location[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [templateIdx, setTemplateIdx] = useState(0);
  const [customW, setCustomW] = useState(70);
  const [customH, setCustomH] = useState(25);
  const [printMode, setPrintMode] = useState<'thermal' | 'sheet'>('thermal');
  const [sheetSize, setSheetSize] = useState<'A4' | 'Carta'>('A4');
  const [previewLocations, setPreviewLocations] = useState<Location[] | null>(null);

  useEffect(() => {
    api.get('/warehouses').then(r => setWarehouses(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!whId) return;
    setLoading(true);
    api.get(`/logistics/locations?warehouse_id=${whId}`)
      .then(r => {
        setLocations(r.data);
        setSelected(new Set());
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [whId]);

  const tpl = LABEL_TEMPLATES[templateIdx];
  const labelW = tpl.custom ? customW : tpl.width;
  const labelH = tpl.custom ? customH : tpl.height;

  const toggle = (id: number) => {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    if (selected.size === filtered.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filtered.map(l => l.id)));
    }
  };

  const filtered = locations.filter(l =>
    !searchTerm || l.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
    l.name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handlePrint = () => {
    const toPrint = filtered.filter(l => selected.has(l.id));
    if (toPrint.length === 0) return;
    if (printMode === 'sheet') {
      openSheetPrintWindow(toPrint, labelW, labelH, sheetSize);
    } else {
      openThermalPrintWindow(toPrint, labelW, labelH);
    }
  };

  // Compute layout for sheet mode
  const sheetInfo = (() => {
    if (!whId || selected.size === 0) return null;
    const s = SHEET_SIZES[sheetSize];
    const gap = 3;
    const usableW = s.w - MARGIN_MM * 2;
    const usableH = s.h - MARGIN_MM * 2;
    const cols = Math.floor((usableW + gap) / (labelW + gap));
    const rows = Math.floor((usableH + gap) / (labelH + gap));
    const perPage = cols * rows;
    const pages = Math.ceil(selected.size / perPage);
    return { cols, rows, perPage, pages, sheetW: s.w, sheetH: s.h, margin: MARGIN_MM };
  })();

  return (
    <div style={{ padding: 24, maxWidth: 1200, margin: '0 auto' }}>
      <div style={{
        background: 'var(--bg-surface)', borderRadius: 16,
        border: '1px solid var(--border-color)', padding: 24
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
          <MapPin size={24} style={{ color: 'var(--accent)' }} />
          <h2 style={{ margin: 0, fontWeight: 800, fontSize: 18, color: 'var(--text-primary)' }}>
            Imprimir Etiquetas de Ubicaciones
          </h2>
        </div>

        {/* Filters row */}
        <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap', alignItems: 'end' }}>
          <div style={{ position: 'relative', flex: '0 0 220px' }}>
            <Warehouse size={16} style={{
              position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)',
              color: 'var(--text-secondary)', pointerEvents: 'none'
            }} />
            <select value={whId} onChange={e => setWhId(e.target.value ? Number(e.target.value) : '')}
              style={{
                width: '100%', height: 40, paddingLeft: 36, borderRadius: 10,
                background: 'var(--bg)', color: 'var(--text-primary)',
                border: '1px solid var(--border-color)', fontSize: 13, fontWeight: 600,
                outline: 'none', cursor: 'pointer'
              }}>
              <option value="">Seleccionar depósito...</option>
              {warehouses.map(w => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </div>

          <div style={{ flex: '0 0 200px' }}>
            <select value={templateIdx} onChange={e => setTemplateIdx(Number(e.target.value))}
              style={{
                width: '100%', height: 40, paddingLeft: 12, borderRadius: 10,
                background: 'var(--bg)', color: 'var(--text-primary)',
                border: '1px solid var(--border-color)', fontSize: 12, fontWeight: 600,
                outline: 'none', cursor: 'pointer'
              }}>
              {LABEL_TEMPLATES.map((t, i) => (
                <option key={i} value={i}>{t.custom ? `Personalizado (${customW}x${customH}mm)` : t.name}</option>
              ))}
            </select>
          </div>

          {tpl.custom && (
            <>
              <div>
                <span style={{ fontSize: 10, color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block', marginBottom: 4 }}>Ancho mm</span>
                <input type="number" value={customW} onChange={e => setCustomW(Math.max(20, Number(e.target.value)))}
                  style={{ width: 70, height: 40, borderRadius: 10, background: 'var(--bg)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', fontSize: 13, fontWeight: 600, textAlign: 'center', outline: 'none' }} />
              </div>
              <div>
                <span style={{ fontSize: 10, color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block', marginBottom: 4 }}>Alto mm</span>
                <input type="number" value={customH} onChange={e => setCustomH(Math.max(15, Number(e.target.value)))}
                  style={{ width: 70, height: 40, borderRadius: 10, background: 'var(--bg)', color: 'var(--text-primary)', border: '1px solid var(--border-color)', fontSize: 13, fontWeight: 600, textAlign: 'center', outline: 'none' }} />
              </div>
            </>
          )}

          <div style={{ position: 'relative', flex: '1 1 160px' }}>
            <Search size={16} style={{
              position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)',
              color: 'var(--text-secondary)', pointerEvents: 'none'
            }} />
            <input value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
              placeholder="Buscar ubicación..." disabled={!whId}
              style={{
                width: '100%', height: 40, paddingLeft: 36, borderRadius: 10,
                background: 'var(--bg)', color: 'var(--text-primary)',
                border: '1px solid var(--border-color)', fontSize: 13, outline: 'none'
              }} />
          </div>
        </div>

        {/* Print mode + Action buttons */}
        {whId && (
          <>
            <div style={{ display: 'flex', gap: 10, marginBottom: 16, alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', background: 'var(--bg)', borderRadius: 10, border: '1px solid var(--border-color)', overflow: 'hidden' }}>
                <button type="button" onClick={() => setPrintMode('thermal')}
                  style={{
                    padding: '8px 16px', border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700,
                    background: printMode === 'thermal' ? 'var(--accent)' : 'transparent',
                    color: printMode === 'thermal' ? '#fff' : 'var(--text-secondary)',
                    transition: 'all 0.15s'
                  }}>
                  Térmica (rollo)
                </button>
                <button type="button" onClick={() => setPrintMode('sheet')}
                  style={{
                    padding: '8px 16px', border: 'none', cursor: 'pointer', fontSize: 12, fontWeight: 700,
                    background: printMode === 'sheet' ? 'var(--accent)' : 'transparent',
                    color: printMode === 'sheet' ? '#fff' : 'var(--text-secondary)',
                    transition: 'all 0.15s'
                  }}>
                  Hoja {sheetSize === 'A4' ? 'A4' : 'Carta'}
                </button>
              </div>

              {printMode === 'sheet' && (
                <select value={sheetSize} onChange={e => setSheetSize(e.target.value as 'A4' | 'Carta')}
                  style={{
                    height: 36, borderRadius: 10, padding: '0 10px',
                    background: 'var(--bg)', color: 'var(--text-primary)',
                    border: '1px solid var(--border-color)', fontSize: 12, fontWeight: 600,
                    outline: 'none', cursor: 'pointer'
                  }}>
                  {Object.entries(SHEET_SIZES).map(([k, v]) => (
                    <option key={k} value={k}>{v.label}</option>
                  ))}
                </select>
              )}

              <div style={{ flex: 1 }} />

              <button type="button" onClick={selectAll}
                style={{
                  height: 40, padding: '0 16px', borderRadius: 10, border: '1px solid var(--border-color)',
                  background: 'var(--bg)', color: 'var(--text-primary)', fontWeight: 600, fontSize: 12,
                  cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6
                }}>
                {selected.size === filtered.length ? <Square size={14} /> : <CheckSquare size={14} />}
                {selected.size === filtered.length ? 'Deseleccionar todo' : `Seleccionar todo (${filtered.length})`}
              </button>

              <button type="button" onClick={() => setPreviewLocations(filtered.filter(l => selected.has(l.id)))}
                disabled={selected.size === 0}
                style={{
                  height: 40, padding: '0 16px', borderRadius: 10, border: '1px solid var(--border-color)',
                  background: 'var(--bg)', color: selected.size === 0 ? 'var(--border-color)' : 'var(--text-primary)',
                  fontWeight: 600, fontSize: 12, cursor: selected.size === 0 ? 'default' : 'pointer',
                  display: 'flex', alignItems: 'center', gap: 6, opacity: selected.size === 0 ? 0.5 : 1
                }}>
                <Eye size={16} />
                Vista previa
              </button>

              <button type="button" onClick={handlePrint} disabled={selected.size === 0}
                style={{
                  height: 40, padding: '0 20px', borderRadius: 10, border: 'none',
                  background: selected.size === 0 ? 'var(--border-color)' : 'var(--accent)',
                  color: '#fff', fontWeight: 700, fontSize: 12, cursor: selected.size === 0 ? 'default' : 'pointer',
                  display: 'flex', alignItems: 'center', gap: 6, opacity: selected.size === 0 ? 0.5 : 1
                }}>
                <Printer size={16} />
                Imprimir ({selected.size})
              </button>
            </div>

            {/* Layout info for sheet mode */}
            {printMode === 'sheet' && sheetInfo && selected.size > 0 && (
              <div style={{
                marginBottom: 16, padding: '10px 14px', borderRadius: 10,
                background: 'var(--bg)', border: '1px dashed var(--border-color)',
                fontSize: 12, color: 'var(--text-secondary)', fontWeight: 500
              }}>
                {sheetInfo.pages > 1
                  ? `Se distribuirán en ${sheetInfo.pages} hojas ${SHEET_SIZES[sheetSize].label} (${sheetInfo.cols} cols × ${sheetInfo.rows} filas = ${sheetInfo.perPage} etiquetas por hoja)`
                  : `Caben todas en 1 hoja ${SHEET_SIZES[sheetSize].label} (${sheetInfo.cols} cols × ${sheetInfo.rows} filas)`}
              </div>
            )}

            {/* Live layout preview mini */}
            {selected.size > 0 && (
              <div style={{
                marginBottom: 20, padding: 12, borderRadius: 10,
                background: 'var(--bg)', border: '1px dashed var(--border-color)',
                overflow: 'auto'
              }}>
                <div style={{ fontSize: 10, color: 'var(--text-secondary)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
                  {printMode === 'thermal'
                    ? `Vista previa térmica — etiqueta ${labelW}×${labelH}mm`
                    : `Distribución en ${SHEET_SIZES[sheetSize].label} — escala reducida`}
                </div>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', minHeight: 40, alignItems: 'center' }}>
                  {printMode === 'thermal' ? (
                    filtered.filter(l => selected.has(l.id)).slice(0, 20).map(loc => (
                      <div key={loc.id} style={{
                        width: Math.min(labelW * 1.2, 80), height: Math.min(labelH * 1.2, 50),
                        border: '1px solid var(--accent)', borderRadius: 3,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: Math.min(labelW * 0.12, 9), fontWeight: 800,
                        fontFamily: 'monospace', background: '#fff', color: '#000',
                        flexShrink: 0, padding: 2, overflow: 'hidden'
                      }}>
                        {loc.code}
                      </div>
                    ))
                  ) : sheetInfo ? (
                    (() => {
                      const toPrint = filtered.filter(l => selected.has(l.id));
                      const gap = 3;
                      const scale = Math.min(
                        150 / sheetInfo.sheetW, // fit width
                        200 / sheetInfo.sheetH  // fit height
                      );
                      const sheetPxW = sheetInfo.sheetW * scale;
                      const sheetPxH = sheetInfo.sheetH * scale;
                      const marginPx = sheetInfo.margin * scale;
                      const labelPxW = labelW * scale;
                      const labelPxH = labelH * scale;
                      const gapPx = gap * scale;
                      return (
                        <div style={{
                          background: '#fff', borderRadius: 4, padding: 6,
                          boxShadow: '0 1px 4px rgba(0,0,0,0.1)'
                        }}>
                          <div style={{
                            width: sheetPxW, height: sheetPxH,
                            border: '1px solid #ccc', position: 'relative',
                            background: '#fafafa'
                          }}>
                            <div style={{
                              position: 'absolute', left: marginPx, top: marginPx,
                              right: marginPx, bottom: marginPx
                            }}>
                              {toPrint.slice(0, sheetInfo.perPage).map((loc, idx) => {
                                const col = idx % sheetInfo.cols;
                                const row = Math.floor(idx / sheetInfo.cols);
                                return (
                                  <div key={loc.id} style={{
                                    position: 'absolute',
                                    left: col * (labelPxW + gapPx),
                                    top: row * (labelPxH + gapPx),
                                    width: labelPxW, height: labelPxH,
                                    border: '1px solid var(--accent)',
                                    borderRadius: 1.5, background: '#fff',
                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    fontSize: Math.max(4, Math.min(labelW * 0.08, 8)),
                                    fontWeight: 800, fontFamily: 'monospace', color: '#000',
                                    overflow: 'hidden', padding: 1
                                  }}>
                                    {loc.code}
                                  </div>
                                );
                              })}
                              {toPrint.length > sheetInfo.perPage && (
                                <div style={{
                                  position: 'absolute', bottom: 2, right: 4,
                                  fontSize: 8, color: '#999', fontWeight: 600
                                }}>
                                  +{toPrint.length - sheetInfo.perPage} etiquetas en {sheetInfo.pages - 1} hoja(s) más
                                </div>
                              )}
                            </div>
                          </div>
                          <div style={{ fontSize: 8, color: '#999', textAlign: 'center', marginTop: 4 }}>
                            Hoja {SHEET_SIZES[sheetSize].label} — {sheetInfo.cols}×{sheetInfo.rows} = {sheetInfo.perPage} etiquetas/hoja
                          </div>
                        </div>
                      );
                    })()
                  ) : null}
                </div>
              </div>
            )}
          </>
        )}

        {/* Locations Grid */}
        {!whId && (
          <div style={{
            textAlign: 'center', padding: '60px 20px', color: 'var(--text-secondary)',
            fontSize: 14, fontWeight: 500
          }}>
            Seleccioná un depósito para ver sus ubicaciones
          </div>
        )}
        {whId && loading && (
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-secondary)' }}>Cargando ubicaciones...</div>
        )}
        {whId && !loading && filtered.length === 0 && (
          <div style={{
            textAlign: 'center', padding: 40, color: 'var(--text-secondary)', fontWeight: 500
          }}>
            No se encontraron ubicaciones en este depósito
          </div>
        )}
        {whId && !loading && filtered.length > 0 && (
          <div style={{
            display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10
          }}>
            {filtered.map(loc => {
              const isSelected = selected.has(loc.id);
              return (
                <div key={loc.id} onClick={() => toggle(loc.id)}
                  style={{
                    borderRadius: 10, border: isSelected ? '2px solid var(--accent)' : '1px solid var(--border-color)',
                    background: isSelected ? '#6366f110' : 'var(--bg)', padding: 12,
                    cursor: 'pointer', userSelect: 'none',
                    transition: 'all 0.15s ease',
                    ...(isSelected ? { boxShadow: '0 0 0 1px var(--accent)' } : {})
                  }}>
                  <div style={{
                    fontSize: 16, fontWeight: 800, color: 'var(--text-primary)',
                    fontFamily: 'monospace', letterSpacing: '0.02em', marginBottom: 4
                  }}>
                    {loc.code}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontWeight: 500 }}>
                    {loc.warehouse_name}
                  </div>
                  {loc.x_coord != null && (
                    <div style={{ fontSize: 10, color: 'var(--text-secondary)', marginTop: 4 }}>
                      Fila: {loc.x_coord} / Col: {loc.y_coord} / Nivel: {loc.z_coord}
                    </div>
                  )}
                  <div style={{ marginTop: 8, fontSize: 10, color: isSelected ? 'var(--accent)' : 'var(--text-secondary)', fontWeight: 600 }}>
                    {isSelected ? '✓ Seleccionada' : 'Click para seleccionar'}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Preview Modal */}
      {previewLocations && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          background: 'rgba(0,0,0,0.5)', display: 'flex',
          alignItems: 'center', justifyContent: 'center',
          padding: 24
        }} onClick={() => setPreviewLocations(null)}>
          <div style={{
            background: 'var(--bg-surface)', borderRadius: 20, maxWidth: 900,
            width: '100%', maxHeight: '90vh', overflow: 'auto',
            padding: 24, boxShadow: '0 20px 60px rgba(0,0,0,0.3)'
          }} onClick={e => e.stopPropagation()}>
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              marginBottom: 20
            }}>
              <h3 style={{ margin: 0, fontWeight: 800, fontSize: 16, color: 'var(--text-primary)' }}>
                Vista previa — {printMode === 'thermal' ? 'Impresión térmica' : `${SHEET_SIZES[sheetSize].label}`}
              </h3>
              <button type="button" onClick={() => setPreviewLocations(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)', padding: 4 }}>
                <X size={20} />
              </button>
            </div>

            <div style={{
              background: '#fff', borderRadius: 12, padding: 16,
              border: '1px solid var(--border-color)', overflow: 'auto'
            }}>
              {printMode === 'thermal' ? (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {previewLocations.map(loc => (
                    <div key={loc.id} dangerouslySetInnerHTML={{
                      __html: singleLabelHtml(loc, labelW, labelH)
                    }} style={{ flexShrink: 0 }} />
                  ))}
                </div>
              ) : (
                (() => {
                  const s = SHEET_SIZES[sheetSize];
                  const gap = 3;
                  const usableW = s.w - MARGIN_MM * 2;
                  const usableH = s.h - MARGIN_MM * 2;
                  const cols = Math.floor((usableW + gap) / (labelW + gap));
                  const rows = Math.floor((usableH + gap) / (labelH + gap));
                  const perPage = cols * rows;
                  const pages: Location[][] = [];
                  for (let i = 0; i < previewLocations.length; i += perPage) {
                    pages.push(previewLocations.slice(i, i + perPage));
                  }

                  // Render at ~1.2px per mm to fit screen
                  const scale = Math.min(700 / s.w, 800 / s.h);
                  const sheetPxW = Math.round(s.w * scale);
                  const sheetPxH = Math.round(s.h * scale);
                  const marginPx = Math.round(MARGIN_MM * scale);
                  const labelPxW = Math.round(labelW * scale);
                  const labelPxH = Math.round(labelH * scale);
                  const gapPx = Math.round(gap * scale);

                  return pages.map((page, pi) => (
                    <div key={pi} style={{
                      marginBottom: pi < pages.length - 1 ? 24 : 0,
                      pageBreakAfter: pi < pages.length - 1 ? 'always' : 'auto'
                    }}>
                      <div style={{ fontSize: 10, color: '#999', marginBottom: 6, fontWeight: 600 }}>
                        Hoja {pi + 1} de {pages.length} — {sheetSize}
                      </div>
                      <div style={{
                        width: sheetPxW, height: sheetPxH,
                        border: '1px solid #ccc', position: 'relative',
                        background: '#fafafa', margin: '0 auto',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.08)'
                      }}>
                        <div style={{
                          position: 'absolute',
                          left: marginPx, top: marginPx,
                          right: marginPx, bottom: marginPx
                        }}>
                          {page.map((loc, idx) => {
                            const col = idx % cols;
                            const row = Math.floor(idx / cols);
                            return (
                              <div key={loc.id} style={{
                                position: 'absolute',
                                left: col * (labelPxW + gapPx),
                                top: row * (labelPxH + gapPx),
                                width: labelPxW, height: labelPxH,
                                border: '1px solid #333',
                                borderRadius: 2, background: '#fff',
                                display: 'flex', flexDirection: 'column',
                                alignItems: 'center', justifyContent: 'center',
                                padding: 2, boxSizing: 'border-box',
                                fontSize: Math.max(5, labelW * 0.08),
                                fontWeight: 900, fontFamily: 'monospace',
                                color: '#000', lineHeight: 1.1,
                                textAlign: 'center',
                                overflow: 'hidden'
                              }}>
                                <div style={{
                                  fontSize: Math.max(5, Math.min(labelW * 0.12, 10)),
                                  fontWeight: 900, fontFamily: 'monospace', color: '#000',
                                  lineHeight: 1.1, textAlign: 'center', wordBreak: 'break-all'
                                }}>
                                  {loc.code}
                                </div>
                                <div style={{
                                  fontSize: Math.max(3, Math.min(labelW * 0.05, 5)),
                                  color: '#555', marginTop: 1
                                }}>
                                  {loc.x_coord != null ? `${loc.x_coord}/${loc.y_coord}` : ''}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ));
                })()
              )}
            </div>

            <div style={{ marginTop: 16, display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" onClick={() => setPreviewLocations(null)}
                style={{
                  height: 40, padding: '0 20px', borderRadius: 10,
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg)', color: 'var(--text-primary)',
                  fontWeight: 600, fontSize: 12, cursor: 'pointer'
                }}>
                Cerrar
              </button>
              <button type="button" onClick={() => { setPreviewLocations(null); handlePrint(); }}
                style={{
                  height: 40, padding: '0 20px', borderRadius: 10, border: 'none',
                  background: 'var(--accent)', color: '#fff',
                  fontWeight: 700, fontSize: 12, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', gap: 6
                }}>
                <Printer size={16} />
                Imprimir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function openThermalPrintWindow(locations: Location[], wMm: number, hMm: number) {
  const printWin = window.open('', '_blank', 'width=700,height=500');
  if (!printWin) { alert('Permita ventanas emergentes para imprimir'); return; }
  printWin.document.write(`
    <!DOCTYPE html>
    <html>
    <head><title>Etiquetas de Ubicaciones - Térmica</title>
    <style>
      @page { margin: 2mm; }
      body { margin: 0; padding: 2mm; font-family: Arial, sans-serif; }
      @media print { body { -webkit-print-color-adjust: exact; } }
    </style>
    </head>
    <body>${locations.map(l => singleLabelHtml(l, wMm, hMm)).join('')}
    <script>window.onload=function(){window.print();window.onafterprint=function(){window.close();};}<\/script>
    </body>
    </html>
  `);
  printWin.document.close();
}

function openSheetPrintWindow(locations: Location[], wMm: number, hMm: number, sheetKey: 'A4' | 'Carta') {
  const s = SHEET_SIZES[sheetKey];
  const gap = 3; // gap between labels in mm
  const usableW = s.w - MARGIN_MM * 2;
  const usableH = s.h - MARGIN_MM * 2;
  const cols = Math.floor((usableW + gap) / (wMm + gap));
  const rows = Math.floor((usableH + gap) / (hMm + gap));
  const perPage = cols * rows;

  const f = computeFontSizes(wMm, hMm);
  const qrSize = Math.min(f.qr * 1.8, wMm * 0.3);
  const qrApiSize = Math.round(qrSize * 3.78);
  const innerPad = Math.max(1, Math.min(3, wMm * 0.04));
  const hasRoomForInfo = hMm >= 22;
  const hasRoomForQr = hMm >= 16;

  const pages: string[] = [];
  for (let i = 0; i < locations.length; i += perPage) {
    const pageLocs = locations.slice(i, i + perPage);
    let labels = '';
    pageLocs.forEach((loc, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const left = MARGIN_MM + col * (wMm + gap);
      const top = MARGIN_MM + row * (hMm + gap);
      const infoLine = `${loc.warehouse_name}${loc.x_coord != null ? ' F:' + loc.x_coord : ''}${loc.y_coord != null ? ' C:' + loc.y_coord : ''}${loc.z_coord != null ? ' N:' + loc.z_coord : ''}`;
      labels += `
      <div style="position:absolute; left:${left}mm; top:${top}mm; width:${wMm}mm; height:${hMm}mm; border:1.5px solid #000; padding:${innerPad}mm; box-sizing:border-box; display:flex; flex-direction:column; align-items:center; justify-content:center; overflow:hidden;">
        <div style="font-size:${f.code}px; font-weight:900; font-family:monospace; letter-spacing:0.06em; line-height:1.15; text-align:center; word-break:break-all;">${loc.code}</div>
        ${hasRoomForInfo ? `<div style="font-size:${f.info}px; color:#555; margin-top:0.3mm; text-align:center; line-height:1.2;">${infoLine}</div>` : ''}
        ${hasRoomForQr ? `<div style="margin-top:0.3mm;"><img src="https://api.qrserver.com/v1/create-qr-code/?size=${qrApiSize}x${qrApiSize}&data=${encodeURIComponent(loc.code)}" style="width:${qrSize}mm;height:${qrSize}mm;" alt="${loc.code}" /></div>` : ''}
      </div>`;
    });
    pages.push(labels);
  }

  const printWin = window.open('', '_blank', 'width=700,height=500');
  if (!printWin) { alert('Permita ventanas emergentes para imprimir'); return; }
  printWin.document.write(`
    <!DOCTYPE html>
    <html>
    <head><title>Etiquetas de Ubicaciones - ${s.label}</title>
    <style>
      @page { margin: 0; size: ${s.w}mm ${s.h}mm; }
      body { margin: 0; padding: 0; font-family: Arial, sans-serif; }
      @media print { body { -webkit-print-color-adjust: exact; } }
      .page { width: ${s.w}mm; height: ${s.h}mm; position: relative; page-break-after: always; box-sizing: border-box; }
      .page:last-child { page-break-after: auto; }
    </style>
    </head>
    <body>
      ${pages.map(html => `<div class="page">${html}</div>`).join('')}
    <script>window.onload=function(){window.print();window.onafterprint=function(){window.close();};}<\/script>
    </body>
    </html>
  `);
  printWin.document.close();
}
