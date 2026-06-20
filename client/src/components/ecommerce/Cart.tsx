import React, { useState, useContext } from 'react';
import { EcommerceContext } from './EcommerceApp';
import { Trash2, ArrowLeft } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { X, ShoppingBag } from 'lucide-react';

const Cart = () => {
  const navigate = useNavigate();
  const { cart, removeFromCart, updateQuantity, cartTotal, store_slug, config, user, setUser } = useContext(EcommerceContext);
  const [email, setEmail] = useState(user ? user.email : '');
  const [password, setPassword] = useState('');
  const [isRegistering, setIsRegistering] = useState(!user);
  const [name, setName] = useState(user ? user.name : '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [deliveryMethod, setDeliveryMethod] = useState<'pickup' | 'shipping'>(config?.has_pickup ? 'pickup' : 'shipping');
  const [pickupLocationId, setPickupLocationId] = useState<string>('');
  const [shippingAddress, setShippingAddress] = useState<string>('');

  const finalTotal = cartTotal + (deliveryMethod === 'shipping' ? Number(config?.shipping_cost || 0) : 0);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    
    if (deliveryMethod === 'pickup' && config?.pickup_locations?.length > 0 && !pickupLocationId) {
        setError('Por favor seleccioná una sucursal de retiro.');
        return;
    }
    if (deliveryMethod === 'shipping' && !shippingAddress) {
        setError('Por favor ingresá la dirección de envío.');
        return;
    }

    setLoading(true);
    setError('');

    try {
      let token = localStorage.getItem(`ecommerce_token_${store_slug}`);

      if (!user) {
        // Step 1: Authenticate or Register if not logged in
        const authEndpoint = isRegistering ? `/api/public/ecommerce/${store_slug}/auth/register` : `/api/public/ecommerce/${store_slug}/auth/login`;
        const authPayload = isRegistering 
            ? { name, email, password, phone: '000', taxid: '0' } 
            : { email, password };

        const authRes = await fetch(`${import.meta.env.VITE_API_URL || '/api'}/public/ecommerce/${store_slug}/auth/${isRegistering ? 'register' : 'login'}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(authPayload)
        });

        const authData = await authRes.json();
        if (!authRes.ok) {
          throw new Error(authData.error || 'Error de autenticación. Verifica tus datos.');
        }

        token = authData.token;
        if (token) {
            localStorage.setItem(`ecommerce_token_${store_slug}`, token);
        }
        setUser(authData.user);
      }

      // Step 2: Checkout
      const items = cart.map((item: any) => ({
        variantId: item.variant ? item.variant.id : item.product.variants?.[0]?.id,
        qty: item.quantity
      }));

      const selectedLocation = config?.pickup_locations?.find((l: any) => String(l.id) === pickupLocationId);
      const addressNotes = deliveryMethod === 'pickup' 
          ? `Retiro en Sucursal: ${selectedLocation ? selectedLocation.name + ' - ' + selectedLocation.address : 'Sede Principal'}`
          : shippingAddress;

      const checkoutRes = await fetch(`${import.meta.env.VITE_API_URL || '/api'}/public/ecommerce/${store_slug}/checkout`, {
        method: 'POST',
        headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          items,
          shippingMethod: deliveryMethod,
          shippingAddress: addressNotes
        })
      });

      const checkoutData = await checkoutRes.json();
      if (!checkoutRes.ok) {
        throw new Error(checkoutData.error || 'Error al procesar el checkout');
      }

      if (checkoutData.init_point) {
        window.location.href = checkoutData.init_point;
      } else {
        throw new Error('No se recibió el link de pago');
      }

    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  if (cart.length === 0) {
    return (
      <div style={{ maxWidth: '800px', margin: '4rem auto', textAlign: 'center', padding: 'var(--padding-card)', background: 'var(--bg-card)', borderRadius: 'var(--radius-card)', boxShadow: 'var(--shadow-card)', border: 'var(--border-card)' }}>
        <h2 style={{ fontSize: '28px', fontFamily: 'var(--font-title)', fontWeight: 'bold', marginBottom: '1.5rem' }}>Tu carrito está vacío</h2>
        <Link to={`/tienda/${store_slug}`} style={{ color: config.primary_color || '#3b82f6', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 'bold', fontSize: '18px' }}>
          <ArrowLeft size={24} /> Volver a la tienda
        </Link>
      </div>
    );
  }

  return (
    <div style={{ 
      position: 'fixed', inset: 0, zIndex: 1000, 
      backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)',
      display: 'flex', justifyContent: 'flex-end',
      animation: 'fadeIn 0.3s ease'
    }} onClick={() => navigate(`/tienda/${store_slug}`)}>
      <style>{`
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes slideLeft { from { transform: translateX(100%); } to { transform: translateX(0); } }
        .cart-drawer-content { animation: slideLeft 0.4s cubic-bezier(0.16, 1, 0.3, 1); }
      `}</style>
      
      <div 
        className="cart-drawer-content"
        onClick={e => e.stopPropagation()}
        style={{ 
          width: '100%', maxWidth: '500px', height: '100%', overflowY: 'auto',
          background: 'var(--bg-card)', borderLeft: 'var(--border-card)',
          boxShadow: '-10px 0 30px rgba(0,0,0,0.1)', display: 'flex', flexDirection: 'column'
        }}
      >
        <div style={{ padding: '1.5rem 2rem', borderBottom: '1px solid #e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'sticky', top: 0, background: 'var(--bg-card)', zIndex: 10 }}>
          <h2 style={{ fontSize: '24px', fontFamily: 'var(--font-title)', fontWeight: 'bold', margin: 0, color: '#111827', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <ShoppingBag size={24} color={config.primary_color || '#3b82f6'} /> Tu Carrito
          </h2>
          <button 
            onClick={() => navigate(`/tienda/${store_slug}`)}
            style={{ background: '#f3f4f6', border: 'none', borderRadius: '50%', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'background 0.2s' }}
            onMouseOver={e => e.currentTarget.style.background = '#e5e7eb'}
            onMouseOut={e => e.currentTarget.style.background = '#f3f4f6'}
          >
            <X size={20} color="#374151" />
          </button>
        </div>

        <div style={{ flex: 1, padding: '2rem', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
          {/* Items */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {cart.map((item: any, idx: number) => (
              <div key={idx} style={{ display: 'flex', gap: '1rem', paddingBottom: '1.5rem', borderBottom: idx < cart.length - 1 ? '1px solid #f3f4f6' : 'none' }}>
                 <div style={{ width: '80px', height: '80px', backgroundColor: '#f3f4f6', borderRadius: 'calc(var(--radius-card) / 2)', overflow: 'hidden', flexShrink: 0, border: 'var(--border-input)' }}>
                   {item.product.imageurl ? (
                       <img src={item.product.imageurl} alt={item.product.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                   ) : (
                       <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#9ca3af', fontSize: '10px' }}>Sin img</div>
                   )}
                 </div>
                 <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                   <h3 style={{ margin: '0 0 0.25rem 0', fontSize: '15px', fontFamily: 'var(--font-title)', fontWeight: '600' }}>{item.product.name}</h3>
                   {item.variant && (
                       <span style={{ fontSize: '12px', color: '#6b7280', marginBottom: '0.5rem' }}>
                           {item.variant.color || 'Unicolor'} | Talle: {item.variant.size || 'Único'}
                       </span>
                   )}
                   <p style={{ margin: 0, color: config.primary_color || '#3b82f6', fontWeight: 'bold', fontSize: '16px' }}>
                       ${Number(item.variant ? item.variant.price : item.product.price).toFixed(2)}
                   </p>
                 </div>
                 <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.5rem' }}>
                   <input 
                     type="number" 
                     min="1" 
                     value={item.quantity}
                     onChange={e => updateQuantity(idx, Math.max(1, parseInt(e.target.value) || 1))}
                     style={{ width: '60px', padding: '6px', borderRadius: 'var(--radius-input)', border: 'var(--border-input)', textAlign: 'center', fontFamily: 'inherit', fontSize: '14px' }}
                   />
                   <button onClick={() => removeFromCart(idx)} style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '4px', fontSize: '12px', fontWeight: 'bold', textDecoration: 'underline' }}>
                      Eliminar
                   </button>
                 </div>
              </div>
            ))}
          </div>

          {/* Checkout Form */}
          <div style={{ 
              background: '#f9fafb', 
              padding: '1.5rem', 
              borderRadius: 'var(--radius-card)', 
              border: '1px solid #e5e7eb',
              marginTop: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '1.5rem'
          }}>
            <h2 style={{ fontSize: '18px', fontFamily: 'var(--font-title)', fontWeight: 'bold', margin: 0, color: '#1f2937' }}>Resumen de Compra</h2>

            {/* Delivery Method Selection */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', background: 'white', padding: '1rem', borderRadius: 'var(--radius-card)', border: '1px solid #e5e7eb' }}>
                <h3 style={{ fontSize: '14px', fontWeight: 'bold', color: '#4b5563', margin: 0 }}>Opciones de entrega</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {config?.has_pickup && (
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '14px', cursor: 'pointer' }}>
                            <input type="radio" checked={deliveryMethod === 'pickup'} onChange={() => setDeliveryMethod('pickup')} />
                            Retiro en Sucursal (Gratis)
                        </label>
                    )}
                    {config?.has_shipping && (
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '14px', cursor: 'pointer' }}>
                            <input type="radio" checked={deliveryMethod === 'shipping'} onChange={() => setDeliveryMethod('shipping')} />
                            Envío a Domicilio (${Number(config?.shipping_cost || 0).toLocaleString('es-AR')})
                        </label>
                    )}
                </div>

                {deliveryMethod === 'pickup' && config?.has_pickup && config?.pickup_locations?.length > 0 && (
                    <div style={{ marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#4b5563' }}>Elegí la sucursal de retiro:</label>
                        <select 
                            value={pickupLocationId}
                            onChange={e => setPickupLocationId(e.target.value)}
                            style={{ padding: '10px', borderRadius: 'var(--radius-input)', border: 'var(--border-input)', fontSize: '14px', background: 'white' }}
                            required
                        >
                            <option value="">Seleccioná una sucursal...</option>
                            {config.pickup_locations.map((loc: any) => (
                                <option key={loc.id} value={loc.id}>{loc.name} - {loc.address}</option>
                            ))}
                        </select>
                    </div>
                )}

                {deliveryMethod === 'shipping' && config?.has_shipping && (
                    <div style={{ marginTop: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#4b5563' }}>Dirección de envío completa:</label>
                        <input 
                            type="text" 
                            placeholder="Calle, Número, Piso, Dpto, Ciudad, CP"
                            value={shippingAddress}
                            onChange={e => setShippingAddress(e.target.value)}
                            style={{ padding: '10px', borderRadius: 'var(--radius-input)', border: 'var(--border-input)', fontSize: '14px' }}
                            required
                        />
                        {shippingAddress && shippingAddress.length > 5 && (
                            <div style={{ borderRadius: '8px', overflow: 'hidden', marginTop: '0.5rem', border: '1px solid #e5e7eb' }}>
                                <iframe 
                                    width="100%" 
                                    height="180" 
                                    style={{ border: 0, display: 'block' }} 
                                    loading="lazy" 
                                    allowFullScreen 
                                    src={`https://www.google.com/maps?q=${encodeURIComponent(shippingAddress + ', Argentina')}&output=embed`}
                                ></iframe>
                            </div>
                        )}
                    </div>
                )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', fontSize: '20px', paddingBottom: '1rem', borderBottom: '1px solid #e5e7eb' }}>
              <span>Total:</span>
              <span style={{ color: config.primary_color || '#3b82f6' }}>${finalTotal.toLocaleString('es-AR', {minimumFractionDigits: 2})}</span>
            </div>

            <form onSubmit={handleCheckout} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {!user ? (
                  <>
                  <div style={{ display: 'flex', gap: '1rem', marginBottom: '0.5rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '14px', cursor: 'pointer' }}>
                      <input type="radio" checked={!isRegistering} onChange={() => setIsRegistering(false)} />
                      Soy Cliente
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '14px', cursor: 'pointer' }}>
                      <input type="radio" checked={isRegistering} onChange={() => setIsRegistering(true)} />
                      Nuevo Cliente
                    </label>
                  </div>

                  {isRegistering && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                      <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#4b5563' }}>Nombre completo</label>
                      <input 
                        type="text" required 
                        value={name} onChange={e => setName(e.target.value)}
                        style={{ padding: '10px', borderRadius: 'var(--radius-input)', border: 'var(--border-input)', fontSize: '14px' }}
                      />
                    </div>
                  )}
                  
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#4b5563' }}>Email</label>
                    <input 
                      type="email" required 
                      value={email} onChange={e => setEmail(e.target.value)}
                      style={{ padding: '10px', borderRadius: 'var(--radius-input)', border: 'var(--border-input)', fontSize: '14px' }}
                    />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    <label style={{ fontSize: '12px', fontWeight: 'bold', color: '#4b5563' }}>Contraseña</label>
                    <input 
                      type="password" required 
                      value={password} onChange={e => setPassword(e.target.value)}
                      style={{ padding: '10px', borderRadius: 'var(--radius-input)', border: 'var(--border-input)', fontSize: '14px' }}
                    />
                  </div>
                  </>
              ) : (
                  <div style={{ padding: '1rem', backgroundColor: '#eff6ff', borderRadius: 'var(--radius-input)', border: '1px solid #bfdbfe' }}>
                      <p style={{ margin: 0, fontSize: '14px', color: '#1e3a8a' }}>
                          Sesión iniciada como <strong>{user.name}</strong> ({user.email}). <br/>
                          <button type="button" onClick={() => {
                              localStorage.removeItem(`ecommerce_token_${store_slug}`);
                              setUser(null);
                          }} style={{ background: 'none', border: 'none', padding: 0, marginTop: '0.5rem', color: '#3b82f6', textDecoration: 'underline', cursor: 'pointer', fontSize: '12px' }}>
                              Cambiar de cuenta
                          </button>
                      </p>
                  </div>
              )}

              {error && (
                <div style={{ backgroundColor: '#fef2f2', color: '#ef4444', padding: '10px', borderRadius: 'var(--radius-input)', fontSize: '14px', border: '1px solid #fecaca' }}>
                  {error}
                </div>
              )}

              <button 
                type="submit" 
                disabled={loading}
                style={{
                  marginTop: '1rem',
                  padding: '16px',
                  backgroundColor: config.primary_color || '#3b82f6',
                  color: 'white',
                  border: 'none',
                  borderRadius: 'var(--radius-btn)',
                  fontSize: '16px',
                  fontWeight: 'var(--btn-weight)' as any,
                  textTransform: 'var(--btn-transform)' as any,
                  boxShadow: 'var(--shadow-btn)',
                  cursor: loading ? 'wait' : 'pointer',
                  opacity: loading ? 0.7 : 1,
                  fontFamily: 'var(--font-title)'
                }}
              >
                {loading ? 'Procesando...' : 'Pagar con Mercado Pago'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Cart;
