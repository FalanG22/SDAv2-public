import React, { useState, useEffect, useContext } from 'react';
import { Link } from 'react-router-dom';
import { Package, XCircle } from 'lucide-react';
import { EcommerceContext } from './EcommerceApp';

const ProductGrid = () => {
  const { store_slug, config, searchQuery } = useContext(EcommerceContext);
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [priceFilter, setPriceFilter] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortOrder, setSortOrder] = useState<string>('default');

  // Pagination & Display settings
  const itemsPerPage = config?.landing_data?.items_per_page || 15;
  const showStockQuantity = config?.landing_data?.show_stock_quantity !== false;

  // Carousel logic
  const [currentSlide, setCurrentSlide] = useState(0);
  const isCarousel = config?.landing_data?.hero_type === 'carousel';
  const heroImages = config?.landing_data?.hero_images || [];

  useEffect(() => {
      if (!isCarousel || heroImages.length === 0) return;
      const timer = setInterval(() => {
          setCurrentSlide(prev => (prev + 1) % heroImages.length);
      }, 4000);
      return () => clearInterval(timer);
  }, [isCarousel, heroImages]);

  const [categories, setCategories] = useState<string[]>([]);

  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL || '/api'}/public/ecommerce/${store_slug}/products`)
      .then(res => res.json())
      .then(data => {
        setProducts(data);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });

    fetch(`${import.meta.env.VITE_API_URL || '/api'}/public/ecommerce/${store_slug}/categories`)
      .then(res => res.json())
      .then(data => {
        if (!data.error) setCategories(data);
      })
      .catch(err => console.error(err));
  }, [store_slug]);

  // Filter products by search and category
  const filteredProducts = products.filter(p => {
      let match = true;
      if (searchQuery) {
          const lowerQ = searchQuery.toLowerCase();
          match = match && (p.name?.toLowerCase().includes(lowerQ) || p.description?.toLowerCase().includes(lowerQ) || p.sku?.toLowerCase().includes(lowerQ));
      }
      if (activeCategory) {
          match = match && p.category === activeCategory;
      }
      if (priceFilter) {
          const price = Number(p.price);
          if (priceFilter === 'low') match = match && price <= 10000;
          if (priceFilter === 'mid') match = match && (price > 10000 && price <= 50000);
          if (priceFilter === 'high') match = match && price > 50000;
      }
      return match;
  });

  let sortedProducts = [...filteredProducts];
  if (sortOrder === 'price_asc') {
      sortedProducts.sort((a, b) => Number(a.price) - Number(b.price));
  } else if (sortOrder === 'price_desc') {
      sortedProducts.sort((a, b) => Number(b.price) - Number(a.price));
  }

  const totalPages = Math.ceil(sortedProducts.length / itemsPerPage);
  const currentProducts = sortedProducts.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, activeCategory, priceFilter, sortOrder]);

  if (loading) return <div style={{ padding: '2rem', textAlign: 'center' }}>Cargando productos...</div>;

  return (
    <div style={{ width: '100%' }}>
      {isCarousel && heroImages.length > 0 ? (
        <div style={{
          width: '100%',
          height: '70vh',
          minHeight: '500px',
          position: 'relative',
          overflow: 'hidden',
          marginBottom: '4rem'
        }}>
           {heroImages.map((img: string, idx: number) => (
              <div key={idx} style={{
                  position: 'absolute',
                  inset: 0,
                  backgroundImage: `url(${img})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                  opacity: currentSlide === idx ? 1 : 0,
                  transition: 'opacity 1s ease-in-out',
                  zIndex: 0
              }} />
           ))}
           <div style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.3)', zIndex: 1 }} />
           
           <div style={{ position: 'relative', zIndex: 2, textAlign: 'center', color: 'white', padding: '2rem', maxWidth: '800px', margin: '0 auto', top: '50%', transform: 'translateY(-50%)' }}>
            {config.landing_data.hero_title && (
              <h1 style={{ 
                fontFamily: config.landing_data.hero_title_font || 'var(--font-title)', 
                color: config.landing_data.hero_title_color || '#ffffff',
                fontSize: '4rem', 
                fontWeight: '900', 
                marginBottom: '1rem', 
                textTransform: 'uppercase', 
                letterSpacing: '2px', 
                textShadow: '0 2px 10px rgba(0,0,0,0.5)' 
              }}>
                {config.landing_data.hero_title}
              </h1>
            )}
            {config.landing_data.hero_subtitle && (
              <p style={{ 
                fontFamily: config.landing_data.hero_subtitle_font || 'var(--font-body)',
                color: config.landing_data.hero_subtitle_color || '#ffffff',
                fontSize: '1.25rem', 
                marginBottom: '2.5rem', 
                textShadow: '0 1px 5px rgba(0,0,0,0.5)' 
              }}>
                {config.landing_data.hero_subtitle}
              </p>
            )}
            {config.landing_data.hero_button_text && (
              <a href="#catalogo" style={{
                display: 'inline-block', padding: '16px 40px', backgroundColor: config.primary_color || '#3b82f6', color: 'white', textDecoration: 'none', fontSize: '1rem', fontWeight: 'var(--btn-weight)' as any, textTransform: 'var(--btn-transform)' as any, borderRadius: 'var(--radius-btn)', boxShadow: 'var(--shadow-btn)', transition: 'all 0.2s ease',
              }}>
                {config.landing_data.hero_button_text}
              </a>
            )}
          </div>
        </div>
      ) : config?.landing_data?.hero_image_url ? (
        <div style={{
          width: '100%',
          height: '70vh',
          minHeight: '500px',
          backgroundImage: `url(${config.landing_data.hero_image_url})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: '4rem'
        }}>
          <div style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: 'rgba(0,0,0,0.3)',
            zIndex: 1
          }} />
          <div style={{
            position: 'relative',
            zIndex: 2,
            textAlign: 'center',
            color: 'white',
            padding: '2rem',
            maxWidth: '800px'
          }}>
            {config.landing_data.hero_title && (
              <h1 style={{
                fontFamily: config.landing_data.hero_title_font || 'var(--font-title)', 
                color: config.landing_data.hero_title_color || '#ffffff',
                fontSize: '4rem',
                fontWeight: '900',
                marginBottom: '1rem',
                textTransform: 'uppercase',
                letterSpacing: '2px',
                textShadow: '0 2px 10px rgba(0,0,0,0.5)'
              }}>
                {config.landing_data.hero_title}
              </h1>
            )}
            {config.landing_data.hero_subtitle && (
              <p style={{
                fontFamily: config.landing_data.hero_subtitle_font || 'var(--font-body)',
                color: config.landing_data.hero_subtitle_color || '#ffffff',
                fontSize: '1.25rem',
                marginBottom: '2.5rem',
                textShadow: '0 1px 5px rgba(0,0,0,0.5)'
              }}>
                {config.landing_data.hero_subtitle}
              </p>
            )}
            {config.landing_data.hero_button_text && (
              <a href="#catalogo" style={{
                display: 'inline-block',
                padding: '16px 40px',
                backgroundColor: config.primary_color || '#3b82f6',
                color: 'white',
                textDecoration: 'none',
                fontSize: '1rem',
                fontWeight: 'var(--btn-weight)' as any,
                textTransform: 'var(--btn-transform)' as any,
                borderRadius: 'var(--radius-btn)',
                boxShadow: 'var(--shadow-btn)',
                transition: 'all 0.2s ease',
              }}>
                {config.landing_data.hero_button_text}
              </a>
            )}
          </div>
        </div>
      ) : null}

      <div id="catalogo" style={{ maxWidth: '1400px', margin: '0 auto', padding: '0 2rem 4rem 2rem', display: 'flex', gap: '3rem', alignItems: 'flex-start' }}>
        
        {/* Sidebar Filtros (Estilo MercadoLibre) */}
        {config?.landing_data?.show_filters && (
          <aside style={{ 
              width: '250px', 
              flexShrink: 0
          }} className="hidden md:block">
             <h3 style={{ fontSize: '20px', fontFamily: 'var(--font-title)', fontWeight: 'bold', marginBottom: '1.5rem', color: '#1f2937' }}>Categorías</h3>
             <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                 <li style={{ cursor: 'pointer', color: activeCategory === null ? (config.primary_color || '#3b82f6') : '#4b5563', fontWeight: activeCategory === null ? 'bold' : 'normal', transition: 'color 0.2s' }} onClick={() => setActiveCategory(null)}>Todas las categorías</li>
                 {categories.map((c: string, idx: number) => (
                     <li key={idx} style={{ cursor: 'pointer', color: activeCategory === c ? (config.primary_color || '#3b82f6') : '#4b5563', fontWeight: activeCategory === c ? 'bold' : 'normal', transition: 'color 0.2s' }} onClick={() => setActiveCategory(c)}>{c}</li>
                 ))}
             </ul>

             <h3 style={{ fontSize: '20px', fontFamily: 'var(--font-title)', fontWeight: 'bold', marginTop: '2.5rem', marginBottom: '1.5rem', color: '#1f2937' }}>Precio</h3>
             <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                 <li style={{ cursor: 'pointer', color: priceFilter === null ? (config.primary_color || '#3b82f6') : '#4b5563', fontWeight: priceFilter === null ? 'bold' : 'normal', transition: 'color 0.2s' }} onClick={() => setPriceFilter(null)}>Todos los precios</li>
                 <li style={{ cursor: 'pointer', color: priceFilter === 'low' ? (config.primary_color || '#3b82f6') : '#4b5563', fontWeight: priceFilter === 'low' ? 'bold' : 'normal', transition: 'color 0.2s' }} onClick={() => setPriceFilter('low')}>Hasta $10.000</li>
                 <li style={{ cursor: 'pointer', color: priceFilter === 'mid' ? (config.primary_color || '#3b82f6') : '#4b5563', fontWeight: priceFilter === 'mid' ? 'bold' : 'normal', transition: 'color 0.2s' }} onClick={() => setPriceFilter('mid')}>$10.000 a $50.000</li>
                 <li style={{ cursor: 'pointer', color: priceFilter === 'high' ? (config.primary_color || '#3b82f6') : '#4b5563', fontWeight: priceFilter === 'high' ? 'bold' : 'normal', transition: 'color 0.2s' }} onClick={() => setPriceFilter('high')}>Más de $50.000</li>
             </ul>
          </aside>
        )}

        {/* Content */}
        <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', marginBottom: '2rem' }}>
                <h2 style={{ fontSize: '28px', fontFamily: 'var(--font-title)', fontWeight: 'bold', margin: 0, color: '#1f2937' }}>
                  {searchQuery ? `Resultados para "${searchQuery}"` : (config?.landing_data?.catalog_title || (config?.landing_data?.hero_image_url ? 'Nuevos Ingresos' : 'Nuestro Catálogo'))}
                </h2>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <span style={{ fontSize: '14px', color: '#6b7280', fontWeight: '500' }} className="hidden sm:inline">
                      {filteredProducts.length} resultados
                    </span>
                    <select
                        value={sortOrder}
                        onChange={(e) => setSortOrder(e.target.value)}
                        style={{ padding: '8px 12px', borderRadius: 'var(--radius-input)', border: 'var(--border-input)', fontSize: '14px', background: 'var(--bg-card)', color: '#374151', outline: 'none', cursor: 'pointer', fontFamily: 'inherit', fontWeight: '500' }}
                    >
                        <option value="default">Más relevantes</option>
                        <option value="price_asc">Menor precio</option>
                        <option value="price_desc">Mayor precio</option>
                    </select>
                </div>
            </div>
            
            {filteredProducts.length === 0 ? (
              <div style={{ padding: '4rem 2rem', textAlign: 'center', backgroundColor: 'var(--bg-card)', borderRadius: 'var(--radius-card)', border: 'var(--border-card)' }}>
                  <h3 style={{ fontSize: '20px', fontWeight: 'bold', color: '#374151', marginBottom: '0.5rem' }}>No encontramos productos</h3>
                  <p style={{ color: '#6b7280' }}>Intenta ajustando tu búsqueda o los filtros.</p>
              </div>
            ) : (
            <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '2rem' }}>
              {currentProducts.map(p => (
                <Link key={p.id} to={`/tienda/${store_slug}/p/${p.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div 
                    className="ecommerce-product-card"
                    style={{
                      background: 'var(--bg-card)', 
                      borderRadius: 'var(--radius-card)', 
                      border: 'var(--border-card)',
                      overflow: 'hidden', 
                      boxShadow: 'var(--shadow-card)', 
                      height: '100%', display: 'flex', flexDirection: 'column'
                    }}>
                    <div style={{ height: '280px', backgroundColor: '#f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: `calc(var(--radius-card) - 2px) calc(var(--radius-card) - 2px) 0 0` }}>
                      {p.imageurl ? (
                        <img src={p.imageurl} alt={p.name} className="ecommerce-product-img" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <span style={{ color: '#9ca3af' }}>Sin imagen</span>
                      )}
                    </div>
                    <div style={{ padding: 'var(--padding-card)', flex: 1, display: 'flex', flexDirection: 'column' }}>
                      <h3 style={{ fontSize: '16px', fontFamily: 'var(--font-title)', fontWeight: '400', margin: '0 0 0.5rem 0', color: '#4b5563', lineHeight: '1.4' }}>{p.name}</h3>
                      
                      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <span style={{ fontSize: '24px', fontWeight: 'bold', color: config.primary_color || '#3b82f6', fontFamily: 'var(--font-body)' }}>
                          ${Number(p.price).toLocaleString('es-AR', {minimumFractionDigits:2})}
                        </span>
                        
                        {showStockQuantity ? (
                            p.stock > 0 ? (
                               <span style={{ fontSize: '11px', color: '#10b981', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                 <Package size={12} /> Stock Disponible: {Math.floor(Number(p.stock))}
                               </span>
                            ) : (
                               <span style={{ fontSize: '11px', color: '#ef4444', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                 <XCircle size={12} /> Agotado
                               </span>
                            )
                        ) : (
                            p.stock > 0 ? (
                               <span style={{ fontSize: '11px', color: '#10b981', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                 <Package size={12} /> En Stock
                               </span>
                            ) : (
                               <span style={{ fontSize: '11px', color: '#ef4444', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                 <XCircle size={12} /> Agotado
                               </span>
                            )
                        )}
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '1rem', marginTop: '3rem', borderTop: '1px solid #e5e7eb', paddingTop: '2rem' }}>
                    <button 
                        onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        style={{ padding: '10px 20px', borderRadius: 'var(--radius-btn)', border: 'var(--border-input)', background: currentPage === 1 ? '#f3f4f6' : 'white', cursor: currentPage === 1 ? 'not-allowed' : 'pointer', fontWeight: 'bold', color: currentPage === 1 ? '#9ca3af' : '#374151' }}
                    >
                        Anterior
                    </button>
                    <span style={{ fontSize: '14px', fontWeight: 'bold', color: '#6b7280' }}>
                        Página {currentPage} de {totalPages}
                    </span>
                    <button 
                        onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages}
                        style={{ padding: '10px 20px', borderRadius: 'var(--radius-btn)', border: 'var(--border-input)', background: currentPage === totalPages ? '#f3f4f6' : 'white', cursor: currentPage === totalPages ? 'not-allowed' : 'pointer', fontWeight: 'bold', color: currentPage === totalPages ? '#9ca3af' : '#374151' }}
                    >
                        Siguiente
                    </button>
                </div>
            )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProductGrid;
