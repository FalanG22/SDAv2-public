import React, { useState } from 'react';
import { connectAccount } from '../../services/socialApi';
import { X, CheckCircle, Facebook, Instagram, AlertCircle, Key, Link as LinkIcon, BookOpen } from 'lucide-react';

interface Props {
  onClose: () => void;
}

const MetaLinkModal: React.FC<Props> = ({ onClose }) => {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [method, setMethod] = useState<'oauth' | 'manual'>('oauth');
  const [manualToken, setManualToken] = useState('');
  const [pageId, setPageId] = useState('');
  const [accountName, setAccountName] = useState('');
  const [verifiedAccount, setVerifiedAccount] = useState<any>(null);

  const handleVerifyAndConnect = async () => {
      setLoading(true);
      // Simulate fetching profile from Meta Graph API
      setTimeout(async () => {
          const simulatedProfile = {
              name: method === 'manual' ? (accountName || 'Cuenta Manual') : 'SendaSoft - Instagram Business',
              image: method === 'manual' ? null : 'https://api.dicebear.com/7.x/avataaars/svg?seed=Instagram',
              page_id: method === 'manual' ? pageId : 'IG_PAGE_12345'
          };
          
          try {
              await connectAccount({
                  platform: 'instagram',
                  account_type: 'business',
                  page_id: simulatedProfile.page_id,
                  access_token: method === 'manual' ? manualToken : 'oauth_token_abc',
                  account_name: simulatedProfile.name,
                  account_image_url: simulatedProfile.image
              });
              setVerifiedAccount(simulatedProfile);
              setStep(2);
          } catch(e) {
              alert('Error al conectar con meta');
          }
          setLoading(false);
      }, 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900 bg-opacity-75 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl overflow-hidden relative flex flex-col max-h-[90vh]">
        <div className="flex justify-between items-center px-6 py-4 bg-gray-50 border-b border-gray-100 shrink-0">
            <h2 className="text-xl font-bold flex items-center text-slate-800 tracking-tight">
                <Facebook className="w-6 h-6 mr-3 text-blue-600" /> Configuración Meta Business
            </h2>
            <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 rounded-full hover:bg-white transition-all">
                <X className="w-5 h-5"/>
            </button>
        </div>

        <div className="p-0 overflow-y-auto flex-1 bg-white">
            {step === 1 ? (
                <div className="p-8">
                    <div className="flex bg-slate-100 p-1 rounded-xl mb-8">
                        <button 
                            className={`flex-1 py-2 font-bold text-sm tracking-wide rounded-lg transition-all ${method === 'oauth' ? 'bg-white shadow text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
                            onClick={() => setMethod('oauth')}
                        >
                            Conexión Rápida (OAuth)
                        </button>
                        <button 
                            className={`flex-1 py-2 font-bold text-sm tracking-wide rounded-lg transition-all ${method === 'manual' ? 'bg-white shadow text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}
                            onClick={() => setMethod('manual')}
                        >
                            Ingreso Manual (Avanzado)
                        </button>
                    </div>

                    {method === 'oauth' ? (
                         <div className="text-center animate-in fade-in slide-in-from-bottom-4">
                             <div className="flex justify-center mb-6 space-x-4">
                                  <div className="w-20 h-20 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center shadow-lg transform -rotate-6">
                                      <Facebook className="w-10 h-10" />
                                  </div>
                                  <div className="w-20 h-20 bg-purple-50 text-purple-600 rounded-2xl flex items-center justify-center shadow-lg transform rotate-6 border border-purple-100">
                                      <Instagram className="w-10 h-10" />
                                  </div>
                             </div>
                             
                             <h3 className="text-2xl font-bold text-slate-800 mb-3 tracking-tight">Autorización Automática</h3>
                             <p className="text-slate-500 mb-8 text-sm leading-relaxed max-w-md mx-auto">
                                 SendaSoft solicitará permisos para leer métricas y crear publicaciones automáticamente. Tus credenciales reales nunca son reveladas; usamos un token temporal de Facebook.
                             </p>

                             <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 mb-8 flex items-start text-left max-w-lg mx-auto shadow-inner">
                                 <AlertCircle className="w-6 h-6 text-amber-500 mt-0.5 mr-3 flex-shrink-0" />
                                 <div>
                                    <h4 className="font-bold text-amber-800 text-sm mb-1">Requisitos Previos Indispensables</h4>
                                    <ul className="text-sm text-amber-700 list-disc list-inside space-y-1">
                                        <li>Cuenta de Instagram categorizada como <span className="font-bold">Empresa</span> o <span className="font-bold">Creador</span>.</li>
                                        <li>La cuenta de Instagram debe estar <span className="font-bold">vinculada</span> a una FanPage de Facebook.</li>
                                        <li>Eres administrador de la FanPage.</li>
                                    </ul>
                                 </div>
                             </div>

                             <button 
                                 onClick={handleVerifyAndConnect} 
                                 disabled={loading}
                                 className="w-full max-w-md mx-auto bg-blue-600 hover:bg-blue-700 text-white rounded-xl py-4 font-bold shadow-xl shadow-blue-600/20 transition-all flex justify-center items-center text-lg active:scale-95"
                             >
                                 {loading ? 'Conectando...' : 'Autorizar con Facebook'}
                             </button>
                         </div>
                    ) : (
                         <div className="animate-in fade-in slide-in-from-bottom-4 text-left">
                            <h3 className="text-xl font-bold text-slate-800 mb-2 flex items-center"><Key className="w-5 h-5 mr-2 text-slate-400" /> Credenciales Manuales</h3>
                            <p className="text-sm text-slate-500 mb-6">Inserta el token prolongado generado desde la consola de desarrolladores de Meta.</p>
                            
                            <div className="space-y-4 max-w-lg">
                                <div className="space-y-1">
                                    <label className="text-xs font-bold text-slate-400 uppercase tracking-widest ml-1">Nombre de la Cuenta</label>
                                    <input 
                                       type="text" 
                                       value={accountName}
                                       onChange={(e) => setAccountName(e.target.value)}
                                       className="w-full p-3 bg-slate-50 border border-slate-200 focus:border-blue-500 rounded-xl outline-none transition-all font-bold text-sm" 
                                       placeholder="Ej: Instagram SendaSoft"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-xs font-bold text-slate-400 uppercase tracking-widest ml-1">Page ID / Instagram User ID</label>
                                    <input 
                                       type="text" 
                                       value={pageId}
                                       onChange={(e) => setPageId(e.target.value)}
                                       className="w-full p-3 bg-slate-50 border border-slate-200 focus:border-blue-500 rounded-xl outline-none transition-all font-mono text-sm" 
                                       placeholder="Ej: 17841400000000000"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-xs font-bold text-slate-400 uppercase tracking-widest ml-1">Access Token de Larga Duración</label>
                                    <textarea 
                                       rows={3}
                                       value={manualToken}
                                       onChange={(e) => setManualToken(e.target.value)}
                                       className="w-full p-3 bg-slate-50 border border-slate-200 focus:border-blue-500 rounded-xl outline-none transition-all font-mono text-xs break-all" 
                                       placeholder="EAAOabcdefghijklmnop..."
                                    />
                                </div>

                                <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 flex gap-3 text-blue-800 mt-2">
                                    <BookOpen className="w-5 h-5 shrink-0" />
                                    <div className="text-xs">
                                        <p className="font-bold mb-1">¿Dónde obtengo esto?</p>
                                        <p className="opacity-90 leading-tight">1. Ingresa a `developers.facebook.com`.<br/>2. Crea una app tipo "Negocios".<br/>3. Usa la herramienta Graph API Explorer.<br/>4. Otorga permisos `instagram_basic`, `pages_show_list`.</p>
                                    </div>
                                </div>

                                <button 
                                    onClick={handleVerifyAndConnect} 
                                    disabled={loading || !pageId || !manualToken}
                                    className="w-full bg-slate-800 hover:bg-slate-900 text-white rounded-xl py-3 font-bold shadow-lg transition-all flex justify-center items-center mt-6 active:scale-95 disabled:opacity-50"
                                >
                                    {loading ? 'Verificando...' : 'Vincular Credenciales'}
                                </button>
                            </div>
                         </div>
                    )}
                </div>
            ) : (
                <div className="text-center py-12 px-8 animate-in zoom-in-95">
                    <div className="mx-auto w-24 h-24 relative mb-6">
                        <div className="absolute inset-0 bg-green-100 rounded-full animate-ping opacity-20" />
                        <div className="relative w-24 h-24 bg-green-100 rounded-full flex items-center justify-center shadow-inner overflow-hidden border-4 border-white">
                            {verifiedAccount?.image ? (
                                <img src={verifiedAccount.image} className="w-full h-full object-cover" />
                            ) : (
                                <CheckCircle className="w-12 h-12 text-green-500" />
                            )}
                        </div>
                    </div>
                    
                    <h3 className="text-3xl font-bold text-slate-800 mb-1 tracking-tight">¡Enlace Exitoso!</h3>
                    <p className="font-bold text-blue-600 mb-2">{verifiedAccount?.name}</p>
                    <p className="text-xs font-mono text-slate-400 mb-8 tracking-tighter">ID: {verifiedAccount?.page_id}</p>
                    
                    <p className="text-slate-500 mb-10 max-w-sm mx-auto text-sm leading-relaxed font-medium">
                        SendaSoft ahora tiene acceso seguro para crear publicaciones dinámicas vinculadas a tu stock en tiempo real.
                    </p>
                    
                    <button 
                        onClick={onClose} 
                        className="max-w-xs mx-auto w-full bg-slate-900 hover:bg-black text-white rounded-xl py-4 font-bold shadow-xl transition-all active:scale-95 text-lg"
                    >
                        Comenzar a Vender
                    </button>
                </div>
            )}
        </div>
      </div>
    </div>
  );
};

export default MetaLinkModal;

