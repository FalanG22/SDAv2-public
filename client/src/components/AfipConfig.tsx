import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { ShieldCheck, Server, AlertCircle, Save, Zap, Building2, Terminal, Plus, Trash2 } from 'lucide-react';

const AfipConfig = () => {
    const [activeTab, setActiveTab] = useState<'afip' | 'arba' | 'certs' | 'generate'>('afip');
    const [genData, setGenData] = useState({ cn: '', o: '', cuit: '' });
    const [genResult, setGenResult] = useState<{ privateKey: string, csr: string } | null>(null);
    const [formData, setFormData] = useState({
        id: null as number | null,
        certificate_name: 'principal',
        CUIT: '',
        cert: '',
        key: '',
        environment: 'development',
        pto_vta: 1,
        is_active: true
    });
    const [loading, setLoading] = useState(false);
    const [testResult, setTestResult] = useState<any>(null);
    const [error, setError] = useState('');
    const [arbaData, setArbaData] = useState({ cuit: '', cit_password: '', environment: 'development', is_active: true });
    const [success, setSuccess] = useState('');
    const [allConfigs, setAllConfigs] = useState<any[]>([]);
    const [technicalLogs, setTechnicalLogs] = useState<string[]>([]);
    
    useEffect(() => {
        fetchConfig();
    }, []);

    const addLog = (msg: string) => {
        const time = new Date().toLocaleTimeString();
        setTechnicalLogs(prev => [`[${time}] ${msg}`, ...prev]);
    };

    const fetchConfig = async () => {
        addLog('Iniciando carga de configuración...');
        try {
            const res = await api.get('/afip/config');
            const configs = res.data || [];
            setAllConfigs(configs);
            
            // Find the active certificate or first one
            const activeCert = configs.find((c: any) => c.is_active) || configs[0];
            
            if (activeCert) {
                addLog(`Configuración activa encontrada: ${activeCert.certificate_name} (${activeCert.environment})`);
                setFormData({
                    id: activeCert.id,
                    certificate_name: activeCert.certificate_name || 'principal',
                    CUIT: activeCert.cuit || '',
                    cert: activeCert.cert ? '*** CERTIFICADO CARGADO ***' : '',
                    key: activeCert.key ? '*** LLAVE CARGADA ***' : '',
                    environment: activeCert.environment,
                    pto_vta: activeCert.pto_vta || 1,
                    is_active: activeCert.is_active
                });
            }

            const arbaRes = await api.get('/afip/arba/config');
            if (arbaRes.data && arbaRes.data.cuit) {
                setArbaData({
                    cuit: arbaRes.data.cuit,
                    cit_password: arbaRes.data.cit_password || '',
                    environment: arbaRes.data.environment || 'development',
                    is_active: arbaRes.data.is_active !== false
                });
            }
        } catch (err: any) {
            addLog(`Error al cargar configuración: ${err.message}`);
            console.error('Error fetching AFIP config:', err);
        }
    };

    const handleEnvChange = (env: string) => {
        addLog(`Cambiando al entorno: ${env}`);
        const certsForEnv = allConfigs.filter((c: any) => c.environment === env);
        if (certsForEnv.length > 0) {
            const cert = certsForEnv[0];
            setFormData({
                id: cert.id,
                certificate_name: cert.certificate_name || 'principal',
                CUIT: cert.cuit || '',
                cert: cert.cert ? '*** CERTIFICADO CARGADO ***' : '',
                key: cert.key ? '*** LLAVE CARGADA ***' : '',
                environment: env,
                pto_vta: cert.pto_vta || 1,
                is_active: cert.is_active
            });
        } else {
            setFormData({
                id: null,
                certificate_name: 'principal',
                CUIT: '',
                cert: '',
                key: '',
                environment: env,
                pto_vta: 1,
                is_active: false
            });
        }
    };

    const handleCertChange = (certName: string) => {
        addLog(`Seleccionando certificado: ${certName}`);
        const cert = allConfigs.find((c: any) => c.certificate_name === certName && c.environment === formData.environment);
        if (cert) {
            setFormData({
                ...formData,
                id: cert.id,
                certificate_name: certName,
                CUIT: cert.cuit || '',
                cert: cert.cert ? '*** CERTIFICADO CARGADO ***' : '',
                key: cert.key ? '*** LLAVE CARGADA ***' : '',
                pto_vta: cert.pto_vta || 1,
                is_active: cert.is_active
            });
        }
    };

    const handleSave = async () => {
        setLoading(true);
        setError('');
        setSuccess('');
        addLog('Intentando guardar certificado...');
        
        // Don't send the placeholder text back to the server
        const payload = {
            id: formData.id,
            certificate_name: formData.certificate_name,
            CUIT: formData.CUIT,
            environment: formData.environment,
            pto_vta: formData.pto_vta,
            is_active: formData.is_active
        };
        
        // Only include cert/key if user entered new values (not placeholders)
        if (formData.cert && !formData.cert.includes('*** CERTIFICADO CARGADO ***') && formData.cert.length > 50) {
            (payload as any).cert = formData.cert;
        }
        if (formData.key && !formData.key.includes('*** LLAVE CARGADA ***') && formData.key.length > 50) {
            (payload as any).key = formData.key;
        }

        try {
            addLog(`Enviando payload: ${formData.id ? 'UPDATE' : 'CREATE'} - ${formData.environment}/${formData.certificate_name}`);
            await api.post('/afip/config', payload);
            setSuccess('Certificado guardado correctamente.');
            addLog('Certificado guardado exitosamente.');
            fetchConfig();
        } catch (err: any) {
            const errorMsg = err.response?.data?.error || err.response?.data?.details || err.message;
            setError(errorMsg);
            addLog(`ERROR AL GUARDAR: ${errorMsg}`);
            console.error('AFIP Save Error:', err.response?.data);
        } finally {
            setLoading(false);
        }
    };

    const handleSaveArba = async () => {
        setLoading(true);
        setError('');
        setSuccess('');
        addLog('Intentando guardar configuración de ARBA...');
        try {
            await api.post('/afip/arba/config', arbaData);
            setSuccess('Configuración de ARBA guardada correctamente.');
            addLog('Configuración de ARBA guardada exitosamente.');
        } catch (err: any) {
            const errorMsg = err.response?.data?.error || err.message;
            setError(errorMsg);
            addLog(`ERROR AL GUARDAR ARBA: ${errorMsg}`);
        } finally {
            setLoading(false);
        }
    };

    const handleTest = async () => {
        setLoading(true);
        setTestResult(null);
        setError('');
        addLog('Iniciando TEST de conexión con AFIP...');
        try {
            const res = await api.get('/afip/test');
            setTestResult(res.data);
            addLog('CONEXIÓN EXITOSA: AFIP ha respondido correctamente.');
        } catch (err: any) {
            const technicalInfo = err.response?.data;
            const msg = technicalInfo?.error || 'Error en la prueba de conexión.';
            setError(msg);
            addLog(`ERROR TÉCNICO: ${msg}`);
            if (technicalInfo?.details) addLog(`DETALLE: ${technicalInfo.details}`);
            if (technicalInfo?.code) addLog(`CÓDIGO: ${technicalInfo.code}`);

            // If it's a very technical error, show the whole object in logs
            setTestResult(technicalInfo);
        } finally {
            setLoading(false);
        }
    };
    const handleGenerate = async () => {
        setLoading(true);
        setError('');
        setSuccess('');
        setGenResult(null);
        addLog('Generando clave privada y CSR...');
        try {
            const res = await api.post('/afip/generate-csr', genData);
            setGenResult(res.data);
            setSuccess('Clave y CSR generados con éxito.');
            addLog('Generación completada. Puede descargar los archivos ahora.');
        } catch (err: any) {
            const msg = err.response?.data?.error || 'Error al generar los certificados.';
            setError(msg);
            addLog(`ERROR: ${msg}`);
        } finally {
            setLoading(false);
        }
    };

    const downloadFile = (content: string, filename: string) => {
        const element = document.createElement("a");
        const file = new Blob([content], {type: 'text/plain'});
        element.href = URL.createObjectURL(file);
        element.download = filename;
        document.body.appendChild(element);
        element.click();
    };

    return (
        <div className="space-y-6 max-w-5xl mx-auto pb-20">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-slate-900 tracking-tight flex items-center gap-3">
                        <Building2 className="text-blue-600" size={32} />
                        Configuración Fiscal y Legal
                    </h1>
                    <p className="text-slate-500 font-medium">Gestione credenciales para factura y remito electrónico.</p>
                </div>
                <div className="flex gap-2">
                    <button
                        onClick={handleTest}
                        disabled={loading}
                        className="flex items-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-bold text-xs uppercase tracking-widest transition-all shadow-lg disabled:opacity-50"
                    >
                        <Zap size={18} />
                        Probar Conexión AFIP
                    </button>
                </div>
            </div>

            {/* Custom Tabs */}
            <div className="flex gap-2 p-1 bg-white rounded-2xl shadow-sm border border-slate-100 w-fit">
                <button 
                    onClick={() => setActiveTab('afip')}
                    className={`px-6 py-2.5 rounded-xl font-bold text-xs uppercase tracking-widest transition-all ${activeTab === 'afip' ? 'bg-slate-900 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}
                >
                    General (AFIP)
                </button>
                <button 
                    onClick={() => setActiveTab('arba')}
                    className={`px-6 py-2.5 rounded-xl font-bold text-xs uppercase tracking-widest transition-all ${activeTab === 'arba' ? 'bg-emerald-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}
                >
                    Logística (ARBA)
                </button>
                <button 
                    onClick={() => setActiveTab('certs')}
                    className={`px-6 py-2.5 rounded-xl font-bold text-xs uppercase tracking-widest transition-all ${activeTab === 'certs' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}
                >
                    Certificados de Seguridad
                </button>
                <button 
                    onClick={() => setActiveTab('generate')}
                    className={`px-6 py-2.5 rounded-xl font-bold text-xs uppercase tracking-widest transition-all ${activeTab === 'generate' ? 'bg-amber-500 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}
                >
                    Generador de CSR
                </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Left Column: Form Panels depending on Tab */}
                <div className="lg:col-span-12 space-y-6">
                    
                    {/* Tabla de Certificados Guardados */}
                    {allConfigs.length > 0 && (
                        <div className="bg-white rounded-[1.5rem] shadow-lg border border-slate-100 overflow-hidden">
                            <div className="px-6 py-4 bg-gradient-to-r from-slate-50 to-slate-100 border-b border-slate-100 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <ShieldCheck className="text-blue-500" size={20} />
                                    <h3 className="text-sm font-bold text-slate-700 uppercase tracking-tight">Certificados Configurados</h3>
                                </div>
                                <span className="text-[10px] font-bold text-slate-400 uppercase">{allConfigs.length} certificado(s)</span>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full">
                                    <thead>
                                        <tr className="bg-slate-50 border-b border-slate-100">
                                            <th className="px-6 py-3 text-left text-[9px] font-bold text-slate-500 uppercase tracking-widest">Estado</th>
                                            <th className="px-6 py-3 text-left text-[9px] font-bold text-slate-500 uppercase tracking-widest">Entorno</th>
                                            <th className="px-6 py-3 text-left text-[9px] font-bold text-slate-500 uppercase tracking-widest">Certificado</th>
                                            <th className="px-6 py-3 text-left text-[9px] font-bold text-slate-500 uppercase tracking-widest">CUIT</th>
                                            <th className="px-6 py-3 text-left text-[9px] font-bold text-slate-500 uppercase tracking-widest">Pto. Venta</th>
                                            <th className="px-6 py-3 text-left text-[9px] font-bold text-slate-500 uppercase tracking-widest">Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-50">
                                        {allConfigs.map((cert: any) => (
                                            <tr 
                                                key={cert.id} 
                                                className={`hover:bg-slate-50 cursor-pointer transition-colors ${formData.id === cert.id ? 'bg-blue-50' : ''}`}
                                                onClick={() => {
                                                    setFormData({
                                                        id: cert.id,
                                                        certificate_name: cert.certificate_name || 'principal',
                                                        CUIT: cert.cuit || '',
                                                        cert: cert.cert ? '*** CERTIFICADO CARGADO ***' : '',
                                                        key: cert.key ? '*** LLAVE CARGADA ***' : '',
                                                        environment: cert.environment,
                                                        pto_vta: cert.pto_vta || 1,
                                                        is_active: cert.is_active
                                                    });
                                                    setActiveTab('afip');
                                                }}
                                            >
                                                <td className="px-6 py-4">
                                                    {cert.is_active ? (
                                                        <span className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-100 text-emerald-700 text-[9px] font-bold rounded-full uppercase">
                                                            ● ACTIVO
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 text-slate-500 text-[9px] font-bold rounded-full uppercase">
                                                            ○ Inactivo
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4">
                                                    <span className={`text-[10px] font-bold px-2 py-1 rounded-full ${cert.environment === 'production' ? 'bg-purple-100 text-purple-700' : 'bg-amber-100 text-amber-700'}`}>
                                                        {cert.environment === 'production' ? 'PRODUCCIÓN' : 'HOMOLOGACIÓN'}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-xs font-bold text-slate-700">
                                                            {cert.certificate_name || 'principal'}
                                                        </span>
                                                        {cert.cert && (
                                                            <span className="text-[8px] font-mono bg-green-100 text-green-700 px-1.5 py-0.5 rounded">
                                                                CRT
                                                            </span>
                                                        )}
                                                        {cert.key && (
                                                            <span className="text-[8px] font-mono bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded">
                                                                KEY
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <span className="text-xs font-mono text-slate-600">{cert.CUIT || '—'}</span>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <span className="text-xs font-bold text-slate-700">{cert.pto_vta || 1}</span>
                                                </td>
                                                <td className="px-6 py-4">
                                                    <div className="flex items-center gap-2">
                                                        <button
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                if (confirm('¿Eliminar este certificado?')) {
                                                                    api.delete(`/afip/config/${cert.id}`)
                                                                        .then(() => fetchConfig())
                                                                        .catch((err) => alert(err.response?.data?.error || 'Error al eliminar'));
                                                                }
                                                            }}
                                                            className="p-1.5 bg-red-50 hover:bg-red-100 text-red-500 rounded-lg transition-colors"
                                                            title="Eliminar certificado"
                                                        >
                                                            <Trash2 size={14} />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {activeTab === 'afip' && (
                        <div className="bg-white p-8 rounded-[2.5rem] shadow-xl border border-slate-100 flex flex-col gap-6 animate-in fade-in zoom-in duration-200">
                            <div className="flex items-center justify-between border-b border-slate-50 pb-4">
                                <div className="flex items-center gap-3">
                                    <Server className="text-blue-500" size={24} />
                                    <h2 className="text-lg font-bold text-slate-800 uppercase tracking-tighter">Parámetros AFIP</h2>
                                </div>
                                <button onClick={handleSave} disabled={loading} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-[10px] uppercase tracking-widest transition-all disabled:opacity-50">
                                    Guardar AFIP
                                </button>
                            </div>

                            <div className="space-y-4">
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1 mb-2 block">CUIT de la Empresa</label>
                                    <input
                                        type="text"
                                        className="w-full px-5 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:border-blue-600 focus:ring-2 focus:ring-blue-500 outline-none font-bold text-slate-800 transition-all shadow-sm"
                                        placeholder="20-30405060-7"
                                        value={formData.CUIT}
                                        onChange={e => setFormData({ ...formData, CUIT: e.target.value })}
                                    />
                                </div>

                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1 mb-2 block">Punto de Venta Predeterminado</label>
                                    <input
                                        type="number"
                                        className="w-full px-5 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:border-blue-600 focus:ring-2 focus:ring-blue-500 outline-none font-bold text-slate-800 transition-all shadow-sm"
                                        value={formData.pto_vta}
                                        onChange={e => setFormData({ ...formData, pto_vta: parseInt(e.target.value) })}
                                    />
                                </div>

                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1 mb-2 block flex items-center justify-between">
                                        Entorno
                                        {formData.is_active && <span className="bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded text-[8px] font-bold">ACTUALMENTE ACTIVO</span>}
                                    </label>
                                    <select
                                        className="w-full px-5 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:border-blue-600 focus:ring-2 focus:ring-blue-500 outline-none font-bold text-slate-800 transition-all appearance-none shadow-sm cursor-pointer"
                                        value={formData.environment}
                                        onChange={e => handleEnvChange(e.target.value)}
                                    >
                                        <option value="development">Homologación (Pruebas)</option>
                                        <option value="production">Producción</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1 mb-2 block">
                                        Certificado ({formData.environment})
                                    </label>
                                    <div className="flex gap-2">
                                        <select
                                            className="flex-1 px-5 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:border-blue-600 focus:ring-2 focus:ring-blue-500 outline-none font-bold text-slate-800 transition-all appearance-none shadow-sm cursor-pointer"
                                            value={formData.certificate_name}
                                            onChange={e => handleCertChange(e.target.value)}
                                        >
                                            <option value="principal">Principal</option>
                                            <option value="backup">Respaldo</option>
                                            <option value="nuevo">Nuevo Certificado</option>
                                        </select>
                                        {formData.certificate_name === 'nuevo' && (
                                            <input
                                                type="text"
                                                className="flex-1 px-5 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:border-blue-600 focus:ring-2 focus:ring-blue-500 outline-none font-bold text-slate-800 transition-all shadow-sm"
                                                placeholder="Nombre del certificado"
                                                onChange={e => setFormData({ ...formData, certificate_name: e.target.value })}
                                            />
                                        )}
                                    </div>
                                    {formData.id && (
                                        <span className="text-[9px] text-blue-500 font-bold mt-1 block">
                                            ID: {formData.id}
                                        </span>
                                    )}
                                </div>

                                <div className="flex items-center justify-between p-4 bg-slate-50 border border-slate-100 rounded-2xl">
                                    <div>
                                        <span className="text-xs font-bold text-slate-600 uppercase block">Facturación Activa</span>
                                        <span className="text-[9px] text-slate-400 font-bold uppercase">USAR ESTE ENTORNO PARA EMITIR FACTURAS</span>
                                    </div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            className="sr-only peer"
                                            checked={formData.is_active}
                                            onChange={e => setFormData({ ...formData, is_active: e.target.checked })}
                                        />
                                        <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                                    </label>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'arba' && (
                        <div className="bg-white p-8 rounded-[2.5rem] shadow-xl border border-slate-100 flex flex-col gap-6 animate-in fade-in zoom-in duration-200">
                            <div className="flex items-center justify-between border-b border-slate-50 pb-4">
                                <div className="flex items-center gap-3">
                                    <ShieldCheck className="text-emerald-500" size={24} />
                                    <h2 className="text-lg font-bold text-slate-800 uppercase tracking-tighter">Logística ARBA (COT)</h2>
                                </div>
                                <button onClick={handleSaveArba} disabled={loading} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-[10px] uppercase tracking-widest transition-all disabled:opacity-50 shadow-md">
                                    Guardar ARBA
                                </button>
                            </div>

                            <div className="space-y-4">
                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1 mb-2 block">CUIT Empresa (ARBA)</label>
                                    <input
                                        type="text"
                                        className="w-full px-5 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500 outline-none font-bold text-slate-800 transition-all shadow-sm"
                                        placeholder="20-30405060-7"
                                        value={arbaData.cuit}
                                        onChange={e => setArbaData({ ...arbaData, cuit: e.target.value })}
                                    />
                                </div>

                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1 mb-2 block">Clave CIT</label>
                                    <input
                                        type="password"
                                        className="w-full px-5 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500 outline-none font-bold text-slate-800 transition-all shadow-sm"
                                        placeholder="**********"
                                        value={arbaData.cit_password}
                                        onChange={e => setArbaData({ ...arbaData, cit_password: e.target.value })}
                                    />
                                </div>

                                <div>
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1 mb-2 block">Entorno ARBA</label>
                                    <select
                                        className="w-full px-5 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500 outline-none font-bold text-slate-800 transition-all appearance-none shadow-sm cursor-pointer"
                                        value={arbaData.environment}
                                        onChange={e => setArbaData({ ...arbaData, environment: e.target.value })}
                                    >
                                        <option value="development">Homologación (Pruebas)</option>
                                        <option value="production">Producción</option>
                                    </select>
                                </div>

                                <div className="flex items-center justify-between p-4 bg-slate-50 border border-slate-100 rounded-2xl">
                                    <span className="text-xs font-bold text-slate-600 uppercase">Integración COT Activada</span>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            className="sr-only peer"
                                            checked={arbaData.is_active}
                                            onChange={e => setArbaData({ ...arbaData, is_active: e.target.checked })}
                                        />
                                        <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
                                    </label>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'certs' && (
                        <div className="bg-slate-900 p-8 rounded-[2.5rem] shadow-2xl border border-slate-800 flex flex-col gap-6 text-white animate-in fade-in zoom-in duration-200">
                            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                                <div className="flex items-center gap-3">
                                    <ShieldCheck className="text-blue-400" size={24} />
                                    <h2 className="text-lg font-bold uppercase tracking-tighter">Credenciales de Seguridad (AFIP)</h2>
                                </div>
                                <button onClick={handleSave} disabled={loading} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-[10px] uppercase tracking-widest transition-all disabled:opacity-50 shadow-md">
                                    Guardar Certificados
                                </button>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div>
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-2 block">Certificado (CERT / .CRT)</label>
                                    <textarea
                                        className="w-full px-6 py-5 bg-slate-800 border-2 border-slate-700 rounded-[2rem] focus:border-blue-500 focus:bg-slate-900 outline-none font-mono text-[10px] text-blue-300 transition-all h-64 resize-none shadow-inner"
                                        placeholder="-----BEGIN CERTIFICATE----- ... -----END CERTIFICATE-----"
                                        value={formData.cert}
                                        onChange={e => setFormData({ ...formData, cert: e.target.value })}
                                        onFocus={e => {
                                            if (e.target.value.includes('*** CERTIFICADO CARGADO')) {
                                                setFormData({ ...formData, cert: '' });
                                            }
                                        }}
                                    ></textarea>
                                    <p className="mt-2 text-[9px] text-slate-500 font-bold uppercase tracking-wider ml-2">Pegue el contenido completo de su archivo .crt</p>
                                </div>

                                <div>
                                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest ml-1 mb-2 block">Llave Privada (KEY / .KEY)</label>
                                    <textarea
                                        className="w-full px-6 py-5 bg-slate-800 border-2 border-slate-700 rounded-[2rem] focus:border-emerald-500 focus:bg-slate-900 outline-none font-mono text-[10px] text-emerald-300 transition-all h-64 resize-none shadow-inner"
                                        placeholder="-----BEGIN PRIVATE KEY----- ... -----END PRIVATE KEY-----"
                                        value={formData.key}
                                        onChange={e => setFormData({ ...formData, key: e.target.value })}
                                        onFocus={e => {
                                            if (e.target.value.includes('*** LLAVE PRIVADA CARGADA')) {
                                                setFormData({ ...formData, key: '' });
                                            }
                                        }}
                                    ></textarea>
                                    <p className="mt-2 text-[9px] text-slate-500 font-bold uppercase tracking-wider ml-2">Pegue el contenido completo de su archivo .key</p>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'generate' && (
                        <div className="bg-white p-8 rounded-[2.5rem] shadow-xl border border-slate-100 flex flex-col gap-6 animate-in fade-in zoom-in duration-200">
                            <div className="flex items-center justify-between border-b border-slate-50 pb-4">
                                <div className="flex items-center gap-3">
                                    <Terminal className="text-amber-500" size={24} />
                                    <h2 className="text-lg font-bold text-slate-800 uppercase tracking-tighter">Generador de Clave y CSR (AFIP)</h2>
                                </div>
                            </div>

                            {!genResult ? (
                                <div className="space-y-6">
                                    <div className="p-4 bg-amber-50 border border-amber-100 rounded-2xl text-amber-800 text-xs font-medium">
                                        <p>Utilice esta herramienta para generar los archivos necesarios para solicitar un certificado en la web de AFIP.</p>
                                        <p className="mt-2"><strong>La clave privada (.key) es secreta y nunca debe compartirla.</strong></p>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1 mb-2 block">Nombre / Alias (CN)</label>
                                            <input
                                                type="text"
                                                className="w-full px-5 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:border-amber-500 focus:ring-2 focus:ring-amber-200 outline-none font-bold text-slate-800 transition-all shadow-sm"
                                                placeholder="Ej: MiEmpresa_Factura"
                                                value={genData.cn}
                                                onChange={e => setGenData({ ...genData, cn: e.target.value })}
                                            />
                                        </div>
                                        <div>
                                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1 mb-2 block">CUIT (Sin guiones)</label>
                                            <input
                                                type="text"
                                                className="w-full px-5 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:border-amber-500 focus:ring-2 focus:ring-amber-200 outline-none font-bold text-slate-800 transition-all shadow-sm"
                                                placeholder="20304050607"
                                                value={genData.cuit}
                                                onChange={e => setGenData({ ...genData, cuit: e.target.value })}
                                            />
                                        </div>
                                        <div className="md:col-span-2">
                                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1 mb-2 block">Organización (Nombre Legal)</label>
                                            <input
                                                type="text"
                                                className="w-full px-5 py-4 bg-slate-50 border border-slate-200 rounded-2xl focus:border-amber-500 focus:ring-2 focus:ring-amber-200 outline-none font-bold text-slate-800 transition-all shadow-sm"
                                                placeholder="Ej: Empresa S.A."
                                                value={genData.o}
                                                onChange={e => setGenData({ ...genData, o: e.target.value })}
                                            />
                                        </div>
                                    </div>

                                    <button 
                                        onClick={handleGenerate}
                                        disabled={loading || !genData.cn || !genData.o || !genData.cuit}
                                        className="w-full py-5 bg-slate-900 hover:bg-black text-white rounded-2xl font-bold text-sm uppercase tracking-widest transition-all shadow-xl disabled:opacity-50"
                                    >
                                        {loading ? 'Generando...' : 'Generar Archivos'}
                                    </button>
                                </div>
                            ) : (
                                <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-500">
                                    <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-2xl text-emerald-800 text-xs font-medium flex items-center gap-3">
                                        <ShieldCheck className="text-emerald-500" />
                                        <p>¡Archivos generados con éxito! Descárguelos y úselos en la web de AFIP.</p>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="p-6 bg-slate-50 rounded-3xl border border-slate-100 flex flex-col items-center gap-4">
                                            <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center">
                                                <Save size={24} />
                                            </div>
                                            <div className="text-center">
                                                <p className="text-xs font-bold text-slate-800 uppercase">Clave Privada</p>
                                                <p className="text-[10px] text-slate-500 font-bold uppercase mt-1">Archivo .key</p>
                                            </div>
                                            <button 
                                                onClick={() => downloadFile(genResult.privateKey, `${genData.cn}.key`)}
                                                className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-[10px] uppercase tracking-widest transition-all shadow-md"
                                            >
                                                Descargar .key
                                            </button>
                                        </div>

                                        <div className="p-6 bg-slate-50 rounded-3xl border border-slate-100 flex flex-col items-center gap-4">
                                            <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-xl flex items-center justify-center">
                                                <Terminal size={24} />
                                            </div>
                                            <div className="text-center">
                                                <p className="text-xs font-bold text-slate-800 uppercase">Pedido de Certificado</p>
                                                <p className="text-[10px] text-slate-500 font-bold uppercase mt-1">Archivo .csr</p>
                                            </div>
                                            <button 
                                                onClick={() => downloadFile(genResult.csr, `${genData.cn}.csr`)}
                                                className="w-full py-3 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold text-[10px] uppercase tracking-widest transition-all shadow-md"
                                            >
                                                Descargar .csr
                                            </button>
                                        </div>
                                    </div>

                                    <button 
                                        onClick={() => setGenResult(null)}
                                        className="w-full py-4 text-slate-400 font-bold text-[10px] uppercase tracking-widest hover:text-slate-600 transition-all"
                                    >
                                        Generar otra clave
                                    </button>
                                </div>
                            )}
                        </div>
                    )}

                    {(testResult || error) && (
                        <div className={`p-8 rounded-[2.5rem] shadow-xl border animate-in zoom-in duration-500 ${error ? 'bg-red-50 border-red-200 text-red-900' : 'bg-white border-blue-100 text-slate-800'}`}>
                            <div className="flex items-center gap-3 mb-6">
                                {error ? <AlertCircle className="text-red-600" size={24} /> : <Zap className="text-blue-600" size={24} />}
                                <h3 className="text-lg font-bold uppercase tracking-tighter">{error ? 'Detalle del Error' : 'Resultado de Conexión'}</h3>
                            </div>
                            <pre className="bg-slate-900 p-6 rounded-2xl text-[10px] font-mono leading-relaxed overflow-x-auto text-blue-300 border border-slate-800 max-h-96 shadow-inner">
                                {JSON.stringify(testResult || { error, technical: 'Revisa la consola técnica a la derecha' }, null, 2)}
                            </pre>
                        </div>
                    )}

                    {success && !error && (
                        <div className="bg-emerald-500 p-6 rounded-3xl text-white font-bold uppercase tracking-widest text-center shadow-lg animate-in slide-in-from-bottom-2">
                            {success}
                        </div>
                    )}
                </div>

                {/* Right Column: Console Log */}
                <div className="lg:col-span-4">
                    <div className="bg-slate-900 p-6 rounded-[2.5rem] shadow-2xl border border-slate-800 flex flex-col gap-4 h-full min-h-[400px]">
                        <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
                            <Terminal className="text-blue-400" size={18} />
                            <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Consola Técnica</h3>
                        </div>
                        <div className="flex-1 overflow-y-auto space-y-2 font-mono text-[9px] custom-scrollbar pr-2">
                            {technicalLogs.length === 0 && <p className="text-slate-600 italic">Esperando acciones...</p>}
                            {technicalLogs.map((log, i) => (
                                <p key={i} className={`${log.includes('ERROR') ? 'text-red-400' : log.includes('EXITOSA') ? 'text-emerald-400' : 'text-blue-300'}`}>
                                    {log}
                                </p>
                            ))}
                        </div>
                    </div>
                </div>

            </div>
        </div>
    );
};

export default AfipConfig;

