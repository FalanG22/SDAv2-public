import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Box, Typography, Button, Modal, TextField, MenuItem, IconButton, CircularProgress } from '@mui/material';
import { Plus, Edit, Trash2, X, Package, Box as BoxIcon } from 'lucide-react';
import { useToast } from './Toast';

const WarehouseABM = () => {
    const [warehouses, setWarehouses] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [formData, setFormData] = useState({ id: null, name: '', type: 'PT', is_default: false, pto_vta_remito: 1, uses_wms: true, aisles_count: 2, sections_count: 5, levels_count: 2, capacity_per_level: 100 });
    const { showToast } = useToast();

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            const res = await api.get('/warehouses');
            setWarehouses(res.data);
        } catch (e) {
            showToast('Error cargando depósitos', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
        try {
            if (formData.id) {
                await api.put(`/warehouses/${formData.id}`, formData);
                showToast('Depósito actualizado', 'success');
            } else {
                await api.post('/warehouses', formData);
                showToast('Depósito creado', 'success');
            }
            setShowModal(false);
            loadData();
        } catch (e) {
            showToast('Error al guardar depósito', 'error');
        }
    };

    const handleDelete = async (id: number) => {
        if (!confirm('¿Seguro que desea eliminar este depósito?')) return;
        try {
            await api.delete(`/warehouses/${id}`);
            showToast('Depósito eliminado', 'success');
            loadData();
        } catch (e: any) {
            showToast(e.response?.data?.error || 'Error al eliminar', 'error');
        }
    };

    const openModal = (wh?: any) => {
        if (wh) {
            setFormData({ 
                id: wh.id, 
                name: wh.name, 
                type: wh.type, 
                is_default: wh.is_default, 
                pto_vta_remito: wh.pto_vta_remito || 1,
                uses_wms: wh.uses_wms !== false,
                aisles_count: wh.aisles_count ?? 2,
                sections_count: wh.sections_count ?? 5,
                levels_count: wh.levels_count ?? 2,
                capacity_per_level: wh.capacity_per_level ?? 100,
            });
        } else {
            setFormData({ id: null, name: '', type: 'PT', is_default: false, pto_vta_remito: 1, uses_wms: true, aisles_count: 2, sections_count: 5, levels_count: 2, capacity_per_level: 100 });
        }
        setShowModal(true);
    };

    return (
        <div className="p-5 bg-slate-50 min-h-[calc(100vh-80px)] rounded-2xl">
            <div className="flex justify-between items-center mb-8">
                <div>
                    <h1 className="text-base font-bold text-slate-800 uppercase tracking-tighter">Depósitos y Ubicaciones</h1>
                    <p className="text-sm font-bold text-slate-500 uppercase tracking-widest mt-1">Gestión Estructural del Almacén</p>
                </div>
                <button 
                    onClick={() => openModal()}
                    className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl font-bold text-xs uppercase tracking-widest transition flex items-center gap-2"
                >
                    <Plus size={16} /> CREAR DEPÓSITO
                </button>
            </div>

            {loading ? (
                <div className="flex justify-center p-20"><CircularProgress /></div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
{warehouses.map(wh => (
                        <div key={wh.id} className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden group hover:border-blue-300 transition-all">
                            {wh.is_default && (
                                <div className="absolute top-0 right-0 bg-blue-600 text-white text-[9px] font-bold px-3 py-1 rounded-bl-xl tracking-widest">DEFAULT</div>
                            )}
                            {wh.uses_wms === false && (
                                <div className="absolute top-0 left-0 bg-amber-500 text-white text-[9px] font-bold px-3 py-1 rounded-br-xl tracking-widest">SIN WMS</div>
                            )}
                            <div className="flex items-center gap-4 mb-4">
                                <div className={`w-12 h-12 rounded-2xl flex justify-center items-center ${
                                    wh.uses_wms ? 'bg-blue-50 text-blue-600' : 'bg-amber-50 text-amber-600'
                                }`}>
                                    <BoxIcon size={16} />
                                </div>
                                <div>
                                    <h3 className="font-bold text-slate-800 uppercase text-lg leading-none">{wh.name}</h3>
                                    <span className="text-[9px] font-mono font-bold text-slate-400 tracking-widest uppercase">
                                        #{wh.id} · {wh.type === 'PT' ? 'Prod. Terminado / Reventa' : (wh.type === 'MP' ? 'Materia Prima' : 'Semielaborados')}
                                    </span>
                                </div>
                            </div>

                            <div className="flex items-center gap-2 mb-2">
                                {wh.uses_wms ? (
                                    <span className="text-[9px] font-bold bg-blue-100 text-blue-700 px-2 py-1 rounded uppercase tracking-widest">WMS: Ubicaciones Físicas</span>
                                ) : (
                                    <span className="text-[9px] font-bold bg-amber-100 text-amber-700 px-2 py-1 rounded uppercase tracking-widest">Capacidad Ilimitada</span>
                                )}
                            </div>
                            {wh.uses_wms && (
                                <div className="text-[9px] font-bold text-slate-400 flex gap-3 mb-4 flex-wrap">
                                    <span>{wh.aisles_count ?? 2} Pasillos</span>
                                    <span>·</span>
                                    <span>{wh.sections_count ?? 5} Columnas</span>
                                    <span>·</span>
                                    <span>{wh.levels_count ?? 2} Niveles</span>
                                    <span>·</span>
                                    <span className="text-blue-500">{(wh.aisles_count ?? 2) * (wh.sections_count ?? 5) * (wh.levels_count ?? 2)} Ubic.</span>
                                    <span>·</span>
                                    <span className="text-emerald-600">{wh.capacity_per_level ?? 100} u/Nivel</span>
                                </div>
                            )}

                            <div className="flex justify-end gap-2 mt-4 pt-4 border-t border-slate-100">
                                <button onClick={() => openModal(wh)} className="p-2 text-slate-400 hover:text-blue-600 transition bg-slate-50 rounded-xl"><Edit size={16}/></button>
                                <button onClick={() => handleDelete(wh.id)} className="p-2 text-slate-400 hover:text-red-500 transition bg-slate-50 rounded-xl"><Trash2 size={16}/></button>
                            </div>
                        </div>
                    ))}
                    {warehouses.length === 0 && (
                        <div className="col-span-full py-20 text-center opacity-30">
                            <Package size={64} strokeWidth={1} className="mx-auto mb-4" />
                            <p className="font-bold text-xl uppercase">Sin depósitos</p>
                        </div>
                    )}
                </div>
            )}

            <Modal open={showModal} onClose={() => setShowModal(false)}>
                <Box sx={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: 450, bgcolor: 'white', p: 4, borderRadius: '32px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
                    <div className="flex justify-between items-center mb-6">
                        <Typography variant="h6" sx={{ fontWeight: 900, color: '#1e293b' }}>
                            {formData.id ? 'EDITAR DEPÓSITO' : 'NUEVO DEPÓSITO'}
                        </Typography>
                        <IconButton onClick={() => setShowModal(false)}><X size={16}/></IconButton>
                    </div>

<div className="space-y-4">
                        <TextField 
                            label="Nombre del Depósito" 
                            fullWidth 
                            value={formData.name}
                            onChange={e => setFormData({...formData, name: e.target.value})}
                        />
                        <TextField 
                            select 
                            label="Tipo de Mercadería" 
                            fullWidth 
                            value={formData.type}
                            onChange={e => setFormData({...formData, type: e.target.value})}
                        >
                            <MenuItem value="PT">Prod. Terminado / Reventa (PT)</MenuItem>
                            <MenuItem value="MP">Materia Prima (MP)</MenuItem>
                            <MenuItem value="SE">Semielaborados (SE)</MenuItem>
                        </TextField> 

                        <div className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                            formData.is_default ? 'bg-blue-50 border-blue-200' : 'bg-slate-50 border-slate-200 hover:border-slate-300'
                        }`} onClick={() => setFormData({...formData, is_default: !formData.is_default})}>
                            <div className="flex items-center gap-3">
                                <input type="checkbox" checked={formData.is_default} readOnly className="w-5 h-5 text-blue-600 rounded" />
                                <div>
                                    <p className="text-sm font-bold text-slate-700">Depósito Por Defecto</p>
                                    <p className="text-[10px] font-bold text-slate-400">Se usará automáticamente para su tipo de mercadería</p>
                                </div>
                            </div>
                        </div>

                        <div className={`p-4 rounded-2xl border-2 cursor-pointer transition-all ${
                            formData.uses_wms ? 'bg-blue-50 border-blue-200' : 'bg-amber-50 border-amber-200'
                        }`} onClick={() => setFormData({...formData, uses_wms: !formData.uses_wms})}>
                            <div className="flex items-center gap-3">
                                <input type="checkbox" checked={formData.uses_wms} readOnly className="w-5 h-5 text-blue-600 rounded" />
                                <div>
                                    <p className="text-sm font-bold text-slate-700">Usa WMS (Sistema de Ubicaciones)</p>
                                    <p className="text-[10px] font-bold text-slate-400">
                                        {formData.uses_wms 
                                            ? '✅ Posee Pasillos, Columnas y Niveles organizados' 
                                            : '⚠️ Almacén Externo: Capacidad Ilimitada (Sin ordenamiento físico)'}
                                    </p>
                                </div>
                            </div>
                        </div>
                        
                        {!formData.uses_wms && (
                            <div className="p-4 bg-amber-50 border-2 border-amber-200 rounded-2xl">
                                <p className="text-[10px] font-bold text-amber-700 uppercase tracking-widest mb-2">⚠️ Configuración de Almacén Externo</p>
                                <p className="text-xs font-bold text-amber-600">
                                    Este depósito <strong>NO usa WMS</strong>. El stock se almacena sin ubicaciones físicas (Pasillos/Columnas). 
                                    Ideal para <strong>Locales de Venta</strong> o <strong>Almacenes Externos</strong> donde no se requiere ordenamiento estricto.
                                </p>
                            </div>
                        )}

                        {formData.uses_wms && (
                            <div className="p-4 bg-blue-50 border-2 border-blue-200 rounded-2xl">
                                <p className="text-[10px] font-bold text-blue-700 uppercase tracking-widest mb-3">📐 Configuración de Grilla WMS</p>
                                <div className="grid grid-cols-4 gap-3">
                                    <div>
                                        <p className="text-[9px] font-bold text-blue-600 uppercase tracking-wider mb-1">Pasillos</p>
                                        <input type="range" min={1} max={10} value={formData.aisles_count}
                                            onChange={e => setFormData({...formData, aisles_count: Number(e.target.value)})}
                                            className="w-full accent-blue-600" />
                                        <p className="text-center font-bold text-blue-700 text-sm">{formData.aisles_count}</p>
                                    </div>
                                    <div>
                                        <p className="text-[9px] font-bold text-blue-600 uppercase tracking-wider mb-1">Columnas</p>
                                        <input type="range" min={1} max={20} value={formData.sections_count}
                                            onChange={e => setFormData({...formData, sections_count: Number(e.target.value)})}
                                            className="w-full accent-blue-600" />
                                        <p className="text-center font-bold text-blue-700 text-sm">{formData.sections_count}</p>
                                    </div>
                                    <div>
                                        <p className="text-[9px] font-bold text-blue-600 uppercase tracking-wider mb-1">Niveles</p>
                                        <input type="range" min={1} max={10} value={formData.levels_count}
                                            onChange={e => setFormData({...formData, levels_count: Number(e.target.value)})}
                                            className="w-full accent-blue-600" />
                                        <p className="text-center font-bold text-blue-700 text-sm">{formData.levels_count}</p>
                                    </div>
                                    <div>
                                        <p className="text-[9px] font-bold text-blue-600 uppercase tracking-wider mb-1">Capacidad x Nivel</p>
                                        <input type="range" min={10} max={500} step={10} value={formData.capacity_per_level}
                                            onChange={e => setFormData({...formData, capacity_per_level: Number(e.target.value)})}
                                            className="w-full accent-blue-600" />
                                        <p className="text-center font-bold text-blue-700 text-sm">{formData.capacity_per_level} u</p>
                                    </div>
                                </div>
                                <p className="text-[9px] font-bold text-blue-500 text-center mt-2">
                                    {formData.aisles_count} Pasillos × {formData.sections_count} Columnas × {formData.levels_count} Niveles × {formData.capacity_per_level}u = <strong>{formData.aisles_count * formData.sections_count * formData.levels_count * formData.capacity_per_level} Capacidad Total</strong>
                                </p>
                            </div>
                        )}

                        <Button 
                            variant="contained" 
                            fullWidth 
                            onClick={handleSave}
                            disabled={!formData.name}
                            sx={{ mt: 2, py: 2, borderRadius: '16px', fontWeight: 900, bgcolor: '#2563eb' }}
                        >
                            GUARDAR DEPÓSITO
                        </Button>
                    </div>
                </Box>
            </Modal>
        </div>
    );
};

export default WarehouseABM;
