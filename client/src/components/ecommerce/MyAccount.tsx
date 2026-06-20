import React, { useContext, useEffect, useState } from 'react';
import { EcommerceContext } from './EcommerceApp';
import { Package, User, LogOut, FileText, CheckCircle, Clock, Edit2, Save, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const MyAccount = () => {
    const navigate = useNavigate();
    const { config, store_slug, user, setUser } = useContext(EcommerceContext);
    
    const [profile, setProfile] = useState<any>(null);
    const [orders, setOrders] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    const [authEmail, setAuthEmail] = useState('');
    const [authPassword, setAuthPassword] = useState('');
    const [authName, setAuthName] = useState('');
    const [isRegistering, setIsRegistering] = useState(false);
    const [authError, setAuthError] = useState('');
    const [authLoading, setAuthLoading] = useState(false);

    const [isEditing, setIsEditing] = useState(false);
    const [editForm, setEditForm] = useState({ name: '', phone: '', address: '', taxid: '' });
    const [savingProfile, setSavingProfile] = useState(false);

    const loadProfile = (token: string) => {
        setLoading(true);
        fetch(`${import.meta.env.VITE_API_URL || '/api'}/public/ecommerce/${store_slug}/auth/me`, {
            headers: { 'Authorization': `Bearer ${token}` }
        })
        .then(res => res.json())
        .then(data => {
            if (data.error) {
                localStorage.removeItem(`ecommerce_token_${store_slug}`);
                setUser(null);
                setProfile(null);
            } else {
                setProfile(data.user);
                setOrders(data.orders);
                setEditForm({
                    name: data.user.name || '',
                    phone: data.user.phone || '',
                    address: data.user.address || '',
                    taxid: data.user.taxid || ''
                });
            }
            setLoading(false);
        })
        .catch(err => {
            console.error(err);
            setLoading(false);
        });
    };

    useEffect(() => {
        const token = localStorage.getItem(`ecommerce_token_${store_slug}`);
        if (!token) {
            setLoading(false);
            return;
        }
        loadProfile(token);
    }, [store_slug]);

    const handleAuth = async (e: React.FormEvent) => {
        e.preventDefault();
        setAuthLoading(true);
        setAuthError('');

        try {
            const authEndpoint = isRegistering ? `/api/public/ecommerce/${store_slug}/auth/register` : `/api/public/ecommerce/${store_slug}/auth/login`;
            const authPayload = isRegistering 
                ? { name: authName, email: authEmail, password: authPassword, phone: '000', taxid: '0' } 
                : { email: authEmail, password: authPassword };

            const authRes = await fetch(`${import.meta.env.VITE_API_URL || '/api'}${authEndpoint.replace('/api', '')}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(authPayload)
            });

            const authData = await authRes.json();
            if (!authRes.ok) {
                throw new Error(authData.error || 'Error de autenticación.');
            }

            const token = authData.token;
            localStorage.setItem(`ecommerce_token_${store_slug}`, token);
            setUser(authData.user);
            
            loadProfile(token);
        } catch (err: any) {
            setAuthError(err.message);
        } finally {
            setAuthLoading(false);
        }
    };

    const handleLogout = () => {
        localStorage.removeItem(`ecommerce_token_${store_slug}`);
        setUser(null);
        setProfile(null);
        navigate(`/tienda/${store_slug}`);
    };

    const handleSaveProfile = async () => {
        setSavingProfile(true);
        try {
            const token = localStorage.getItem(`ecommerce_token_${store_slug}`);
            const res = await fetch(`${import.meta.env.VITE_API_URL || '/api'}/public/ecommerce/${store_slug}/auth/me`, {
                method: 'PUT',
                headers: { 
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(editForm)
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error);

            setProfile(data.user);
            setUser({ ...user, name: data.user.name });
            setIsEditing(false);
        } catch (e: any) {
            alert('Error al actualizar: ' + e.message);
        } finally {
            setSavingProfile(false);
        }
    };

    if (loading) return <div style={{ padding: '4rem', textAlign: 'center' }}>Cargando información...</div>;

    if (!profile) {
        return (
            <div style={{ maxWidth: '400px', margin: '4rem auto', padding: 'var(--padding-card)', background: 'var(--bg-card)', borderRadius: 'var(--radius-card)', boxShadow: 'var(--shadow-card)', border: 'var(--border-card)' }}>
                <h2 style={{ fontSize: '24px', fontFamily: 'var(--font-title)', fontWeight: 'bold', marginBottom: '1.5rem', textAlign: 'center', color: '#111827' }}>
                    {isRegistering ? 'Crear Cuenta' : 'Iniciar Sesión'}
                </h2>
                
                <form onSubmit={handleAuth} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                    {isRegistering && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                            <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#4b5563' }}>Nombre completo</label>
                            <input 
                                type="text" required 
                                value={authName} onChange={e => setAuthName(e.target.value)}
                                style={{ padding: '10px', borderRadius: 'var(--radius-input)', border: 'var(--border-input)', fontSize: '14px' }}
                            />
                        </div>
                    )}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#4b5563' }}>Email</label>
                        <input 
                            type="email" required 
                            value={authEmail} onChange={e => setAuthEmail(e.target.value)}
                            style={{ padding: '10px', borderRadius: 'var(--radius-input)', border: 'var(--border-input)', fontSize: '14px' }}
                        />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#4b5563' }}>Contraseña</label>
                        <input 
                            type="password" required 
                            value={authPassword} onChange={e => setAuthPassword(e.target.value)}
                            style={{ padding: '10px', borderRadius: 'var(--radius-input)', border: 'var(--border-input)', fontSize: '14px' }}
                        />
                    </div>

                    {authError && (
                        <div style={{ backgroundColor: '#fef2f2', color: '#ef4444', padding: '10px', borderRadius: 'var(--radius-input)', fontSize: '14px', border: '1px solid #fecaca' }}>
                            {authError}
                        </div>
                    )}

                    <button 
                        type="submit" 
                        disabled={authLoading}
                        style={{
                            marginTop: '1rem',
                            padding: '16px',
                            backgroundColor: config.primary_color || '#3b82f6',
                            color: 'white',
                            border: 'none',
                            borderRadius: 'var(--radius-btn)',
                            fontSize: '16px',
                            fontWeight: 'bold',
                            cursor: 'pointer'
                        }}
                    >
                        {authLoading ? 'Procesando...' : (isRegistering ? 'Registrarme' : 'Entrar')}
                    </button>
                    
                    <button
                        type="button"
                        onClick={() => setIsRegistering(!isRegistering)}
                        style={{ background: 'none', border: 'none', color: '#6b7280', fontSize: '14px', cursor: 'pointer', textDecoration: 'underline' }}
                    >
                        {isRegistering ? '¿Ya tienes cuenta? Inicia sesión' : '¿No tienes cuenta? Regístrate'}
                    </button>
                </form>
            </div>
        );
    }

    return (
        <div style={{ maxWidth: '800px', margin: '2rem auto', padding: '0 1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <h1 style={{ fontSize: '24px', fontFamily: 'var(--font-title)', fontWeight: 'bold' }}>Mi Cuenta</h1>
                <button 
                    onClick={handleLogout}
                    style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#fee2e2', color: '#ef4444', border: 'none', padding: '8px 16px', borderRadius: 'var(--radius-btn)', cursor: 'pointer', fontWeight: 'bold' }}
                >
                    <LogOut size={16} /> Cerrar Sesión
                </button>
            </div>

            <div style={{ display: 'grid', gap: '2rem', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
                {/* Datos de contacto */}
                <div style={{ background: 'var(--bg-card)', padding: 'var(--padding-card)', borderRadius: 'var(--radius-card)', boxShadow: 'var(--shadow-card)', border: 'var(--border-card)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                        <h2 style={{ fontSize: '18px', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <User size={20} color={config.primary_color || '#3b82f6'} /> Mis Datos
                        </h2>
                        {!isEditing ? (
                            <button onClick={() => setIsEditing(true)} style={{ background: 'none', border: 'none', color: '#6b7280', cursor: 'pointer' }}><Edit2 size={16} /></button>
                        ) : (
                            <button onClick={() => setIsEditing(false)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}><X size={16} /></button>
                        )}
                    </div>

                    {!isEditing ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', color: '#4b5563', fontSize: '14px' }}>
                            <p><strong>Nombre:</strong> {profile.name}</p>
                            <p><strong>Email:</strong> {profile.email}</p>
                            <p><strong>Teléfono:</strong> {profile.phone}</p>
                            <p><strong>Dirección:</strong> {profile.address}</p>
                            <p><strong>DNI/CUIT:</strong> {profile.taxid}</p>
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <div>
                                <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#4b5563' }}>Nombre</label>
                                <input type="text" value={editForm.name} onChange={e => setEditForm({...editForm, name: e.target.value})} style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #d1d5db' }} />
                            </div>
                            <div>
                                <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#4b5563' }}>Teléfono</label>
                                <input type="text" value={editForm.phone} onChange={e => setEditForm({...editForm, phone: e.target.value})} style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #d1d5db' }} />
                            </div>
                            <div>
                                <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#4b5563' }}>Dirección</label>
                                <input type="text" value={editForm.address} onChange={e => setEditForm({...editForm, address: e.target.value})} style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #d1d5db' }} />
                            </div>
                            <div>
                                <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#4b5563' }}>DNI/CUIT</label>
                                <input type="text" value={editForm.taxid} onChange={e => setEditForm({...editForm, taxid: e.target.value})} style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #d1d5db' }} />
                            </div>
                            <button onClick={handleSaveProfile} disabled={savingProfile} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', background: config.primary_color || '#3b82f6', color: 'white', padding: '8px', borderRadius: '4px', border: 'none', cursor: 'pointer', fontWeight: 'bold' }}>
                                <Save size={16} /> {savingProfile ? 'Guardando...' : 'Guardar'}
                            </button>
                        </div>
                    )}
                </div>

                {/* Pedidos */}
                <div style={{ background: 'var(--bg-card)', padding: 'var(--padding-card)', borderRadius: 'var(--radius-card)', boxShadow: 'var(--shadow-card)', border: 'var(--border-card)' }}>
                    <h2 style={{ fontSize: '18px', fontWeight: 'bold', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <Package size={20} color={config.primary_color || '#3b82f6'} /> Mis Pedidos
                    </h2>
                    
                    {orders.length === 0 ? (
                        <p style={{ color: '#6b7280', fontSize: '14px', textAlign: 'center', padding: '2rem 0' }}>No tienes pedidos aún.</p>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            {orders.map((order: any) => (
                                <div key={order.id} style={{ border: '1px solid #e5e7eb', borderRadius: '8px', padding: '1rem' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                                        <div>
                                            <span style={{ fontWeight: 'bold', color: '#111827' }}>Pedido #{order.id}</span>
                                            <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '4px' }}>{new Date(order.created_at).toLocaleDateString()}</div>
                                        </div>
                                        <div style={{ 
                                            padding: '4px 8px', 
                                            borderRadius: '9999px', 
                                            fontSize: '12px', 
                                            fontWeight: 'bold',
                                            backgroundColor: order.status === 'completed' ? '#dcfce7' : order.status === 'cancelled' ? '#fee2e2' : '#fef3c7',
                                            color: order.status === 'completed' ? '#166534' : order.status === 'cancelled' ? '#991b1b' : '#92400e',
                                        }}>
                                            {order.status === 'pending' ? 'Pendiente' : order.status === 'completed' ? 'Completado' : 'Cancelado'}
                                        </div>
                                    </div>
                                    <div style={{ fontSize: '14px', color: '#4b5563', marginBottom: '0.5rem' }}>
                                        {order.items?.length || 0} {(order.items?.length || 0) === 1 ? 'producto' : 'productos'}
                                    </div>
                                    <div style={{ fontWeight: 'bold', color: '#111827', fontSize: '16px' }}>
                                        ${order.total.toLocaleString()}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default MyAccount;
