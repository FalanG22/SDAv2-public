import { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { useToast } from '../Toast';
import { Search, CheckCircle2, Clock, ArrowRight, Package, MapPin, User as UserIcon, Calendar } from 'lucide-react';

interface PickingTask {
    id: number;
    empresa_id: number;
    user_id: number;
    type: string;
    status: string;
    item_type: string;
    item_id: number;
    quantity: number;
    source_warehouse_id: number;
    target_warehouse_id: number;
    source_location_id: number;
    target_location_id: number;
    suggested_location_id: number;
    ref_id: string;
    notes: string;
    assigned_to: number;
    completed_at: string;
    created_at: string;
    item_name: string;
    source_warehouse_name: string;
    target_warehouse_name: string;
    source_location_code: string;
    target_location_code: string;
    suggested_location_code: string;
    assigned_name: string;
}

const fmtDate = (d: string) => d ? new Date(d).toLocaleString() : '-';
const fmtMoney = (n: number) => '$' + Number(n).toLocaleString('es-AR', { minimumFractionDigits: 2 });

export default function PickingTaskModule() {
    const { showToast } = useToast();
    const [tasks, setTasks] = useState<PickingTask[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedTask, setSelectedTask] = useState<PickingTask | null>(null);
    const [filter, setFilter] = useState<'PENDIENTE' | 'COMPLETADA' | ''>('PENDIENTE');
    const [search, setSearch] = useState('');
    const [completing, setCompleting] = useState(false);

    useEffect(() => {
        fetchTasks();
    }, [filter]);

    const fetchTasks = async () => {
        setLoading(true);
        try {
            const url = filter ? `/inventory/picking-tasks?status=${filter}` : '/inventory/picking-tasks';
            const res = await api.get(url);
            setTasks(res.data || []);
        } catch (e: any) {
            showToast('Error cargando tareas de picking', 'error');
        } finally {
            setLoading(false);
        }
    };

    const completeTask = async (task: PickingTask) => {
        if (!window.confirm(`¿Confirmar finalización de tarea #${task.id}?\n${task.item_name} x${task.quantity}`)) return;
        setCompleting(true);
        try {
            await api.patch(`/inventory/picking-tasks/${task.id}/complete`);
            showToast(`Tarea #${task.id} completada exitosamente`, 'success');
            setSelectedTask(null);
            fetchTasks();
        } catch (e: any) {
            showToast(e.response?.data?.error || 'Error al completar tarea', 'error');
        } finally {
            setCompleting(false);
        }
    };

    const filteredTasks = tasks.filter(t =>
        !search || t.item_name?.toLowerCase().includes(search.toLowerCase()) ||
        t.ref_id?.toLowerCase().includes(search.toLowerCase()) ||
        String(t.id) === search
    );

    const getStatusBadge = (status: string) => {
        if (status === 'PENDIENTE') return <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 border border-amber-200">PENDIENTE</span>;
        return <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 border border-emerald-200">COMPLETADA</span>;
    };

    return (
        <div className="flex h-[calc(100vh-80px)] -m-4">
            <div className="w-1/3 min-w-[320px] bg-white border-r border-slate-100 flex flex-col z-10 shadow-xl shadow-slate-200/20">
                <div className="p-4 border-b border-slate-100 bg-slate-50/50">
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                            <Package className="text-indigo-600" size={18} /> Tareas de Picking
                        </h2>
                        <span className="bg-indigo-100 text-indigo-700 text-[10px] font-bold px-2 py-0.5 rounded">{filteredTasks.length}</span>
                    </div>

                    <div className="flex gap-1.5 mb-3">
                        <button onClick={() => setFilter('PENDIENTE')} className={`flex-1 py-1 px-2 text-[10px] font-bold uppercase rounded-md transition-all ${filter === 'PENDIENTE' ? 'bg-amber-500 text-white shadow-sm' : 'bg-slate-200 text-slate-500 hover:text-slate-700'}`}>
                            <Clock size={12} className="inline mr-1" /> Pendientes
                        </button>
                        <button onClick={() => setFilter('COMPLETADA')} className={`flex-1 py-1 px-2 text-[10px] font-bold uppercase rounded-md transition-all ${filter === 'COMPLETADA' ? 'bg-emerald-500 text-white shadow-sm' : 'bg-slate-200 text-slate-500 hover:text-slate-700'}`}>
                            <CheckCircle2 size={12} className="inline mr-1" /> Completadas
                        </button>
                        <button onClick={() => setFilter('')} className={`flex-1 py-1 px-2 text-[10px] font-bold uppercase rounded-md transition-all ${filter === '' ? 'bg-indigo-500 text-white shadow-sm' : 'bg-slate-200 text-slate-500 hover:text-slate-700'}`}>
                            Todas
                        </button>
                    </div>

                    <div className="relative">
                        <Search className="absolute left-2.5 top-2.5 text-slate-400" size={14} />
                        <input
                            type="text"
                            placeholder="Buscar por N°, ref, item..."
                            className="w-full pl-8 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold focus:border-indigo-400 focus:ring-4 focus:ring-indigo-100 outline-none transition-all"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                        />
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-1.5 custom-scrollbar">
                    {loading ? (
                        <div className="p-8 text-center animate-pulse text-slate-400 font-bold text-xs">Cargando tareas...</div>
                    ) : filteredTasks.length === 0 ? (
                        <div className="text-center p-8">
                            <CheckCircle2 className="mx-auto text-slate-300 mb-2" size={30} />
                            <p className="text-xs font-bold text-slate-500">No hay tareas {filter ? `en estado "${filter.toLowerCase()}"` : ''}</p>
                        </div>
                    ) : filteredTasks.map(t => (
                        <div
                            key={t.id}
                            onClick={() => setSelectedTask(t)}
                            className={`p-3 rounded-lg cursor-pointer border transition-all duration-200 ${selectedTask?.id === t.id ? 'bg-indigo-600 text-white border-indigo-700 shadow-md scale-[1.01]' : 'bg-white border-slate-200 hover:border-indigo-300 hover:shadow-sm text-slate-700'}`}
                        >
                            <div className="flex justify-between items-start mb-1">
                                <div className="flex items-center gap-1.5">
                                    <span className={`font-bold text-xs ${selectedTask?.id === t.id ? 'text-white' : 'text-slate-800'}`}>#{t.id}</span>
                                    {getStatusBadge(t.status)}
                                </div>
                                <span className={`text-[10px] font-bold ${selectedTask?.id === t.id ? 'text-indigo-200' : 'text-slate-400'}`}>{fmtDate(t.created_at)}</span>
                            </div>
                            <p className={`font-bold text-sm truncate ${selectedTask?.id === t.id ? 'text-white' : 'text-slate-800'}`}>{t.item_name || 'Item #' + t.item_id}</p>
                            <div className="flex justify-between items-center mt-1">
                                <span className={`text-[10px] font-bold ${selectedTask?.id === t.id ? 'text-indigo-200' : 'text-slate-400'}`}>
                                    x{t.quantity} {t.source_warehouse_name} <ArrowRight size={10} className="inline" /> {t.target_warehouse_name}
                                </span>
                                {t.ref_id && <span className="text-[9px] font-mono font-bold text-indigo-400">{t.ref_id}</span>}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            <div className="flex-1 bg-slate-50 flex flex-col h-full overflow-hidden">
                {!selectedTask ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-slate-400">
                        <Package size={30} className="text-slate-300 mb-4" />
                        <h2 className="text-base font-bold text-slate-700 mb-1">Tareas de Picking</h2>
                        <p className="text-xs font-medium">Seleccione una tarea para ver detalle y completarla</p>
                    </div>
                ) : (
                    <>
                        <div className="bg-white px-5 py-4 border-b border-slate-200 shadow-sm z-10 shrink-0">
                            <div className="flex justify-between items-start">
                                <div>
                                    <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                                        Tarea #{selectedTask.id} {getStatusBadge(selectedTask.status)}
                                    </h2>
                                </div>
                                {selectedTask.status === 'PENDIENTE' && (
                                    <button
                                        onClick={() => completeTask(selectedTask)}
                                        disabled={completing}
                                        className="bg-emerald-500 hover:bg-emerald-600 text-white px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-widest flex items-center gap-1.5 shadow-sm disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-all"
                                    >
                                        {completing ? (
                                            <><div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Completando...</>
                                        ) : (
                                            <><CheckCircle2 size={14} /> Completar Tarea</>
                                        )}
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
                            <div className="max-w-2xl space-y-4">
                                <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
                                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">Información General</h3>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <p className="text-[9px] font-bold text-slate-400 uppercase">Referencia</p>
                                            <p className="text-sm font-bold text-slate-800">{selectedTask.ref_id || '-'}</p>
                                        </div>
                                        <div>
                                            <p className="text-[9px] font-bold text-slate-400 uppercase">Tipo</p>
                                            <p className="text-sm font-bold text-slate-800">{selectedTask.type}</p>
                                        </div>
                                        <div>
                                            <p className="text-[9px] font-bold text-slate-400 uppercase">Creado</p>
                                            <p className="text-sm font-bold text-slate-800 flex items-center gap-1"><Calendar size={12} /> {fmtDate(selectedTask.created_at)}</p>
                                        </div>
                                        {selectedTask.completed_at && (
                                            <div>
                                                <p className="text-[9px] font-bold text-slate-400 uppercase">Completado</p>
                                                <p className="text-sm font-bold text-slate-800 flex items-center gap-1"><Calendar size={12} /> {fmtDate(selectedTask.completed_at)}</p>
                                            </div>
                                        )}
                                        {selectedTask.assigned_name && (
                                            <div>
                                                <p className="text-[9px] font-bold text-slate-400 uppercase">Operador</p>
                                                <p className="text-sm font-bold text-slate-800 flex items-center gap-1"><UserIcon size={12} /> {selectedTask.assigned_name}</p>
                                            </div>
                                        )}
                                    </div>
                                    {selectedTask.notes && (
                                        <div className="mt-3 pt-3 border-t border-slate-100">
                                            <p className="text-[9px] font-bold text-slate-400 uppercase mb-1">Notas</p>
                                            <p className="text-xs font-bold text-slate-600">{selectedTask.notes}</p>
                                        </div>
                                    )}
                                </div>

                                <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
                                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">Item</h3>
                                    <div className="flex items-center gap-3">
                                        <div className="w-10 h-10 bg-indigo-100 rounded-lg flex items-center justify-center text-indigo-600">
                                            <Package size={20} />
                                        </div>
                                        <div>
                                            <p className="text-base font-bold text-slate-800">{selectedTask.item_name}</p>
                                            <p className="text-[10px] font-bold text-slate-400">Cantidad: x{selectedTask.quantity}</p>
                                        </div>
                                    </div>
                                </div>

                                <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
                                    <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">Ubicaciones</h3>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="p-3 bg-rose-50 rounded-lg border border-rose-100">
                                            <p className="text-[9px] font-bold text-rose-500 uppercase flex items-center gap-1"><MapPin size={10} /> Origen</p>
                                            <p className="text-sm font-bold text-slate-800">{selectedTask.source_warehouse_name || '-'}</p>
                                            {selectedTask.source_location_code && (
                                                <p className="text-[10px] font-bold text-rose-600 font-mono mt-0.5">Ubic: {selectedTask.source_location_code}</p>
                                            )}
                                        </div>
                                        <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-100">
                                            <p className="text-[9px] font-bold text-emerald-500 uppercase flex items-center gap-1"><MapPin size={10} /> Destino</p>
                                            <p className="text-sm font-bold text-slate-800">{selectedTask.target_warehouse_name || '-'}</p>
                                            {selectedTask.target_location_code && (
                                                <p className="text-[10px] font-bold text-emerald-600 font-mono mt-0.5">Ubic: {selectedTask.target_location_code}</p>
                                            )}
                                        </div>
                                    </div>
                                    {selectedTask.suggested_location_code && (
                                        <div className="mt-3 p-2 bg-amber-50 rounded-lg border border-amber-100">
                                            <p className="text-[9px] font-bold text-amber-600 uppercase">Ubicación sugerida</p>
                                            <p className="text-xs font-bold text-amber-800 font-mono">{selectedTask.suggested_location_code}</p>
                                        </div>
                                    )}
                                </div>

                                {selectedTask.status === 'PENDIENTE' && (
                                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3">
                                        <p className="text-[10px] font-bold text-amber-800">
                                            Al completar esta tarea se ejecutará la transferencia de stock: se descontará del depósito origen y se acreditará en el destino, registrando los movimientos correspondientes.
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
