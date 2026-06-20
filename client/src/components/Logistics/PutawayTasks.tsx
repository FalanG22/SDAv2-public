import { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { useToast } from '../Toast';
import { Search, CheckCircle2, Clock, MapPin, ArrowRight, Package, Layers, Warehouse } from 'lucide-react';

interface PutawayStep {
    id: number;
    task_id: number;
    step_order: number;
    variant_id: number | null;
    input_id: number | null;
    sku: string;
    description: string;
    quantity: number;
    location_id: number | null;
    location_code: string;
    action: string;
    status: string;
    completed_at: string | null;
    x_coord: number;
    y_coord: number;
    z_coord: number;
}

interface PutawayTask {
    id: number;
    empresa_id: number;
    warehouse_id: number;
    remito_id: number;
    reference: string;
    status: string;
    created_at: string;
    completed_at: string | null;
    assigned_to: number | null;
    warehouse_name: string;
    total_steps: number;
    completed_steps: number;
    steps?: PutawayStep[];
}

const fmtDate = (d: string) => d ? new Date(d).toLocaleString('es-AR') : '-';

export default function PutawayTasks() {
    const { showToast } = useToast();
    const [tasks, setTasks] = useState<PutawayTask[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedTask, setSelectedTask] = useState<PutawayTask | null>(null);
    const [filter, setFilter] = useState<'pending' | 'in_progress' | 'completed' | ''>('pending');
    const [search, setSearch] = useState('');
    const [confirming, setConfirming] = useState<number | null>(null);

    useEffect(() => {
        fetchTasks();
    }, [filter]);

    const fetchTasks = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (filter) params.set('status', filter);
            const res = await api.get(`/logistics/putaway-tasks?${params}`);
            setTasks(res.data || []);
        } catch (e: any) {
            showToast('Error al cargar tareas', 'error');
        } finally {
            setLoading(false);
        }
    };

    const selectTask = async (task: PutawayTask) => {
        try {
            const res = await api.get(`/logistics/putaway-tasks/${task.id}`);
            setSelectedTask(res.data);
        } catch (e: any) {
            showToast('Error al cargar detalle', 'error');
        }
    };

    const startTask = async () => {
        if (!selectedTask) return;
        try {
            await api.post(`/logistics/putaway-tasks/${selectedTask.id}/start`);
            showToast('Tarea iniciada', 'success');
            selectTask(selectedTask);
            fetchTasks();
        } catch (e: any) {
            showToast(e.response?.data?.error || 'Error al iniciar tarea', 'error');
        }
    };

    const confirmStep = async (stepId: number) => {
        if (!selectedTask) return;
        setConfirming(stepId);
        try {
            const res = await api.post(`/logistics/putaway-tasks/${selectedTask.id}/confirm-step/${stepId}`);
            setSelectedTask(res.data);
            fetchTasks();
            showToast('Paso confirmado', 'success');
        } catch (e: any) {
            showToast(e.response?.data?.error || 'Error al confirmar paso', 'error');
        } finally {
            setConfirming(null);
        }
    };

    const cancelTask = async () => {
        if (!selectedTask || !window.confirm('¿Cancelar esta tarea de ingreso?')) return;
        try {
            await api.post(`/logistics/putaway-tasks/${selectedTask.id}/cancel`);
            showToast('Tarea cancelada', 'success');
            setSelectedTask(null);
            fetchTasks();
        } catch (e: any) {
            showToast(e.response?.data?.error || 'Error al cancelar', 'error');
        }
    };

    const getStatusBadge = (status: string) => {
        if (status === 'pending') return <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 border border-amber-200">PENDIENTE</span>;
        if (status === 'in_progress') return <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 border border-blue-200">EN PROCESO</span>;
        if (status === 'completed') return <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 border border-emerald-200">COMPLETADA</span>;
        return <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 border border-slate-200">CANCELADA</span>;
    };

    const getCoordLabel = (step: PutawayStep) => {
        return step.location_code || `P${String.fromCharCode(65 + step.y_coord)}-C${step.x_coord + 1}-L${step.z_coord}`;
    };

    const filteredTasks = tasks.filter(t =>
        !search || t.reference?.toLowerCase().includes(search.toLowerCase()) ||
        t.warehouse_name?.toLowerCase().includes(search.toLowerCase()) ||
        String(t.id) === search
    );

    return (
        <div className="flex h-[calc(100vh-80px)] -m-4">
            <div className="w-1/3 min-w-[320px] bg-white border-r border-slate-100 flex flex-col z-10 shadow-xl shadow-slate-200/20">
                <div className="p-4 border-b border-slate-100 bg-slate-50/50">
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                            <Layers className="text-indigo-600" size={18} /> Tareas de Ingreso
                        </h2>
                        <span className="bg-indigo-100 text-indigo-700 text-[10px] font-bold px-2 py-0.5 rounded">{filteredTasks.length}</span>
                    </div>

                    <div className="flex gap-1.5 mb-3">
                        {(['', 'pending', 'in_progress', 'completed'] as const).map(f => (
                            <button key={f}
                                onClick={() => setFilter(f)}
                                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all ${filter === f ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}
                            >{f === '' ? 'TODAS' : f === 'pending' ? 'PENDIENTES' : f === 'in_progress' ? 'EN PROCESO' : 'COMPLETADAS'}</button>
                        ))}
                    </div>

                    <div className="relative">
                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            placeholder="Buscar tarea..."
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-100 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-300"
                        />
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-2">
                    {loading ? (
                        <div className="flex items-center justify-center h-32 text-slate-400 text-xs">Cargando...</div>
                    ) : filteredTasks.length === 0 ? (
                        <div className="flex items-center justify-center h-32 text-slate-400 text-xs">Sin tareas</div>
                    ) : filteredTasks.map(task => {
                        const progress = task.total_steps > 0 ? Math.round((task.completed_steps / task.total_steps) * 100) : 0;
                        return (
                            <div key={task.id}
                                onClick={() => selectTask(task)}
                                className={`p-3 rounded-xl border cursor-pointer transition-all ${selectedTask?.id === task.id ? 'border-indigo-300 bg-indigo-50 shadow-sm' : 'border-slate-100 bg-white hover:border-slate-200 hover:shadow-sm'}`}
                            >
                                <div className="flex items-center justify-between mb-1.5">
                                    <span className="font-bold text-xs text-slate-700">#{task.id}</span>
                                    {getStatusBadge(task.status)}
                                </div>
                                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mb-1">
                                    <Warehouse size={12} /> {task.warehouse_name}
                                </div>
                                <div className="text-[10px] text-slate-400 mb-2">{task.reference}</div>
                                {task.status !== 'completed' && task.status !== 'cancelled' && task.total_steps > 0 && (
                                    <div className="flex items-center gap-2">
                                        <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                            <div className="h-full bg-indigo-500 rounded-full transition-all" style={{ width: `${progress}%` }}></div>
                                        </div>
                                        <span className="text-[10px] text-slate-400 font-medium">{task.completed_steps}/{task.total_steps}</span>
                                    </div>
                                )}
                                {task.completed_at && (
                                    <div className="text-[10px] text-slate-400 mt-1 flex items-center gap-1">
                                        <Clock size={10} /> {fmtDate(task.completed_at)}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            <div className="flex-1 bg-slate-50/50 overflow-y-auto p-6">
                {!selectedTask ? (
                    <div className="flex flex-col items-center justify-center h-full text-slate-400">
                        <Package size={48} className="mb-3 text-slate-300" />
                        <p className="text-sm font-medium">Seleccioná una tarea de ingreso</p>
                        <p className="text-[11px]">Las tareas se crean automáticamente al recibir mercadería</p>
                    </div>
                ) : (
                    <div className="max-w-2xl mx-auto">
                        <div className="bg-white rounded-[2.5rem] shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_40px_80px_-12px_rgba(0,0,0,0.6)] overflow-hidden">
                            <div className="relative p-6">
                                <div className="pointer-events-none absolute -inset-[1px] rounded-[2.5rem] bg-gradient-to-b from-indigo-200/40 via-slate-100/10 to-indigo-200/40 z-0"></div>
                                <div className="relative z-10">
                                    <div className="flex items-center justify-between mb-4">
                                        <div>
                                            <h3 className="text-lg font-bold text-slate-800">Tarea de Ingreso #{selectedTask.id}</h3>
                                            <p className="text-xs text-slate-500 mt-0.5">{selectedTask.reference}</p>
                                        </div>
                                        {getStatusBadge(selectedTask.status)}
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 mb-4">
                                        <div className="bg-slate-50 rounded-xl p-3">
                                            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Depósito</p>
                                            <p className="text-sm font-semibold text-slate-700">{selectedTask.warehouse_name}</p>
                                        </div>
                                        <div className="bg-slate-50 rounded-xl p-3">
                                            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-0.5">Progreso</p>
                                            <p className="text-sm font-semibold text-slate-700">{selectedTask.completed_steps}/{selectedTask.total_steps} pasos</p>
                                        </div>
                                    </div>

                                    {selectedTask.status === 'pending' && (
                                        <button onClick={startTask}
                                            className="w-full py-2.5 bg-indigo-600 text-white text-xs font-bold rounded-xl hover:bg-indigo-700 transition-all mb-4"
                                        >INICIAR TAREA</button>
                                    )}

                                    {selectedTask.status === 'in_progress' && (
                                        <button onClick={cancelTask}
                                            className="w-full py-2 py-2.5 bg-red-50 text-red-600 text-xs font-bold rounded-xl hover:bg-red-100 transition-all mb-4 border border-red-200"
                                        >CANCELAR TAREA</button>
                                    )}

                                    <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                                        <MapPin size={14} className="text-indigo-500" /> Pasos de Ubicación
                                    </h4>

                                    <div className="space-y-2">
                                        {selectedTask.steps?.filter(s => s.action !== 'PENDING').map((step, idx) => (
                                            <div key={step.id}
                                                className={`p-3 rounded-xl border transition-all ${step.status === 'completed' ? 'bg-emerald-50 border-emerald-200' : 'bg-white border-slate-100'}`}
                                            >
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center gap-2">
                                                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold ${step.status === 'completed' ? 'bg-emerald-100 text-emerald-700' : 'bg-indigo-100 text-indigo-700'}`}>
                                                            {step.status === 'completed' ? <CheckCircle2 size={14} /> : idx + 1}
                                                        </div>
                                                        <div>
                                                            <p className="text-xs font-semibold text-slate-700">{step.sku}</p>
                                                            <p className="text-[10px] text-slate-400">{step.description}</p>
                                                        </div>
                                                    </div>
                                                    <div className="text-right">
                                                        <p className="text-xs font-bold text-slate-700">{Number(step.quantity).toFixed(0)} u</p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2 mt-2 ml-9">
                                                    <MapPin size={11} className="text-indigo-400" />
                                                    <span className="text-[11px] font-mono font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">
                                                        {step.location_code || getCoordLabel(step)}
                                                    </span>
                                                    {step.status === 'completed' ? (
                                                        <span className="text-[10px] text-emerald-600 flex items-center gap-0.5 ml-auto">
                                                            <CheckCircle2 size={10} /> Completado {step.completed_at ? fmtDate(step.completed_at) : ''}
                                                        </span>
                                                    ) : (
                                                        selectedTask.status === 'in_progress' && (
                                                            <button onClick={() => confirmStep(step.id)}
                                                                disabled={confirming === step.id}
                                                                className="ml-auto px-3 py-1 bg-indigo-600 text-white text-[10px] font-bold rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-all"
                                                            >{confirming === step.id ? '...' : 'CONFIRMAR'}</button>
                                                        )
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                        {selectedTask.steps?.filter(s => s.action === 'PENDING').map(step => (
                                            <div key={step.id} className="p-3 rounded-xl bg-red-50 border border-red-200">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-7 h-7 rounded-lg bg-red-100 text-red-600 flex items-center justify-center text-xs font-bold">!</div>
                                                    <div>
                                                        <p className="text-xs font-semibold text-red-700">{step.sku}</p>
                                                        <p className="text-[10px] text-red-500">{Number(step.quantity).toFixed(0)} unidades sin ubicación disponible</p>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    {selectedTask.status === 'completed' && (
                                        <div className="mt-4 p-3 bg-emerald-50 rounded-xl border border-emerald-200 flex items-center gap-2">
                                            <CheckCircle2 size={16} className="text-emerald-600" />
                                            <span className="text-xs font-semibold text-emerald-700">Ingreso completado el {fmtDate(selectedTask.completed_at || '')}</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
