import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Settings, Save, Send, QrCode, CheckCircle, AlertCircle, Link as LinkIcon, Unlink, Lock } from 'lucide-react';

const SettingsABM = () => {
    const [settings, setSettings] = useState({ 
        payment_mode: 'FIFO',
        smtp_host: '',
        smtp_port: '587',
        smtp_user: '',
        smtp_pass: '',
        smtp_from: '',
        mp_mode: 'TEST',
        mp_access_token_test: '',
        mp_access_token_prod: '',
        mp_user_id: '',
        strict_cash_flow: 'false',
        audit_digital_cash: 'false',
        supervisor_emails: ''
    });
    
    const [cajas, setCajas] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [testingEmail, setTestingEmail] = useState(false);
    const [linkingMp, setLinkingMp] = useState(false);

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        setLoading(true);
        try {
            const settingsRes = await api.get('/settings');
            const mpRes = await api.get('/mp/config');
            
            setSettings(prev => ({ 
                ...prev, 
                ...settingsRes.data,
                ...mpRes.data.settings
            }));
            
            setCajas(mpRes.data.cajas || []);
        } catch (e) { 
            console.error(e); 
        } finally { 
            setLoading(false); 
        }
    };

    const saveGeneralSettings = async () => {
        try {
            const keysToSave = ['payment_mode', 'smtp_host', 'smtp_port', 'smtp_user', 'smtp_pass', 'smtp_from', 'strict_cash_flow', 'audit_digital_cash', 'supervisor_emails'];
            const promises = keysToSave.map(clave => 
                api.post('/settings', { clave, valor: (settings as any)[clave] })
            );
            await Promise.all(promises);
            alert('Configuración General y SMTP guardada');
        } catch (e) { alert('Error al guardar configuración general'); }
    };

    const saveAndValidateMp = async () => {
        setLinkingMp(true);
        try {
            const res = await api.post('/mp/config', {
                mp_mode: settings.mp_mode,
                mp_access_token_test: settings.mp_access_token_test,
                mp_access_token_prod: settings.mp_access_token_prod
            });
            
            alert(res.data.message);
            fetchData(); // Refresh the list
        } catch (e: any) {
            alert('✗ Error al guardar/validar: ' + (e.response?.data?.message || e.message));
        } finally {
            setLinkingMp(false);
        }
    };

    const linkCajaToMp = async (cajaId: number, nombreCaja: string) => {
        if (!confirm(`¿Está seguro que desea crear una Sucursal y Caja en Mercado Pago para vincular a "${nombreCaja}"?`)) return;
        
        try {
            const res = await api.post('/mp/link-caja', { cajaId });
            alert(res.data.message);
            fetchData();
        } catch (e: any) {
            alert('Error al vincular caja: ' + (e.response?.data?.error || e.message));
        }
    };

    const unlinkCajaFromMp = async (cajaId: number) => {
        if (!confirm('¿Desea desvincular esta caja? (El POS en MP seguirá existiendo pero no se usará en el sistema)')) return;
        
        try {
            const res = await api.post('/mp/unlink-caja', { cajaId });
            alert(res.data.message);
            fetchData();
        } catch (e: any) {
            alert('Error al desvincular caja: ' + (e.response?.data?.error || e.message));
        }
    };

    const testEmail = async () => {
        if (!settings.smtp_host || !settings.smtp_user || !settings.smtp_pass || !settings.smtp_from) {
            alert('Complete todos los campos SMTP primero');
            return;
        }
        setTestingEmail(true);
        try {
            const res = await api.post('/settings/test-email', {
                smtp_host: settings.smtp_host,
                smtp_port: settings.smtp_port,
                smtp_user: settings.smtp_user,
                smtp_pass: settings.smtp_pass,
                smtp_from: settings.smtp_from
            });
            if (res.data.success) {
                alert('✓ ' + res.data.message);
            } else {
                alert('✗ ' + res.data.message);
            }
        } catch (e: any) {
            alert('✗ Error: ' + (e.response?.data?.message || e.message));
        } finally {
            setTestingEmail(false);
        }
    };

    if (loading) return <div className="p-10 text-center animate-pulse text-slate-500 font-bold">Cargando configuración...</div>;

    return (
        <div className="p-6 space-y-6 max-w-6xl mx-auto">
            <h1 className="text-2xl font-bold flex items-center gap-2 text-slate-800"><Settings /> Configuración del Sistema</h1>
            
            {/* SMTP & GENERAL */}
            <div className="grid md:grid-cols-2 gap-6">
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                    <h2 className="text-lg font-bold mb-4 text-slate-700">Modo de Pago a Proveedores</h2>
                    <select 
                        className="p-3 bg-slate-50 border-2 border-slate-100 rounded-xl w-full font-bold text-slate-600 outline-none focus:border-blue-500"
                        value={settings.payment_mode}
                        onChange={e => setSettings({...settings, payment_mode: e.target.value})}
                    >
                        <option value="FIFO">FIFO (Facturas más viejas primero)</option>
                        <option value="Manual">Manual (Selección específica)</option>
                    </select>
                </div>

                <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                    <div className="flex justify-between items-center mb-4">
                        <h2 className="text-lg font-bold text-slate-700">Configuración SMTP</h2>
                        <button 
                            onClick={testEmail} 
                            disabled={testingEmail}
                            className="bg-emerald-100 text-emerald-700 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 hover:bg-emerald-200 transition-colors"
                        >
                            <Send size={14} />
                            {testingEmail ? 'Enviando...' : 'Probar'}
                        </button>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <input className="p-2.5 bg-slate-50 border-2 border-slate-100 rounded-xl text-sm font-bold" placeholder="Host SMTP" value={settings.smtp_host} onChange={e => setSettings({...settings, smtp_host: e.target.value})} />
                        <input className="p-2.5 bg-slate-50 border-2 border-slate-100 rounded-xl text-sm font-bold" placeholder="Puerto" value={settings.smtp_port} onChange={e => setSettings({...settings, smtp_port: e.target.value})} />
                        <input className="p-2.5 bg-slate-50 border-2 border-slate-100 rounded-xl text-sm font-bold" placeholder="Usuario SMTP" value={settings.smtp_user} onChange={e => setSettings({...settings, smtp_user: e.target.value})} />
                        <input type="password" className="p-2.5 bg-slate-50 border-2 border-slate-100 rounded-xl text-sm font-bold" placeholder="Contraseña SMTP" value={settings.smtp_pass} onChange={e => setSettings({...settings, smtp_pass: e.target.value})} />
                        <input className="p-2.5 bg-slate-50 border-2 border-slate-100 rounded-xl text-sm font-bold col-span-2" placeholder="Email de origen (From)" value={settings.smtp_from} onChange={e => setSettings({...settings, smtp_from: e.target.value})} />
                    </div>
                </div>
            </div>
            
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                <div className="flex items-center gap-3 mb-6">
                    <div className="p-3 bg-slate-100 text-slate-600 rounded-xl">
                        <Lock size={28} />
                    </div>
                    <div>
                        <h2 className="text-xl font-bold text-slate-800">Protocolo de Caja y Arqueo</h2>
                        <p className="text-sm text-slate-500 font-medium">Configuración estricta de apertura, ciego parcial y cierre de caja.</p>
                    </div>
                </div>
                
                <div className="grid md:grid-cols-2 gap-6">
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                        <label className="flex items-center justify-between cursor-pointer">
                            <span className="text-sm font-bold text-slate-700">Activar Arqueo Estricto</span>
                            <input 
                                type="checkbox" 
                                className="w-5 h-5 cursor-pointer accent-blue-600"
                                checked={settings.strict_cash_flow === 'true'}
                                onChange={e => setSettings({...settings, strict_cash_flow: e.target.checked ? 'true' : 'false'})}
                            />
                        </label>
                        <p className="text-xs text-slate-500 mt-2 font-medium">Bloquea ventas sin apertura y exige conteo ciego con justificación al cerrar turno.</p>
                    </div>

                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                        <label className="flex items-center justify-between cursor-pointer">
                            <span className="text-sm font-bold text-slate-700">Auditar Medios Digitales</span>
                            <input 
                                type="checkbox" 
                                className="w-5 h-5 cursor-pointer accent-blue-600"
                                checked={settings.audit_digital_cash === 'true'}
                                onChange={e => setSettings({...settings, audit_digital_cash: e.target.checked ? 'true' : 'false'})}
                            />
                        </label>
                        <p className="text-xs text-slate-500 mt-2 font-medium">Si está activo, el cajero deberá contar y declarar tarjetas y transferencias en el cierre.</p>
                    </div>

                    <div className="md:col-span-2 bg-slate-50 p-4 rounded-xl border border-slate-100">
                        <label className="block text-sm font-bold text-slate-700 mb-2">Correos de Supervisores para Reportes (separados por coma)</label>
                        <input 
                            className="w-full p-2.5 bg-white border-2 border-slate-200 rounded-xl text-sm font-bold outline-none focus:border-blue-500 transition-colors" 
                            placeholder="ej: supervisor1@empresa.com, supervisor2@empresa.com" 
                            value={settings.supervisor_emails} 
                            onChange={e => setSettings({...settings, supervisor_emails: e.target.value})} 
                        />
                    </div>
                </div>
            </div>

            <div className="flex justify-end">
                <button onClick={saveGeneralSettings} className="bg-slate-800 text-white px-6 py-3 rounded-xl flex items-center gap-2 font-bold hover:bg-slate-900 transition-colors shadow-lg">
                    <Save size={18} /> Guardar Config. General
                </button>
            </div>

            <hr className="border-slate-200" />

            {/* MERCADO PAGO INTEGRATION */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-blue-100">
                <div className="flex items-center gap-3 mb-6">
                    <div className="p-3 bg-blue-100 text-blue-600 rounded-xl">
                        <QrCode size={28} />
                    </div>
                    <div>
                        <h2 className="text-xl font-bold text-slate-800">Integración Mercado Pago (QR Dinámico)</h2>
                        <p className="text-sm text-slate-500 font-medium">Configuración y vinculación de Cajas Locales con Cajas de MP.</p>
                    </div>
                </div>

                <div className="grid md:grid-cols-3 gap-6 mb-6">
                    <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-2">Entorno</label>
                        <select 
                            className="w-full p-3 bg-white border-2 border-slate-200 rounded-xl font-bold text-slate-700 outline-none focus:border-blue-500 transition-colors"
                            value={settings.mp_mode}
                            onChange={e => setSettings({...settings, mp_mode: e.target.value})}
                        >
                            <option value="TEST">Modo Prueba (Sandbox)</option>
                            <option value="PROD">Modo Producción</option>
                        </select>
                    </div>
                    <div className="md:col-span-2 bg-slate-50 p-4 rounded-xl border border-slate-100">
                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-2">
                            Access Token ({settings.mp_mode === 'PROD' ? 'Producción' : 'Prueba'})
                        </label>
                        <div className="flex gap-2">
                            <input 
                                type="password"
                                className="w-full p-3 bg-white border-2 border-slate-200 rounded-xl font-mono text-sm outline-none focus:border-blue-500 transition-colors" 
                                placeholder={settings.mp_mode === 'PROD' ? 'APP_USR-...' : 'TEST-...'} 
                                value={settings.mp_mode === 'PROD' ? settings.mp_access_token_prod : settings.mp_access_token_test} 
                                onChange={e => {
                                    if (settings.mp_mode === 'PROD') {
                                        setSettings({...settings, mp_access_token_prod: e.target.value});
                                    } else {
                                        setSettings({...settings, mp_access_token_test: e.target.value});
                                    }
                                }} 
                            />
                            <button 
                                onClick={saveAndValidateMp} 
                                disabled={linkingMp}
                                className="bg-blue-600 text-white px-6 py-3 rounded-xl font-bold whitespace-nowrap hover:bg-blue-700 transition-colors shadow-lg shadow-blue-200 disabled:opacity-50"
                            >
                                {linkingMp ? 'Validando...' : 'Guardar y Validar'}
                            </button>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2 mb-8 bg-slate-50 p-4 rounded-xl border border-slate-100">
                    {settings.mp_user_id ? (
                        <>
                            <CheckCircle size={20} className="text-emerald-500" />
                            <span className="text-sm font-bold text-emerald-700">Token Válido. Cuenta de MP ID: {settings.mp_user_id}</span>
                        </>
                    ) : (
                        <>
                            <AlertCircle size={20} className="text-amber-500" />
                            <span className="text-sm font-bold text-amber-700">Ingrese un Token válido para gestionar sus Cajas.</span>
                        </>
                    )}
                </div>

                {settings.mp_user_id && (
                    <div className="border-t border-slate-100 pt-6">
                        <h3 className="text-lg font-bold text-slate-800 mb-4">Gestión de Cajas / Sucursales</h3>
                        <p className="text-sm text-slate-500 font-medium mb-6">
                            Para poder cobrar con QR en el Punto de Venta, debe vincular la Caja de su Sistema con una Caja de Mercado Pago. Si no existe, el sistema la creará automáticamente.
                        </p>

                        <div className="bg-slate-50 rounded-2xl border border-slate-200 overflow-hidden">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-slate-200 bg-slate-100 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                                        <th className="p-4">Caja (Sistema)</th>
                                        <th className="p-4">Tipo</th>
                                        <th className="p-4">Sucursal Vinculada MP</th>
                                        <th className="p-4">Caja Vinculada MP</th>
                                        <th className="p-4 text-right">Acción</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200 bg-white">
                                    {cajas.map(caja => (
                                        <tr key={caja.id} className="hover:bg-slate-50 transition-colors">
                                            <td className="p-4 text-sm font-bold text-slate-800 flex items-center gap-2">
                                                <div className={`w-2 h-2 rounded-full ${caja.is_active ? 'bg-emerald-500' : 'bg-red-500'}`}></div>
                                                {caja.nombre}
                                            </td>
                                            <td className="p-4 text-[10px] font-bold text-slate-500 uppercase">{caja.tipo}</td>
                                            <td className="p-4 text-sm font-mono text-slate-600">
                                                {caja.mp_store_id ? (
                                                    <span className="bg-emerald-50 text-emerald-700 px-2 py-1 rounded-md border border-emerald-200">{caja.mp_store_id}</span>
                                                ) : <span className="text-slate-400 italic">No vinculada</span>}
                                            </td>
                                            <td className="p-4 text-sm font-mono text-slate-600">
                                                {caja.mp_pos_id ? (
                                                    <span className="bg-emerald-50 text-emerald-700 px-2 py-1 rounded-md border border-emerald-200">{caja.mp_pos_id}</span>
                                                ) : <span className="text-slate-400 italic">No vinculada</span>}
                                            </td>
                                            <td className="p-4 text-right">
                                                {!caja.mp_pos_id ? (
                                                    <button 
                                                        onClick={() => linkCajaToMp(caja.id, caja.nombre)}
                                                        className="text-xs bg-blue-50 text-blue-600 hover:bg-blue-100 hover:text-blue-800 px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 ml-auto transition-colors"
                                                    >
                                                        <LinkIcon size={14} /> Vincular a MP
                                                    </button>
                                                ) : (
                                                    <button 
                                                        onClick={() => unlinkCajaFromMp(caja.id)}
                                                        className="text-xs bg-rose-50 text-rose-600 hover:bg-rose-100 hover:text-rose-800 px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 ml-auto transition-colors"
                                                    >
                                                        <Unlink size={14} /> Desvincular
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                    {cajas.length === 0 && (
                                        <tr><td colSpan={5} className="p-8 text-center text-slate-400 font-bold italic">No hay cajas creadas en el sistema.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
export default SettingsABM;

