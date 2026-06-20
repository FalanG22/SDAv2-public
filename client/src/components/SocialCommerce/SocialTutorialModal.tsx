import React, { useState } from 'react';
import { X, ChevronRight, ChevronLeft, CheckCircle2, Monitor, Smartphone, Globe, ShieldCheck } from 'lucide-react';

interface Props {
  onClose: () => void;
}

const steps = [
  {
    title: "Cambiar a Cuenta Profesional",
    icon: <Smartphone className="w-8 h-8 text-pink-500" />,
    description: "Instagram solo permite publicaciones automáticas desde cuentas de 'Empresa' o 'Creador'.",
    instructions: [
      "Abre la app de Instagram en tu móvil.",
      "Ve a tu perfil y toca el menú de las tres líneas.",
      "Entra en 'Configuración y privacidad'.",
      "Busca 'Tipo de cuenta y herramientas'.",
      "Selecciona 'Cambiar a cuenta profesional' y elige 'Empresa'."
    ],
    image: "/instagram_business_switch_step.png"
  },
  {
    title: "Vincular con Facebook Page",
    icon: <Globe className="w-8 h-8 text-blue-600" />,
    description: "Para que SendaSoft pueda publicar, tu Instagram debe estar 'casado' con una página de Facebook.",
    instructions: [
      "En tu perfil de Instagram, toca 'Editar perfil'.",
      "Busca la sección 'Información pública de la empresa'.",
      "Toca en 'Página' y selecciona una FanPage existente o crea una nueva.",
      "Asegúrate de ser Administrador de esa página."
    ],
    image: "/meta_business_suite_connect.png"
  },
  {
    title: "Meta Business Suite",
    icon: <Monitor className="w-8 h-8 text-indigo-500" />,
    description: "Verifica que ambas cuentas aparezcan en el centro de control de Meta.",
    instructions: [
      "Ve a business.facebook.com desde tu computadora.",
      "Entra en 'Configuración' -> 'Cuentas' -> 'Cuentas de Instagram'.",
      "Si no aparece, dale a 'Añadir' e inicia sesión.",
      "Esto habilita la API oficial que usa este programa."
    ],
    image: "/meta_business_suite_connect.png"
  },
  {
    title: "Autorización Final",
    icon: <ShieldCheck className="w-8 h-8 text-green-500" />,
    description: "El último paso es darle permiso a SendaSoft desde este panel.",
    instructions: [
      "Vuelve al Tablero Social de SendaSoft.",
      "Haz clic en 'Conectar Meta'.",
      "Selecciona 'Autorizar con Facebook'.",
      "Se abrirá una ventana oficial de Meta donde deberás seleccionar tu página y confirmar permisos."
    ],
    status: "ready"
  }
];

const SocialTutorialModal: React.FC<Props> = ({ onClose }) => {
  const [activeStep, setActiveStep] = useState(0);

  const next = () => activeStep < steps.length - 1 && setActiveStep(activeStep + 1);
  const prev = () => activeStep > 0 && setActiveStep(activeStep - 1);

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/95 backdrop-blur-sm p-4">
      <div className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col md:flex-row h-full max-h-[700px] animate-in zoom-in-95">
        
        {/* Left Side: Story Progress & Content */}
        <div className="flex-1 p-8 md:p-12 flex flex-col">
          <div className="flex gap-2 mb-8">
            {steps.map((_, i) => (
              <div 
                key={i} 
                className={`h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden relative`}
              >
                <div 
                  className={`absolute inset-0 bg-blue-600 transition-all duration-500 ${i <= activeStep ? 'w-full' : 'w-0'}`}
                />
              </div>
            ))}
          </div>

          <div className="flex-1 animate-in fade-in slide-in-from-right-4 duration-500" key={activeStep}>
            <div className="flex items-center gap-4 mb-6">
              <div className="w-16 h-16 rounded-2xl bg-slate-50 flex items-center justify-center shadow-inner">
                {steps[activeStep].icon}
              </div>
              <div>
                <span className="text-[10px] font-bold text-blue-600 uppercase tracking-[0.2em]">Paso {activeStep + 1} de {steps.length}</span>
                <h2 className="text-3xl font-bold text-slate-800 tracking-tight">{steps[activeStep].title}</h2>
              </div>
            </div>

            <p className="text-slate-500 text-lg font-medium leading-relaxed mb-8">
              {steps[activeStep].description}
            </p>

            <ul className="space-y-4">
              {steps[activeStep].instructions.map((ins, i) => (
                <li key={i} className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
                    {i + 1}
                  </div>
                  <span className="text-slate-700 font-bold text-sm leading-tight">{ins}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex justify-between items-center pt-8 border-t border-slate-100 mt-8">
             <button 
               onClick={prev} 
               disabled={activeStep === 0}
               className="flex items-center text-slate-400 hover:text-slate-800 disabled:opacity-0 transition font-bold text-sm"
             >
               <ChevronLeft className="mr-1" /> Anterior
             </button>

             <div className="flex gap-4">
               {activeStep === steps.length - 1 ? (
                 <button 
                   onClick={onClose}
                   className="px-8 py-4 bg-slate-900 text-white rounded-2xl font-bold hover:bg-black transition active:scale-95 flex items-center"
                 >
                   <CheckCircle2 className="mr-2 w-5 h-5" /> Entendido
                 </button>
               ) : (
                 <button 
                   onClick={next}
                   className="px-10 py-4 bg-blue-600 text-white rounded-2xl font-bold shadow-xl shadow-blue-600/20 hover:bg-blue-700 transition active:scale-95 flex items-center"
                 >
                   Siguiente <ChevronRight className="ml-2 w-5 h-5" />
                 </button>
               )}
             </div>
          </div>
        </div>

        {/* Right Side: Visual Context */}
        <div className="hidden md:block w-[40%] bg-slate-50 relative overflow-hidden">
           <button onClick={onClose} className="absolute top-6 right-6 z-20 p-2 bg-white/80 backdrop-blur rounded-full shadow-lg hover:bg-white text-slate-500 transition">
             <X className="w-5 h-5" />
           </button>
           
           <div className="absolute inset-0 flex items-center justify-center p-8 bg-gradient-to-br from-blue-50 to-pink-50">
             {steps[activeStep].image ? (
               <div className="relative w-full aspect-[9/16] max-h-[90%] rounded-[2rem] border-[8px] border-slate-900 shadow-2xl overflow-hidden bg-slate-800">
                  <img src={steps[activeStep].image} className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/20 to-transparent" />
               </div>
             ) : (
               <div className="text-center p-12">
                  <div className="w-24 h-24 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-6">
                    <CheckCircle2 className="w-12 h-12 text-blue-600" />
                  </div>
                  <h4 className="text-xl font-bold text-slate-800 mb-2">¡Todo listo!</h4>
                  <p className="text-slate-400 text-sm font-bold">Ya puedes conectar tu cuenta con total seguridad.</p>
               </div>
             )}
           </div>
        </div>

      </div>
    </div>
  );
};

export default SocialTutorialModal;

