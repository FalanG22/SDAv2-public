                                                    'bg-slate-50 text-slate-500 border-slate-200'
                                                }`}>
                                                    <ShieldCheck size={10} /> {c.ivacondition || 'CONSUMIDOR FINAL'}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-6">
                                            <div className="flex flex-col gap-1.5">
                                                <div className="flex items-center gap-2 text-[10px] font-bold text-slate-700">
                                                    <Mail size={12} className="text-slate-300" /> {c.email || '-'}
                                                </div>
                                                <div className="flex items-center gap-2 text-[10px] font-black text-slate-400 uppercase tracking-tighter">
                                                    <Phone size={11} className="text-slate-300" /> {c.phone || '-'}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-6 font-medium">
                                            <div className="flex flex-col gap-1">
                                                <span className="text-[11px] font-bold text-slate-600 flex items-center gap-2 uppercase tracking-tight">
                                                    <MapPin size={12} className="text-slate-300" /> {c.city || 'NO ESPECIFICADO'}
                                                </span>
                                                <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-5 opacity-60">{c.state || '-'}</span>
                                            </div>
                                        </td>
                                        <td className="px-8 py-6 text-right">
                                            <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-all duration-300 scale-95 group-hover:scale-100">
                                                <button onClick={() => setPreviewCustomer(c)} className="p-3 bg-white border border-slate-100 text-slate-400 hover:text-indigo-600 hover:border-indigo-100 rounded-2xl transition-all shadow-sm"><Eye size={18} /></button>
                                                <button onClick={() => handleOpenModal(c)} className="p-3 bg-white border border-slate-100 text-slate-400 hover:text-indigo-600 hover:border-indigo-100 rounded-2xl transition-all shadow-sm"><Edit size={18} /></button>
                                                <button onClick={() => handleDelete(c.id)} className="p-3 bg-white border border-slate-100 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-2xl transition-all shadow-sm"><Trash2 size={18} /></button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Intelligent Footer */}
                <div className="p-8 bg-slate-50/50 border-t border-slate-100 flex justify-between items-center">
                    <div className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em]">
                        Registros {customers.length} de {pagination.total} clientes activos
                    </div>
                    <div className="flex items-center gap-3">
                        <button 
                            disabled={pagination.page === 1}
                            onClick={() => setPagination(p => ({ ...p, page: p.page - 1 }))}
                            className="p-3 bg-white border border-slate-200 rounded-[1.25rem] text-slate-400 hover:text-indigo-600 hover:border-indigo-200 transition-all shadow-sm active:scale-95 disabled:opacity-20"
                        >
                            <ChevronLeft size={20} />
                        </button>
                        <div className="bg-white border border-slate-200 px-6 py-2.5 rounded-[1.25rem] shadow-inner text-xs font-black text-slate-700 ring-2 ring-slate-100 ring-offset-2">
                            {pagination.page} / {pagination.totalPages}
                        </div>
                        <button 
                            disabled={pagination.page === pagination.totalPages}
                            onClick={() => setPagination(p => ({ ...p, page: p.page + 1 }))}
                            className="p-3 bg-white border border-slate-200 rounded-[1.25rem] text-slate-400 hover:text-indigo-600 hover:border-indigo-200 transition-all shadow-sm active:scale-95 disabled:opacity-20"
                        >
                            <ChevronRight size={20} />
                        </button>
                    </div>
                </div>
            </div>

            {/* Strategic Registration Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center z-[500] p-4 animate-in fade-in duration-300">
                    <div className="bg-white w-full max-w-4xl rounded-[3.5rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 flex flex-col max-h-[90vh]">
                        {/* Modal Header Modern */}
                        <div className="p-10 border-b border-slate-50 flex justify-between items-center bg-slate-50/20 shrink-0">
                            <div className="flex items-center gap-6">
                                <div className="w-16 h-16 bg-slate-900 rounded-[1.5rem] flex items-center justify-center text-white shadow-xl shadow-slate-200 ring-4 ring-white">
                                    <User size={32} />
                                </div>
                                <div>
                                    <h2 className="text-3xl font-black text-slate-800 tracking-tight leading-none">{editingCustomer ? 'Perfil de Cliente' : 'Nuevo Cliente'}</h2>
                                    <p className="text-[10px] text-slate-400 font-black uppercase tracking-[0.2em] mt-2">Descriptor de parÃ¡metros comerciales y capacidad operativa</p>
                                </div>
                            </div>
                            <button onClick={() => setShowModal(false)} className="p-5 bg-white hover:bg-slate-50 rounded-[1.5rem] transition-all text-slate-300 hover:text-slate-800 shadow-sm border border-slate-100">
                                <X size={28} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-12 space-y-12 overflow-y-auto custom-scrollbar flex-1">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-12">
                                <div className="space-y-10 animate-in slide-in-from-left-4 duration-500">
                                    <h3 className="font-black text-indigo-600 uppercase text-[10px] tracking-[0.3em] flex items-center gap-4">
                                        <div className="h-[2px] w-12 bg-indigo-600"></div> IDENTIDAD CORE
                                    </h3>
                                    <div className="space-y-6">
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 flex items-center gap-2">RazÃ³n Social / DenominaciÃ³n *</label>
                                            <input required className="w-full p-5 bg-slate-50 border-2 border-transparent rounded-[1.5rem] focus:border-indigo-500 focus:bg-white outline-none font-black text-slate-800 transition-all shadow-inner text-lg tracking-tight uppercase" value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} />
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Nombre Comercial de FantasÃ­a</label>
                                            <input className="w-full p-4 bg-slate-50 border-2 border-transparent rounded-[1.25rem] focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-700 transition-all shadow-inner" value={formData.legalName} onChange={e => setFormData({ ...formData, legalName: e.target.value })} />
                                        </div>
                                        <div className="grid grid-cols-2 gap-6">
                                            <div className="space-y-2">
                                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">DNI / CUIT / CUIL</label>
                                                <input className="w-full p-4 bg-slate-50 border-2 border-transparent rounded-[1.25rem] focus:border-indigo-500 focus:bg-white outline-none font-mono font-black text-slate-800 transition-all shadow-inner tracking-widest" value={formData.taxId} onChange={e => setFormData({ ...formData, taxId: e.target.value })} placeholder="XX-XXXXXXXX-X" />
                                            </div>
                                            <div className="space-y-2">
                                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">CondiciÃ³n Fiscal</label>
                                                <select className="w-full p-4 bg-slate-50 border-2 border-transparent rounded-[1.25rem] focus:border-indigo-500 focus:bg-white outline-none font-black text-slate-800 transition-all shadow-inner appearance-none cursor-pointer" value={formData.ivacondition} onChange={e => setFormData({ ...formData, ivacondition: (e.target.value) })}>
                                                    <option>Responsable Inscripto</option>
                                                    <option>Monotributo</option>
                                                    <option>Exento</option>
                                                    <option>Consumidor Final</option>
                                                </select>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-10 animate-in slide-in-from-right-4 duration-500">
                                    <h3 className="font-black text-indigo-600 uppercase text-[10px] tracking-[0.3em] flex items-center gap-4">
                                        <div className="h-[2px] w-12 bg-indigo-600"></div> NODOS DE ENTREGA
                                    </h3>
                                    <div className="space-y-6">
                                        <div className="grid grid-cols-2 gap-6">
                                            <div className="space-y-2">
                                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Canal de Ventas Email</label>
                                                <input type="email" className="w-full p-4 bg-slate-50 border-2 border-transparent rounded-[1.25rem] focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-700 transition-all shadow-inner" value={formData.email} onChange={e => setFormData({ ...formData, email: e.target.value })} />
                                            </div>
                                            <div className="space-y-2">
                                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">TelÃ©fono Contacto</label>
                                                <input className="w-full p-4 bg-slate-50 border-2 border-transparent rounded-[1.25rem] focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-700 transition-all shadow-inner" value={formData.phone} onChange={e => setFormData({ ...formData, phone: e.target.value })} />
                                            </div>
                                        </div>
                                        <div className="space-y-2">
                                            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">LocalizaciÃ³n GeogrÃ¡fica / DirecciÃ³n</label>
                                            <input className="w-full p-5 bg-slate-50 border-2 border-transparent rounded-[1.5rem] focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-800 shadow-inner uppercase tracking-tight" value={formData.address} onChange={e => setFormData({ ...formData, address: e.target.value })} />
                                        </div>
                                        <div className="grid grid-cols-3 gap-4">
                                            <div className="space-y-2">
                                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Ciudad</label>
                                                <input className="w-full p-4 bg-slate-50 border-2 border-transparent rounded-[1.25rem] focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-700 transition-all shadow-inner uppercase" value={formData.city} onChange={e => setFormData({ ...formData, city: e.target.value })} />
                                            </div>
                                            <div className="space-y-2">
                                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Provincia</label>
                                                <input className="w-full p-4 bg-slate-50 border-2 border-transparent rounded-[1.25rem] focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-700 transition-all shadow-inner uppercase" value={formData.state} onChange={e => setFormData({ ...formData, state: e.target.value })} />
                                            </div>
                                            <div className="space-y-2">
                                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">C.P.</label>
                                                <input className="w-full p-4 bg-slate-50 border-2 border-transparent rounded-[1.25rem] focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-700 transition-all shadow-inner uppercase" value={formData.zipCode} onChange={e => setFormData({ ...formData, zipCode: e.target.value })} />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-4">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Observaciones EstratÃ©gicas / Notas AuditorÃ­a</label>
                                <textarea rows={2} className="w-full p-8 bg-slate-50 border-2 border-transparent rounded-[2.5rem] focus:border-indigo-500 focus:bg-white outline-none font-bold text-slate-800 transition-all shadow-inner resize-none min-h-[120px]" placeholder="Registro documental de comportamientos, calidad o pactos comerciales..." value={formData.notes} onChange={e => setFormData({ ...formData, notes: (e.target.value) })} />
                            </div>

                            {/* Final Save Action Area */}
                            <div className="pt-10 shrink-0 sticky bottom-0 bg-white/80 backdrop-blur-sm -mx-10 px-10 pb-4">
                                <button
                                    type="submit"
                                    className="w-full py-6 bg-indigo-600 text-white rounded-[2rem] font-black shadow-2xl shadow-indigo-100 hover:bg-indigo-700 active:scale-[0.98] transition-all text-sm tracking-[0.2em] uppercase"
                                >
                                    FIRMADO: CERTIFICAR DATOS DEL CLIENTE
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Premium Preview Visor */}
            {previewCustomer && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center z-[500] p-4 animate-in fade-in duration-300" onClick={() => setPreviewCustomer(null)}>
                    <div className="bg-white w-full max-w-xl rounded-[4rem] shadow-2xl overflow-hidden animate-in slide-in-from-bottom-10 duration-500" onClick={e => e.stopPropagation()}>
                        <div className="p-12 bg-slate-900 text-white relative flex flex-col items-center text-center overflow-hidden">
                            <div className="absolute top-0 right-0 p-8 opacity-5 scale-150 rotate-12">
                                <User size={200} />
                            </div>
                            <div className="w-24 h-24 bg-white rounded-[2.5rem] flex items-center justify-center mb-8 shadow-2xl relative z-10 text-slate-900 border-4 border-slate-800">
                                <User size={48} />
                            </div>
                            <h2 className="text-3xl font-black uppercase tracking-tight relative z-10 leading-none uppercase">{previewCustomer.name}</h2>
                            <div className="flex gap-4 mt-4 relative z-10">
                                <span className="text-indigo-400 text-[10px] font-black tracking-[0.3em] uppercase bg-white/5 px-4 py-1.5 rounded-full border border-white/5">{previewCustomer.taxid || 'S/D FISCAL'}</span>
                                <span className="bg-emerald-500 text-white text-[9px] font-black px-3 py-1.5 rounded-full uppercase tracking-widest flex items-center gap-1.5 shadow-lg shadow-emerald-500/20"><CheckCircle2 size={10} /> ACTIVO</span>
                            </div>
                        </div>

                        <div className="p-12 space-y-10">
                            <div className="grid grid-cols-2 gap-10 pb-10 border-b border-slate-50">
                                <div className="space-y-1">
                                    <span className="text-[10px] font-black text-slate-300 uppercase tracking-widest block mb-2">Estatus Fiscal</span>
                                    <div className="flex items-center gap-2 text-slate-800 font-black text-xs uppercase bg-indigo-50 px-3 py-1 rounded-lg border border-indigo-100 w-fit shadow-sm">
                                        <ShieldCheck size={14} className="text-indigo-500" /> {previewCustomer.ivacondition || 'S/D'}
                                    </div>
                                </div>
                                <div className="space-y-1 text-right">
                                    <span className="text-[10px] font-black text-slate-300 uppercase tracking-widest block mb-2">LocalizaciÃ³n Hub</span>
                                    <div className="flex items-center gap-2 text-slate-800 font-black text-xs uppercase justify-end">
                                        <MapPin size={14} className="text-indigo-500" /> {previewCustomer.city || 'LOCAL'}
                                    </div>
                                </div>
                            </div>
                            
                            <div className="space-y-8">
                                <div className="flex items-start gap-5 group">
                                    <div className="w-12 h-12 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-400 group-hover:text-indigo-600 group-hover:bg-indigo-50 transition-all"><Mail size={20} /></div>
                                    <div>
                                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">Estructura Digital</span>
                                        <span className="text-slate-800 font-bold text-sm tracking-tight block">{previewCustomer.email || 'Canal no asignado'}</span>
                                    </div>
                                </div>
                                <div className="flex items-start gap-5 group">
                                    <div className="w-12 h-12 bg-slate-50 rounded-2xl flex items-center justify-center text-slate-400 group-hover:text-indigo-600 group-hover:bg-indigo-50 transition-all"><MapPin size={20} /></div>
                                    <div>
                                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">DirecciÃ³n de Remesa / Entrega</span>
                                        <span className="text-slate-800 font-bold text-sm block leading-tight uppercase">{previewCustomer.address || 'Domicilio pendiente'}</span>
                                        <span className="text-[10px] font-black text-slate-400 block uppercase tracking-widest mt-2">{previewCustomer.state || 'ESTADO FEDERAL'}</span>
                                    </div>
                                </div>
                            </div>

                            {previewCustomer.notes && (
                                <div className="p-8 bg-slate-50 rounded-[2.5rem] border border-slate-100 relative overflow-hidden group">
                                     <div className="absolute top-0 left-0 w-1.5 h-full bg-indigo-500 group-hover:bg-indigo-600 transition-all"></div>
                                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2 mb-4">
                                        <FileText size={14} className="text-indigo-500" /> Notas Internas de AuditorÃ­a
                                    </span>
                                    <p className="text-slate-600 text-sm font-bold leading-relaxed italic">"{previewCustomer.notes}"</p>
                                </div>
                            )}

                            <div className="pt-4">
                                <button onClick={() => setPreviewCustomer(null)} className="w-full py-5 bg-slate-900 text-white rounded-[2rem] font-black text-xs uppercase tracking-[0.3em] hover:bg-black transition-all shadow-2xl shadow-slate-200 active:scale-[0.98]">
                                    CERRAR EXPEDIENTE
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CustomerABM;
