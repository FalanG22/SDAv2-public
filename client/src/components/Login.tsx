import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import fpPromise from '@fingerprintjs/fingerprintjs';

const Login = () => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [fingerprint, setFingerprint] = useState<string>('');

    useEffect(() => {
        const initFingerprint = async () => {
            const fp = await fpPromise.load();
            const result = await fp.get();
            setFingerprint(result.visitorId);
        };
        initFingerprint();
    }, []);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        try {
            const deviceInfo = navigator.userAgent;
            const response = await api.post('/auth/login', { 
                username, 
                password,
                fingerprint_hash: fingerprint,
                device_info: deviceInfo
            });
            localStorage.setItem('token', response.data.token);
            localStorage.setItem('user', JSON.stringify(response.data.user));
            window.location.href = '/';
        } catch (err: any) {
            setError(err.response?.data?.error || 'Error al iniciar sesión');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#090b0f] flex items-center justify-center p-6 font-sans relative overflow-hidden">
            {/* AMBIENT BACKGROUND */}
            <div className="absolute inset-0 z-0 text-white">
                <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-600/10 blur-[150px] rounded-full animate-pulse-slow"></div>
                <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-indigo-600/10 blur-[150px] rounded-full animate-pulse-slow delay-700"></div>
            </div>

            {/* LOGIN BOX */}
            <div className="relative z-10 w-full max-w-[900px] flex flex-col md:flex-row bg-[#12141a]/90 backdrop-blur-3xl rounded-[3rem] shadow-2xl border border-white/5 overflow-hidden animate-in fade-in zoom-in duration-700">

                {/* LEFT: BRANDING */}
                <div className="w-full md:w-5/12 p-12 bg-gradient-to-br from-blue-700 to-indigo-950 flex flex-col justify-between relative text-white">
                    <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1441986300917-64674bd600d8?q=80&w=1740&auto=format&fit=crop')] mix-blend-overlay opacity-30 grayscale transform scale-125"></div>
                    <div className="relative z-10">
                        <div className="bg-white/10 p-5 rounded-3xl w-fit border border-white/20 mb-10">
                            <img src="/logo-senda.png" alt="Senda" className="w-12 h-12 object-contain brightness-0 invert" />
                        </div>
                        <h1 className="text-5xl font-bold tracking-tighter italic leading-tight">SENDA <br /><span className="text-blue-400">SOFT.</span></h1>
                    </div>
                    <div className="relative z-10">
                        <p className="font-bold uppercase text-[9px] tracking-[0.5em] text-white/40">El camino simple</p>
                    </div>
                </div>

                {/* RIGHT: FORM */}
                <div className="w-full md:w-7/12 p-10 md:p-14 flex flex-col justify-center bg-[#12141a]">
                    <div className="mb-10 text-center md:text-left">
                        <h2 className="text-3xl font-bold text-white tracking-tight mb-2">Bienvenido</h2>
                        <p className="text-slate-500 text-sm italic">Autenticación de sistema requerida.</p>
                    </div>

                    <form onSubmit={handleLogin} className="space-y-6">
                        <div className="space-y-4">
                            <div className="relative group">
                                <label className="absolute left-5 -top-2.5 px-2 bg-[#12141a] text-blue-500 text-[10px] font-bold uppercase tracking-[0.3em] z-10">Usuario o Email</label>
                                <input
                                    type="text"
                                    required
                                    className="block w-full px-6 py-5 bg-white/5 border-2 border-white/5 rounded-2xl focus:ring-0 focus:border-blue-600 outline-none text-white font-semibold transition-all"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                    placeholder="Ingrese sus credenciales"
                                />
                            </div>
                            <div className="relative group">
                                <label className="absolute left-5 -top-2.5 px-2 bg-[#12141a] text-blue-500 text-[10px] font-bold uppercase tracking-[0.3em] z-10">Contraseña</label>
                                <input
                                    type="password"
                                    required
                                    className="block w-full px-6 py-5 bg-white/5 border-2 border-white/5 rounded-2xl focus:ring-0 focus:border-blue-600 outline-none text-white font-semibold transition-all"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="••••••••"
                                />
                            </div>
                        </div>

                        {error && (
                            <div className="bg-red-500/10 text-red-400 p-4 rounded-2xl text-[10px] font-bold uppercase tracking-widest border border-red-500/20">
                                {error}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs uppercase tracking-[0.3em] transition-all shadow-xl relative overflow-hidden group disabled:bg-slate-800"
                        >
                            <span className="relative z-10">{loading ? 'Procesando...' : 'Entrar al Ecosistema'}</span>
                            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-700"></div>
                        </button>
                    </form>

                    <div className="mt-12 flex items-center justify-between text-slate-700">
                        <div className="flex flex-col">
                            <span className="text-[9px] font-bold text-slate-700 uppercase tracking-widest leading-none">Status</span>
                            <div className="flex items-center gap-1.5 mt-1.5">
                                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)] animate-pulse"></div>
                                <span className="text-[9px] font-bold text-emerald-500 uppercase tracking-widest">Online</span>
                            </div>
                        </div>
                        <span className="text-[9px] font-bold uppercase tracking-tighter">v5.0.1 CORE-STABLE</span>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Login;

