import React, { useContext } from 'react';
import { EcommerceContext } from './EcommerceApp';
import { MapPin, Phone, Mail, Clock, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

const Contact = () => {
    const { config, store_slug } = useContext(EcommerceContext);
    
    // Default fallback if no data provided
    const data = config?.contact_data || { enabled: false };

    if (!data.enabled) {
        return (
            <div style={{ textAlign: 'center', padding: '4rem 2rem' }}>
                <h2 style={{ fontSize: '24px', fontWeight: 'bold' }}>Página no disponible</h2>
            </div>
        );
    }

    return (
        <div style={{ width: '100%', minHeight: '60vh', paddingBottom: '4rem' }}>
            {/* Header Area */}
            {data.image_url ? (
                <div style={{
                    width: '100%',
                    height: '350px',
                    backgroundImage: `url(${data.image_url})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    position: 'relative',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: '3rem'
                }}>
                    <div style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)' }}></div>
                    <h1 style={{ position: 'relative', color: 'white', fontSize: '3rem', fontFamily: 'var(--font-title)', fontWeight: 'bold', zIndex: 2, letterSpacing: '1px' }}>
                        Contacto
                    </h1>
                </div>
            ) : (
                <div style={{ padding: '4rem 2rem', textAlign: 'center', backgroundColor: config.primary_color || '#3b82f6', color: 'white', marginBottom: '3rem' }}>
                    <h1 style={{ fontSize: '2.5rem', fontFamily: 'var(--font-title)', fontWeight: 'bold' }}>Contactanos</h1>
                </div>
            )}

            {/* Content Area */}
            <div style={{ maxWidth: '1000px', margin: '0 auto', padding: '0 2rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '3rem' }}>
                
                {/* Left: Info */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                    <div>
                        <h2 style={{ fontSize: '1.5rem', fontFamily: 'var(--font-title)', fontWeight: 'bold', marginBottom: '1rem', color: '#1f2937' }}>
                            Comunicate con Nosotros
                        </h2>
                        <p style={{ color: '#6b7280', lineHeight: 1.6, fontSize: '1rem' }}>
                            {data.description || 'Estamos para ayudarte con tus compras. Escribinos o llamanos y te responderemos lo antes posible.'}
                        </p>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                        {data.phone && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                <div style={{ width: '48px', height: '48px', backgroundColor: '#f3f4f6', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: config.primary_color || '#3b82f6' }}>
                                    <Phone size={24} />
                                </div>
                                <div>
                                    <p style={{ margin: 0, fontSize: '12px', fontWeight: 'bold', color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '1px' }}>Teléfono / WhatsApp</p>
                                    <p style={{ margin: 0, fontSize: '1.1rem', fontWeight: 'bold', color: '#374151' }}>{data.phone}</p>
                                </div>
                            </div>
                        )}

                        {data.email && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                <div style={{ width: '48px', height: '48px', backgroundColor: '#f3f4f6', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: config.primary_color || '#3b82f6' }}>
                                    <Mail size={24} />
                                </div>
                                <div>
                                    <p style={{ margin: 0, fontSize: '12px', fontWeight: 'bold', color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '1px' }}>Correo Electrónico</p>
                                    <a href={`mailto:${data.email}`} style={{ margin: 0, fontSize: '1.1rem', fontWeight: 'bold', color: '#374151', textDecoration: 'none' }}>{data.email}</a>
                                </div>
                            </div>
                        )}

                        {data.address && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                <div style={{ width: '48px', height: '48px', backgroundColor: '#f3f4f6', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: config.primary_color || '#3b82f6' }}>
                                    <MapPin size={24} />
                                </div>
                                <div>
                                    <p style={{ margin: 0, fontSize: '12px', fontWeight: 'bold', color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '1px' }}>Ubicación</p>
                                    <p style={{ margin: 0, fontSize: '1.1rem', fontWeight: 'bold', color: '#374151' }}>{data.address}</p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Right: Box Form / Action */}
                <div>
                    <div style={{
                        background: 'var(--bg-card)',
                        padding: 'var(--padding-card)',
                        borderRadius: 'var(--radius-card)',
                        border: 'var(--border-card)',
                        boxShadow: 'var(--shadow-card)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '1.5rem'
                    }}>
                        <h3 style={{ fontSize: '1.25rem', fontFamily: 'var(--font-title)', fontWeight: 'bold', color: '#1f2937', margin: 0 }}>
                            ¿Tenés dudas sobre tu pedido?
                        </h3>
                        <p style={{ fontSize: '0.9rem', color: '#6b7280', margin: 0, lineHeight: 1.5 }}>
                            Si ya realizaste una compra en nuestra tienda online, podés revisar el detalle del envío o escribirnos directamente por WhatsApp indicando tu número de operación.
                        </p>
                        
                        <div style={{ marginTop: '1rem' }}>
                            <Link 
                                to={`/tienda/${store_slug}`}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    padding: '16px',
                                    backgroundColor: config.primary_color || '#3b82f6',
                                    color: 'white',
                                    textDecoration: 'none',
                                    borderRadius: 'var(--radius-btn)',
                                    fontWeight: 'var(--btn-weight)' as any,
                                    textTransform: 'var(--btn-transform)' as any,
                                    boxShadow: 'var(--shadow-btn)'
                                }}
                            >
                                Volver al Catálogo
                                
                                <ArrowRight size={20} />
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Contact;
