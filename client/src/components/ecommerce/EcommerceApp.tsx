import React, { useState, useEffect, createContext, useContext } from 'react';
import { Routes, Route, useParams, Link } from 'react-router-dom';
import ProductGrid from './ProductGrid';
import ProductDetail from './ProductDetail';
import Cart from './Cart';
import Contact from './Contact';
import MyAccount from './MyAccount';
import { ShoppingCart, MessageCircle, Search, UserCircle } from 'lucide-react';

export const EcommerceContext = createContext<any>(null);

const EcommerceApp = () => {
  const { store_slug } = useParams();
  const [config, setConfig] = useState<any>(null);
  const [cart, setCart] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);

  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL || '/api'}/public/ecommerce/${store_slug}/config`)
      .then(res => res.json())
      .then(data => {
        if (data.error) throw new Error(data.error);
        setConfig(data);
        setLoading(false);
        
        // Check user session
        const token = localStorage.getItem(`ecommerce_token_${store_slug}`);
        if (token) {
            fetch(`${import.meta.env.VITE_API_URL || '/api'}/public/ecommerce/${store_slug}/auth/me`, {
                headers: { 'Authorization': `Bearer ${token}` }
            })
            .then(res => res.json())
            .then(userData => {
                if (!userData.error) setUser(userData.user);
            })
            .catch(err => console.error(err));
        }

        // Dynamically update title and favicon based on store config
        if (data.empresa_name) document.title = data.empresa_name;
        if (data.logo_url) {
            let link: HTMLLinkElement | null = document.querySelector("link[rel~='icon']");
            if (!link) {
                link = document.createElement('link');
                link.rel = 'icon';
                document.head.appendChild(link);
            }
            link.href = data.logo_url;
        }
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  }, [store_slug]);

  if (loading) return <div style={{ padding: '2rem', textAlign: 'center' }}>Cargando tienda...</div>;
  if (!config) return <div style={{ padding: '2rem', textAlign: 'center' }}>Tienda no encontrada.</div>;

  const addToCart = (product: any, quantity: number = 1, variant: any = null) => {
    setCart(prev => {
      const existing = prev.find(item => item.product.id === product.id && item.variant?.id === variant?.id);
      if (existing) {
        return prev.map(item => item === existing ? { ...item, quantity: item.quantity + quantity } : item);
      }
      return [...prev, { product, quantity, variant }];
    });
  };

  const removeFromCart = (index: number) => {
    setCart(prev => prev.filter((_, i) => i !== index));
  };
  
  const updateQuantity = (index: number, q: number) => {
     setCart(prev => prev.map((item, i) => i === index ? { ...item, quantity: q } : item));
  };

  const cartTotal = cart.reduce((sum, item) => {
      const price = item.variant ? item.variant.price : item.product.price;
      return sum + (Number(price) * item.quantity);
  }, 0);
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const isBoutique = config?.theme === 'luxury-boutique';
  const isIndustrial = config?.theme === 'urban-street';

  const getThemeVars = () => {
    let vars: React.CSSProperties = {};
    switch(config?.theme) {
      case 'urban-street':
        vars = {
          '--radius-card': '0px',
          '--radius-btn': '0px',
          '--radius-input': '0px',
          '--shadow-card': '6px 6px 0px #000',
          '--shadow-btn': '4px 4px 0px #000',
          '--border-card': '2px solid #000',
          '--border-input': '2px solid #000',
          '--bg-page': '#f4f4f5',
          '--bg-card': '#ffffff',
          '--font-title': "'Oswald', Impact, sans-serif",
          '--font-body': "'Space Grotesk', sans-serif",
          '--btn-transform': 'uppercase',
          '--btn-weight': '900',
          '--padding-card': '16px',
        } as React.CSSProperties;
        break;
      case 'luxury-boutique':
        vars = {
          '--radius-card': '0px',
          '--radius-btn': '0px',
          '--radius-input': '0px',
          '--shadow-card': '0 20px 40px -10px rgba(0,0,0,0.05)',
          '--shadow-btn': '0 10px 20px -5px rgba(0,0,0,0.1)',
          '--border-card': '1px solid rgba(0,0,0,0.03)',
          '--border-input': '1px solid #e5e7eb',
          '--bg-page': '#fafaf9',
          '--bg-card': '#ffffff',
          '--font-title': "'Playfair Display', Georgia, serif",
          '--font-body': "'Lato', sans-serif",
          '--btn-transform': 'none',
          '--btn-weight': 'normal',
          '--padding-card': '24px',
        } as React.CSSProperties;
        break;
      case 'classic-fashion':
        vars = {
          '--radius-card': '16px',
          '--radius-btn': '12px',
          '--radius-input': '12px',
          '--shadow-card': '0 4px 20px -2px rgba(0,0,0,0.05)',
          '--shadow-btn': '0 2px 4px rgba(0,0,0,0.05)',
          '--border-card': '1px solid #f3f4f6',
          '--border-input': '1px solid #e5e7eb',
          '--bg-page': '#ffffff',
          '--bg-card': '#ffffff',
          '--font-title': "'Inter', sans-serif",
          '--font-body': "'Inter', sans-serif",
          '--btn-transform': 'uppercase',
          '--btn-weight': '600',
          '--padding-card': '16px',
        } as React.CSSProperties;
        break;
      case 'vibrant-casual':
        vars = {
          '--radius-card': '24px',
          '--radius-btn': '999px',
          '--radius-input': '12px',
          '--shadow-card': '0 10px 25px -5px rgba(0,0,0,0.05)',
          '--shadow-btn': '0 4px 14px 0 rgba(0,0,0,0.1)',
          '--border-card': '1px solid transparent',
          '--border-input': '1px solid transparent',
          '--bg-page': '#f8fafc',
          '--bg-card': '#ffffff',
          '--font-title': "'Nunito', sans-serif",
          '--font-body': "'Nunito', sans-serif",
          '--btn-transform': 'none',
          '--btn-weight': '700',
          '--padding-card': '20px',
        } as React.CSSProperties;
        break;
      default:
        vars = {
          '--radius-card': '8px',
          '--radius-btn': '8px',
          '--radius-input': '6px',
          '--shadow-card': '0 4px 6px -1px rgba(0,0,0,0.1)',
          '--shadow-btn': '0 1px 2px 0 rgba(0,0,0,0.05)',
          '--border-card': '1px solid transparent',
          '--border-input': '1px solid #d1d5db',
          '--bg-page': '#f9fafb',
          '--bg-card': '#ffffff',
          '--font-title': "'Inter', sans-serif",
          '--font-body': "'Inter', sans-serif",
          '--btn-transform': 'none',
          '--btn-weight': '600',
          '--padding-card': '16px',
        } as React.CSSProperties;
        break;
    }
    
    if (config?.landing_data?.background_color) {
      (vars as any)['--bg-page'] = config.landing_data.background_color;
    }
    return vars;
  };

  const themeVars = getThemeVars();

  return (
    <EcommerceContext.Provider value={{ config, cart, addToCart, removeFromCart, updateQuantity, cartTotal, store_slug, searchQuery, setSearchQuery, user, setUser }}>
      <style>
        {`
          html { scroll-behavior: smooth; }
          .ecommerce-product-card {
             transition: all 0.3s ease;
          }
          .ecommerce-product-card:hover {
             transform: translateY(-5px);
             box-shadow: 0 10px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.1) !important;
          }
          .ecommerce-product-img {
             transition: transform 0.5s ease;
          }
          .ecommerce-product-card:hover .ecommerce-product-img {
             transform: scale(1.05);
          }
          @keyframes bounce {
             0%, 100% { transform: translateY(0); }
             50% { transform: translateY(-25%); }
          }
        `}
      </style>
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', fontFamily: 'var(--font-body)', ...themeVars }}>
        {/* Header */}
        <header style={{ 
          background: config.primary_color || '#3b82f6', 
          color: 'white',
          padding: isBoutique ? '24px 32px' : '16px 32px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          position: 'sticky',
          top: 0,
          zIndex: 100,
          boxShadow: isIndustrial ? '0 4px 0px rgba(0,0,0,0.8)' : '0 2px 4px rgba(0,0,0,0.1)',
          borderBottom: isIndustrial ? '2px solid #000' : 'none'
        }}>
          <Link to={`/tienda/${store_slug}`} style={{ color: 'white', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '10px' }}>
            {config.logo_url && <img src={config.logo_url} alt="Logo" style={{ height: `${config.landing_data?.logo_height || 40}px`, objectFit: 'contain', borderRadius: 'var(--radius-btn)' }} />}
            <h1 style={{ margin: 0, fontSize: isBoutique ? '28px' : '24px', fontWeight: isBoutique ? 'normal' : 'bold', display: config.logo_url ? 'none' : 'block', textTransform: isIndustrial ? 'uppercase' : 'none', letterSpacing: isIndustrial ? '2px' : 'normal', fontFamily: 'var(--font-title)' }}>
              {config.empresa_name || 'Tienda'}
            </h1>
          </Link>
          
          <style>
            {`
              .ecommerce-search-bar { display: none; }
              @media (min-width: 768px) {
                  .ecommerce-search-bar { display: flex; }
              }
            `}
          </style>
          {config.landing_data?.show_search && (
            <div style={{ flex: 1, maxWidth: '500px', margin: '0 20px', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: '9999px', padding: '8px 16px', border: '1px solid rgba(255,255,255,0.3)', backdropFilter: 'blur(4px)' }} className="ecommerce-search-bar">
                <Search size={18} color="white" />
                <input 
                    type="text" 
                    placeholder="Buscar productos..." 
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    style={{ background: 'transparent', border: 'none', color: 'white', outline: 'none', marginLeft: '10px', width: '100%', fontSize: '14px' }}
                />
            </div>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
            <Link to={`/tienda/${store_slug}/mi-cuenta`} style={{ color: 'white', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 'bold', fontSize: '14px' }}>
              <UserCircle size={20} /> <span className="hidden md:inline">{user ? user.name.split(' ')[0] : 'Mi Cuenta'}</span>
            </Link>
            {config.contact_data?.enabled && (
              <Link to={`/tienda/${store_slug}/contacto`} style={{ color: 'white', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 'bold', fontSize: '14px' }}>
                <MessageCircle size={20} /> <span className="hidden md:inline">Contacto</span>
              </Link>
            )}
            <Link to={`/tienda/${store_slug}/cart`} style={{ color: 'white', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ position: 'relative' }}>
                <ShoppingCart />
                {cartCount > 0 && (
                  <span style={{
                    position: 'absolute', top: -8, right: -8, background: '#ef4444', color: 'white',
                    borderRadius: '50%', width: '20px', height: '20px', display: 'flex', 
                    alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 'bold'
                  }}>{cartCount}</span>
                )}
              </div>
            </Link>
          </div>
        </header>

        {/* Main Content */}
        <main style={{ flex: 1, backgroundColor: 'var(--bg-page)', position: 'relative' }}>
          <Routes>
            <Route path="/contacto" element={<Contact />} />
            <Route path="/mi-cuenta" element={<MyAccount />} />
            <Route path="*" element={<ProductGrid />} />
          </Routes>

          {/* Overlays (Modals & Drawers) */}
          <Routes>
            <Route path="/p/:productId" element={<ProductDetail />} />
            <Route path="/cart" element={<Cart />} />
          </Routes>
        </main>
      </div>
    </EcommerceContext.Provider>
  );
};

export default EcommerceApp;
