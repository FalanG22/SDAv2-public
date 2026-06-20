import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Save, Send, Database, Server, Power, AlertTriangle, PlayCircle } from 'lucide-react';

const SaaSSettings = () => {
    const [settings, setSettings] = useState({
        saas_mp_access_token: '',
        saas_smtp_host: '',
        saas_smtp_port: '587',
        saas_smtp_user: '',
        saas_smtp_pass: '',
        saas_smtp_from: '',
        saas_billing_robot_enabled: 'false'
    });
    
    const [loading, setLoading] = useState(true);
    const [testingEmail, setTestingEmail] = useState(false);
    const [testingCron, setTestingCron] = useState(false);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        fetchSettings();
    }, []);

    const fetchSettings = async () => {
        setLoading(true);
        try {
            const res = await api.get('/saas/settings');
            if (res.data) {
                setSettings(prev => ({ ...prev, ...res.data }));
            }
        } catch (e: any) {
            alert('Error cargando configuración SaaS: ' + (e.response?.data?.error || e.message));
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await api.post('/saas/settings', settings);
            alert('Configuración maestra guardada exitosamente.');
        } catch (e: any) {
            alert('Error guardando configuración: ' + (e.response?.data?.error || e.message));
        } finally {
            setSaving(false);
        }
    };

    const handleTestEmail = async () => {
        setTestingEmail(true);
        try {
            const res = await api.post('/saas/test-email', {
                host: settings.saas_smtp_host,
                port: settings.saas_smtp_port,
                user: settings.saas_smtp_user,
                pass: settings.saas_smtp_pass,
                from: settings.saas_smtp_from
            });
            alert('✓ ' + res.data.message);
        } catch (e: any) {
            alert('✗ Error al probar SMTP: ' + (e.response?.data?.message || e.message));
        } finally {
            setTestingEmail(false);
        }
    };

    const handleRunBillingRobot = async () => {
        if (!confirm('¿Estás seguro de que querés ejecutar el robot de facturación manualmente ahora? Esto podría generar cupones y bloquear empresas si corresponde.')) return;
        setTestingCron(true);
        try {
            const res = await api.post('/billing/run-daily');
            alert('✓ Proceso finalizado. Se han enviado las notificaciones de cobro y bloqueado los accesos que correspondían.');
        } catch (e: any) {
            alert('✗ Error al ejecutar el robot: ' + (e.response?.data?.error || e.message));
        } finally {
            setTestingCron(false);
        }
    };

    if (loading) return <div className="p-8 text-center text-slate-500 animate-pulse">Cargando plataforma SaaS...</div>;

    return (
        <div className="p-6 max-w-5xl mx-auto space-y-6">
            <div className="flex items-center gap-3 border-b pb-4">
                <div className="p-3 bg-slate-900 text-white rounded-xl">
                    <Server size={24} />
                </div>
                <div>
                    <h1 className="text-2xl font-bold text-slate-800">Plataforma SaaS (SuperAdmin)</h1>
                    <p className="text-sm text-slate-500 font-medium">Configuración del motor de cobros y correos maestros del sistema.</p>
                </div>
            </div>

            <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-r-lg flex gap-3 text-amber-800 text-sm mb-6">
                <AlertTriangle size={20} className="shrink-0" />
                <p><strong>ZONA DE PELIGRO:</strong> Estos parámetros afectan a todo el software. Las credenciales ingresadas aquí se utilizarán para cobrarle a las empresas clientes la mensualidad del ERP.</p>
            </div>

            <form onSubmit={handleSave} className="space-y-6">
                {/* Motor de Cobros (Billing Robot) */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                            <Power size={18} className={settings.saas_billing_robot_enabled === 'true' ? 'text-emerald-500' : 'text-slate-400'} /> 
                            Robot de Facturación
                        </h2>
                        
                        <label className="flex items-center cursor-pointer">
                            <span className="mr-3 text-sm font-bold text-slate-600">
                                {settings.saas_billing_robot_enabled === 'true' ? 'Robot Encendido' : 'Robot Apagado'}
                            </span>
                            <input 
                                type="checkbox" 
                                className="sr-only peer"
                                checked={settings.saas_billing_robot_enabled === 'true'}
                                onChange={e => setSettings({...settings, saas_billing_robot_enabled: e.target.checked ? 'true' : 'false'})}
                            />
                            <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                        </label>
                    </div>
                    
                    <p className="text-sm text-slate-500 mb-6">El robot se ejecutará todos los días a las 00:00 para revisar qué empresas deben pagar su cuota, enviándoles el link de pago y bloqueando a los morosos.</p>
                    
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 mb-6">
                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-2">
                            Access Token Mercado Pago (Tu cuenta para cobrar el ERP)
                        </label>
                        <input 
                            type="password"
                            required={settings.saas_billing_robot_enabled === 'true'}
                            className="w-full p-3 bg-white border-2 border-slate-200 rounded-xl font-mono text-sm outline-none focus:border-indigo-500 transition-colors"
                            placeholder="APP_USR-..."
                            value={settings.saas_mp_access_token}
                            onChange={e => setSettings({...settings, saas_mp_access_token: e.target.value})}
                        />
                    </div>

                    <button 
                        type="button" 
                        onClick={handleRunBillingRobot}
                        disabled={testingCron || settings.saas_billing_robot_enabled !== 'true'}
                        className="w-full flex items-center justify-center gap-2 bg-slate-800 text-white px-4 py-3 rounded-xl font-bold hover:bg-slate-900 transition-colors disabled:opacity-50"
                    >
                        <PlayCircle size={18} /> {testingCron ? 'Ejecutando proceso maestro...' : 'Forzar Ejecución del Robot Ahora'}
                    </button>
                </div>

                {/* SMTP Maestro */}
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                    <div className="flex justify-between items-center mb-4">
                        <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                            <Send size={18} className="text-indigo-500" />
                            Envío de Correos Automáticos (SaaS)
                        </h2>
                        <button 
                            type="button"
                            onClick={handleTestEmail} 
                            disabled={testingEmail}
                            className="bg-indigo-50 text-indigo-700 px-4 py-2 rounded-lg font-bold text-xs flex items-center gap-2 hover:bg-indigo-100 transition-colors"
                        >
                            <Send size={14} />
                            {testingEmail ? 'Comprobando...' : 'Probar Conexión'}
                        </button>
                    </div>
                    <p className="text-sm text-slate-500 mb-6">Desde esta cuenta se enviarán los cupones de pago de la licencia a tus clientes.</p>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-500">Servidor SMTP</label>
                            <input className="w-full p-3 bg-slate-50 border-2 border-slate-100 rounded-xl text-sm font-bold focus:border-indigo-500 outline-none" placeholder="smtp.ejemplo.com" required value={settings.saas_smtp_host} onChange={e => setSettings({...settings, saas_smtp_host: e.target.value})} />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-500">Puerto</label>
                            <input type="number" className="w-full p-3 bg-slate-50 border-2 border-slate-100 rounded-xl text-sm font-bold focus:border-indigo-500 outline-none" placeholder="587" required value={settings.saas_smtp_port} onChange={e => setSettings({...settings, saas_smtp_port: e.target.value})} />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-500">Usuario (Correo)</label>
                            <input className="w-full p-3 bg-slate-50 border-2 border-slate-100 rounded-xl text-sm font-bold focus:border-indigo-500 outline-none" placeholder="pagos@misaas.com" required value={settings.saas_smtp_user} onChange={e => setSettings({...settings, saas_smtp_user: e.target.value})} />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-slate-500">Contraseña de Aplicación</label>
                            <input type="password" className="w-full p-3 bg-slate-50 border-2 border-slate-100 rounded-xl text-sm font-bold focus:border-indigo-500 outline-none" required value={settings.saas_smtp_pass} onChange={e => setSettings({...settings, saas_smtp_pass: e.target.value})} />
                        </div>
                        <div className="col-span-2 space-y-1">
                            <label className="text-xs font-bold text-slate-500">Alias de Envío (De)</label>
                            <input className="w-full p-3 bg-slate-50 border-2 border-slate-100 rounded-xl text-sm font-bold focus:border-indigo-500 outline-none" placeholder="SendaSoft Facturación <pagos@misaas.com>" required value={settings.saas_smtp_from} onChange={e => setSettings({...settings, saas_smtp_from: e.target.value})} />
                        </div>
                    </div>
                </div>

                <div className="flex justify-end">
                    <button 
                        type="submit"
                        disabled={saving}
                        className="bg-indigo-600 text-white px-8 py-3 rounded-xl font-bold text-lg flex items-center gap-2 hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-200 disabled:opacity-50"
                    >
                        <Save size={20} />
                        {saving ? 'Guardando...' : 'Guardar Configuración SaaS'}
                    </button>
                </div>
            </form>
        </div>
    );
};

export default SaaSSettings;
