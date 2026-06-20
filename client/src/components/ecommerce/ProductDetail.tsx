import React, { useState, useEffect, useContext } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { EcommerceContext } from './EcommerceApp';
import { ShoppingCart, X, Package, XCircle } from 'lucide-react';

const ProductDetail = () => {
  const { productId } = useParams();
  const { store_slug, addToCart, config } = useContext(EcommerceContext);
  const navigate = useNavigate();
  const [product, setProduct] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  useEffect(() => {
    fetch(`${import.meta.env.VITE_API_URL || '/api'}/public/ecommerce/${store_slug}/products/${productId}`)
      .then(res => res.json())
      .then(data => {
        setProduct(data);
        if (data.variants && data.variants.length > 0) {
            setSelectedVariantId(data.variants[0].id);
        }
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setLoading(false);
      });
  }, [store_slug, productId]);

  if (loading) return <div style={{ padding: '2rem', textAlign: 'center' }}>Cargando producto...</div>;
  if (!product || product.error) return <div style={{ padding: '2rem', textAlign: 'center' }}>Producto no encontrado.</div>;

  const selectedVariant = product.variants?.find((v: any) => v.id === selectedVariantId);
  const stockAvailable = selectedVariant ? Number(selectedVariant.stock) : Number(product.stock);
  const currentPrice = selectedVariant ? Number(selectedVariant.price) : Number(product.price);
  const showStockQuantity = config?.landing_data?.show_stock_quantity !== false;

  const handleAddToCart = () => {
    if (quantity > stockAvailable) {
        alert('La cantidad supera el stock disponible.');
        return;
    }
    if (product.variants && product.variants.length > 0 && !selectedVariant) {
        alert('Debe seleccionar un color y/o talle.');
        return;
    }
    
    setIsAdding(true);
    addToCart(product, quantity, selectedVariant);
    
    setTimeout(() => {
        setIsAdding(false);
        navigate(`/tienda/${store_slug}`);
    }, 1000);
  };

  return (
    <div style={{ 
      position: 'fixed', inset: 0, zIndex: 1000, 
      backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem',
      animation: 'fadeIn 0.3s ease'
    }} onClick={() => navigate(`/tienda/${store_slug}`)}>
      <style>{`
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes slideUp { from { transform: translateY(50px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        .product-modal-content { animation: slideUp 0.4s cubic-bezier(0.16, 1, 0.3, 1); }
      `}</style>
      <div 
        className="product-modal-content"
        onClick={e => e.stopPropagation()}
        style={{ 
          width: '100%', maxWidth: '1000px', maxHeight: '90vh', overflowY: 'auto',
          background: 'var(--bg-card)', borderRadius: 'var(--radius-card)', 
          boxShadow: 'var(--shadow-card)', border: 'var(--border-card)',
          position: 'relative'
        }}
      >
        <button 
          onClick={() => navigate(`/tienda/${store_slug}`)}
          style={{ position: 'absolute', top: '1rem', right: '1rem', background: 'white', border: 'none', borderRadius: '50%', width: '40px', height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 10, boxShadow: '0 2px 10px rgba(0,0,0,0.1)' }}
        >
          <X size={24} color="#374151" />
        </button>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '2rem', padding: 'var(--padding-card)' }}>
          {/* Imagen */}
          <div style={{ backgroundColor: '#f3f4f6', borderRadius: 'calc(var(--radius-card) - 4px)', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '400px', border: 'var(--border-input)' }}>
             {product.imageurl ? (
               <img src={product.imageurl} alt={product.name} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
             ) : (
               <span style={{ color: '#9ca3af', fontSize: '18px' }}>Sin imagen</span>
             )}
          </div>

        {/* Info */}
        <div style={{ display: 'flex', flexDirection: 'column', padding: '1rem 0' }}>
          <h1 style={{ fontSize: '36px', fontFamily: 'var(--font-title)', fontWeight: 'bold', margin: '0 0 1rem 0', color: '#111827' }}>{product.name}</h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', margin: '0 0 1.5rem 0' }}>
            <p style={{ fontSize: '28px', fontWeight: 'bold', color: config.primary_color || '#3b82f6', margin: 0 }}>
              ${currentPrice.toFixed(2)}
            </p>
            <span style={{ fontSize: '13px', color: stockAvailable > 0 ? '#10b981' : '#ef4444', fontWeight: 'bold', backgroundColor: stockAvailable > 0 ? '#ecfdf5' : '#fef2f2', padding: '6px 12px', borderRadius: 'var(--radius-input)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              {showStockQuantity ? (
                  stockAvailable > 0 ? <><Package size={14} /> Stock Disponible: {Math.floor(stockAvailable)}</> : <><XCircle size={14} /> Sin stock</>
              ) : (
                  stockAvailable > 0 ? <><Package size={14} /> En Stock</> : <><XCircle size={14} /> Agotado</>
              )}
            </span>
          </div>
          <div style={{ color: '#4b5563', fontSize: '16px', lineHeight: '1.8', flex: 1 }}>
            {product.description || 'Sin descripción disponible.'}
          </div>

          {product.variants && product.variants.length > 0 && (
            <div style={{ marginTop: '2rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <label style={{ fontWeight: 'bold', color: '#374151', fontSize: '14px', textTransform: 'uppercase', letterSpacing: '1px' }}>Elegí color y talle:</label>
                <select 
                    value={selectedVariantId || ''} 
                    onChange={e => setSelectedVariantId(Number(e.target.value))}
                    style={{ 
                        padding: '12px 16px', 
                        borderRadius: 'var(--radius-input)', 
                        border: 'var(--border-input)', 
                        fontSize: '16px',
                        backgroundColor: '#fff',
                        fontFamily: 'inherit',
                        cursor: 'pointer',
                        boxShadow: 'var(--shadow-btn)'
                    }}
                >
                    {product.variants.map((v: any) => (
                        <option key={v.id} value={v.id} disabled={Number(v.stock) <= 0}>
                            {v.color || 'Unicolor'} - {v.size || 'Único'} {showStockQuantity && `(Stock: ${Math.floor(Number(v.stock))})`}
                        </option>
                    ))}
                </select>
            </div>
          )}

          <div style={{ marginTop: '2.5rem', borderTop: '1px solid #e5e7eb', paddingTop: '2.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', marginBottom: '1.5rem' }}>
              <label style={{ fontWeight: 'bold', fontSize: '14px', textTransform: 'uppercase', letterSpacing: '1px' }}>Cantidad:</label>
              <input 
                type="number" 
                min="1" 
                max={stockAvailable}
                value={quantity} 
                onChange={e => setQuantity(Math.max(1, Math.min(stockAvailable, parseInt(e.target.value) || 1)))}
                style={{ width: '100px', padding: '12px', borderRadius: 'var(--radius-input)', border: 'var(--border-input)', textAlign: 'center', fontSize: '16px', fontFamily: 'inherit', boxShadow: 'var(--shadow-btn)' }}
                disabled={stockAvailable <= 0}
              />
            </div>

            <button 
              onClick={handleAddToCart}
              disabled={stockAvailable <= 0 || isAdding}
              style={{
                width: '100%',
                padding: '16px',
                backgroundColor: stockAvailable > 0 ? (config.primary_color || '#3b82f6') : '#d1d5db',
                color: 'white',
                border: 'var(--border-card)',
                borderRadius: 'var(--radius-btn)',
                fontSize: '18px',
                fontWeight: 'var(--btn-weight)' as any,
                textTransform: 'var(--btn-transform)' as any,
                boxShadow: 'var(--shadow-btn)',
                cursor: stockAvailable > 0 ? 'pointer' : 'not-allowed',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '12px',
                transition: 'all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)',
                transform: isAdding ? 'scale(0.95)' : 'translateY(0)',
                fontFamily: 'var(--font-title)'
              }}
              onMouseOver={e => { if (stockAvailable > 0 && !isAdding) e.currentTarget.style.transform = 'translateY(-2px)'; }}
              onMouseOut={e => { if (stockAvailable > 0 && !isAdding) e.currentTarget.style.transform = 'translateY(0)'; }}
            >
              {isAdding ? (
                  <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <ShoppingCart size={24} style={{ animation: 'bounce 1s infinite' }} />
                      Agregando...
                  </span>
              ) : (
                  <>
                    <ShoppingCart size={24} />
                    {stockAvailable > 0 ? 'Agregar al Carrito' : 'Agotado'}
                  </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
    </div>
  );
};

export default ProductDetail;
