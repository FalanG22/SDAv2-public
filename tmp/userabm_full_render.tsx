
>         return () => clearTimeout(timeoutId);
      }, [fetchUsers]);
  
      const handleOpenModal = (user: any = null) => {
          if (user) {
              setEditingUser(user);
              setFormData({
                  username: user.username,
                  password: '',
                  role: user.role,
                  realName: user.realname,
                  empresa_id: user.empresa_id?.toString() || '',
                  salespersonid: user.salespersonid?.toString() || '',
                  roleid: user.roleid?.toString() || '',
                  pointsofsale_id: user.pointsofsale_id?.toString() || '',
                  default_caja_id: user.default_caja_id?.toString() || ''
              });
          } else {
              setEditingUser(null);
              const storedUser = localStorage.getItem('user');
              let defaultEmpresa = '';
              if (storedUser) {
                  const userObj = JSON.parse(storedUser);
                  if (userObj.role === 'SUPERADMIN') {
                      defaultEmpresa = '';
                  } else {
                      defaultEmpresa = userObj.empresa_id?.toString() || '';
                  }
              }
              setFormData({
                  username: '',
                  password: '',
                  role: 'USER_EMPRESA',
                  realName: '',
                  empresa_id: defaultEmpresa,
                  salespersonid: '',
                  roleid: '',
                  pointsofsale_id: '',
                  default_caja_id: ''
              });
          }
          setShowModal(true);
      };
  
      const handleSubmit = async (e: React.FormEvent) => {
          e.preventDefault();
          try {
              const payload = {
                  ...formData,
                  empresa_id: formData.empresa_id ? parseInt(formData.empresa_id) : null,
                  salespersonid: formData.salespersonid ? parseInt(formData.salespersonid) : null,
                  roleid: formData.roleid ? parseInt(formData.roleid) : null,
                  pointsofsale_id: formData.pointsofsale_id ? parseInt(formData.pointsofsale_id) : null,
                  default_caja_id: formData.default_caja_id ? parseInt(formData.default_caja_id) : null
              };
              if (editingUser) await api.put(`/users/${editingUser.id}`, payload);
              else await api.post('/users', payload);
              fetchUsers();
              setShowModal(false);
          } catch (err: any) {
              alert(err.response?.data?.error || 'Error al guardar usuario');
          }
      };
  
      const handleDelete = async (id: number) => {
          if (window.confirm('Â¿Eliminar usuario?')) {
              try { await api.delete(`/users/${id}`); fetchUsers(); }
              catch (err) { alert('Error al eliminar'); }
          }
      };
  
      const getEmpresaName = (empresaId: number) => {
          const emp = empresas.find(e => e.id === empresaId);
          return emp?.name || 'Sin empresa';
      };
  
      const handlePreview = (user: any) => {
          setPreviewUser(user);
      };
  
>     return (
          <div className="space-y-6 animate-in fade-in duration-500 max-w-full">
              {/* Header */}
              <header className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div>
                      <h1 className="text-3xl font-black text-slate-800 flex items-center gap-3">
                          <Shield className="text-indigo-600" size={32} /> Central de Identidades
                      </h1>
                      <p className="text-slate-400 text-sm font-medium mt-1">Gobernanza de accesos, roles 
administrativos y perfiles corporativos</p>
                  </div>
                  
                  <div className="flex items-center gap-3">
                      <div className="relative group w-64">
                          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 
group-focus-within:text-indigo-500 transition-colors" size={18} />
                          <input
                              type="text"
                              placeholder="Buscar identidad..."
                              className="w-full pl-11 pr-4 py-3 bg-white border border-slate-200 rounded-2xl 
text-sm font-bold shadow-sm outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                              value={searchTerm}
                              onChange={e => { setSearchTerm(e.target.value); setPagination(p => ({ ...p, page: 
1 })); }}
                          />
                      </div>
                      <button
                          onClick={() => handleOpenModal()}
                          className="flex items-center gap-2 bg-indigo-600 text-white px-6 py-3 rounded-2xl 
font-bold shadow-lg shadow-indigo-100 hover:bg-indigo-700 active:scale-95 transition-all whitespace-nowrap"
                      >
                          <Plus size={20} /> NUEVO USUARIO
                      </button>
                  </div>
              </header>
  
              {/* Grid Layout */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                  {loading ? (
                      Array(8).fill(0).map((_, i) => (
                          <div key={i} className="bg-white p-6 rounded-[2.5rem] border border-slate-100 h-64 
animate-pulse"></div>
                      ))
                  ) : users.length === 0 ? (
                      <div className="col-span-full py-32 flex flex-col items-center justify-center bg-white 
rounded-[3rem] border-2 border-dashed border-slate-100 text-center">
                          <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center 
text-slate-200 mb-6 shadow-inner">
                              <UserMinus size={40} />
                          </div>
                          <h3 className="text-xl font-black text-slate-800 uppercase tracking-tight">Sin 
Usuarios Registrados</h3>
                          <p className="text-slate-400 max-w-xs mt-2 text-sm font-medium italic">No se 
encontraron perfiles de usuario vinculados al entorno actual.</p>
                      </div>
                  ) : (
                      users.map(u => (
                          <div key={u.id} className="bg-white border border-slate-100 rounded-[2rem] p-6 
shadow-lg shadow-slate-200/30 hover:border-indigo-200 group transition-all relative overflow-hidden flex 
flex-col h-full">
                                 {/* Accidental light effect */}
                                 <div className="absolute top-0 right-0 p-8 opacity-[0.03] rotate-12 
group-hover:rotate-0 transition-transform duration-500">
                                    <Shield size={100} />
                                </div>
  
                                <div className="flex justify-between items-start mb-6 relative z-10 gap-2">
                                    <div className="w-12 h-12 bg-slate-50 rounded-[1rem] flex items-center 
justify-center text-slate-400 shadow-inner group-hover:text-indigo-600 transition-all duration-300 shrink-0">
                                        <Fingerprint size={24} />
                                    </div>
                                    <span className={`text-[8px] font-black px-3 py-1 rounded-full uppercase 
tracking-widest truncate ${
                                        u.role === 'SUPERADMIN' ? 'bg-purple-50 text-purple-600' : 
                                        u.role === 'Admin' ? 'bg-red-50 text-red-600' : 
                                        'bg-emerald-50 text-emerald-600'
                                    }`}>
                                        {u.role_name || u.role.toUpperCase()}
                                    </span>
                                </div>
  
                                <div className="mb-6 relative z-10 flex-1">
                                    <h3 className="text-xl font-black text-slate-800 truncate" 
title={u.realname || u.username}>{u.realname || u.username}</h3>
                                    <p className="text-slate-400 font-mono text-[9px] font-black uppercase 
tracking-widest mt-0.5">ID: {u.username}</p>
                                    
                                    <div className="mt-4 flex flex-col gap-2">
                                        {u.salesperson_name && (
                                            <div className="flex items-center gap-2 text-[9px] font-black 
text-blue-600 bg-blue-50/50 px-2.5 py-1 rounded-lg border border-blue-100/50 w-fit">
                                                <UserCheck size={12} /> Asesor: {u.salesperson_name}
                                            </div>
                                        )}
                                        {currentUserRole === 'SUPERADMIN' && (
                                            <div className="flex items-center gap-2 text-[9px] font-black 
text-slate-500 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-100 w-fit">
                                                <Building2 size={12} /> {u.empresa_name || 
getEmpresaName(u.empresa_id)}
                                            </div>
                                        )}
                                    </div>
                                </div>
  
                                <div className="flex items-center justify-center gap-2 pt-4 border-t 
border-slate-50 relative z-10">
                                    <button
                                        onClick={() => setPreviewUser(u)}
                                        className="flex-1 flex items-center justify-center gap-2 py-2.5 
bg-transparent text-slate-400 border border-slate-200 rounded-xl text-[9px] font-black uppercase 
tracking-widest hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50 transition-all shadow-sm"
                                    >
                                        <Eye size={14} /> Vista
                                    </button>
                                    <button
                                        onClick={() => handleOpenModal(u)}
                                        className="flex-1 flex items-center justify-center gap-2 py-2.5 
bg-transparent text-slate-400 border border-slate-200 rounded-xl text-[9px] font-black uppercase 
tracking-widest hover:text-indigo-600 hover:border-indigo-200 hover:bg-indigo-50 transition-all shadow-sm"
                                    >
                                        <Edit size={14} /> Editar
                                    </button>
                                    <button
                                        onClick={() => handleDelete(u.id)}
                                        className="p-2.5 text-slate-300 hover:text-red-500 hover:bg-red-50 
rounded-xl transition-all border border-slate-200 hover:border-red-100 shadow-sm shrink-0"
                                        title="Eliminar usuario"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </div>
                            </div>
                      ))
                  )}
              </div>
  
              {/* Pagination Cluster */}
              <div className="flex items-center justify-center mt-10 pb-10">
                  <div className="bg-white px-6 py-4 rounded-[2rem] shadow-xl shadow-slate-200/50 border 
border-slate-100 flex items-center gap-10">
                      <button 
                          disabled={pagination.page === 1}
                          onClick={() => setPagination(p => ({ ...p, page: p.page - 1 }))}
                          className="p-3 bg-slate-50 rounded-2xl text-slate-400 hover:bg-indigo-50 
hover:text-indigo-600 disabled:opacity-30 transition-all border border-transparent hover:border-indigo-100"
                      >
                          <ChevronLeft size={20} />
                      </button>
                      
                      <div className="flex flex-col items-center min-w-[120px]">
                          <span className="text-sm font-black text-slate-800">PÃ¡gina {pagination.page} de 
{pagination.totalPages}</span>
                          <span className="text-[9px] font-black text-slate-400 uppercase tracking-[0.3em] 
mt-0.5">{pagination.total} ENTIDADES TOTALES</span>
                      </div>
  
                      <button 
                          disabled={pagination.page === pagination.totalPages}
                          onClick={() => setPagination(p => ({ ...p, page: p.page + 1 }))}
                          className="p-3 bg-slate-50 rounded-2xl text-slate-400 hover:bg-indigo-50 
hover:text-indigo-600 disabled:opacity-30 transition-all border border-transparent hover:border-indigo-100"
                      >
                          <ChevronRight size={20} />
                      </button>
                  </div>
              </div>
  
                {/* Modal - Modern Standard */}
              {showModal && (
                  <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md flex items-center 
justify-center z-[500] p-4 sm:p-6 lg:p-12 animate-in fade-in duration-300 overflow-y-auto">
                      <div className="bg-white w-full max-w-5xl rounded-[2.5rem] shadow-2xl flex flex-col 
overflow-hidden animate-in zoom-in-95 duration-300 my-auto">
                          <div className="p-8 sm:p-10 border-b border-slate-100 flex justify-between 
items-center bg-slate-50/50 shrink-0">
                              <div className="flex items-center gap-6">
                                  <div className="hidden sm:flex w-16 h-16 bg-slate-900 rounded-[1.5rem] 
items-center justify-center text-white shadow-xl shadow-slate-200">
                                      <ShieldCheck size={32} />
                                  </div>
                                  <div>
                                      <h2 className="text-2xl sm:text-3xl font-black text-slate-800 
tracking-tight">{editingUser ? `Editar Perfil de ${editingUser.realname || editingUser.username}` : 'Alta de 
Identidad'}</h2>
                                      <p className="text-[10px] text-slate-500 font-black uppercase 
tracking-widest mt-1.5 opacity-80">Edita los accesos, roles y perfiles corporativos</p>
                                  </div>
                              </div>
                              <button
                                  onClick={() => setShowModal(false)}
                                  className="p-4 bg-white hover:bg-slate-50 rounded-2xl transition-all 
text-slate-400 hover:text-slate-800 shadow-sm border border-slate-100 hover:rotate-90 active:scale-90"
                              >
                                  <X size={24} />
                              </button>
                          </div>
  
                          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto custom-scrollbar 
bg-slate-50/20">
                              <div className="p-8 sm:p-12 space-y-12 max-w-4xl mx-auto">
                                  
                                  {/* Section 1: InformaciÃ³n Personal */}
                                  <section className="space-y-6">
                                      <h3 className="flex items-center gap-3 text-[11px] font-black 
text-indigo-600 uppercase tracking-[0.2em] pb-4 border-b border-slate-200">
                                          <User size={16} /> InformaciÃ³n Personal y Credenciales
                                      </h3>
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                          <div className="space-y-2">
                                              <label className="text-[10px] font-black text-slate-500 uppercase 
tracking-widest ml-1">Nombre Real / Visible</label>
                                              <input required className="w-full p-4 bg-white border-2 
border-slate-100 rounded-2xl text-sm font-bold focus:border-indigo-500 outline-none transition-all shadow-sm 
hover:border-slate-200" value={formData.realName} onChange={e => setFormData({ ...formData, realName: 
e.target.value })} placeholder="Ej: Juan PÃ©rez" />
                                          </div>
                                          <div className="space-y-2">
                                              <label className="text-[10px] font-black text-slate-500 uppercase 
tracking-widest ml-1">Username de Acceso</label>
                                              <input required className="w-full p-4 bg-white border-2 
border-slate-100 rounded-2xl text-sm font-bold focus:border-indigo-500 outline-none transition-all shadow-sm 
hover:border-slate-200" value={formData.username} onChange={e => setFormData({ ...formData, username: 
e.target.value })} placeholder="jperez" />
                                          </div>
                                          <div className="space-y-2 md:col-span-2 lg:col-span-1">
                                              <label className="text-[10px] font-black text-slate-500 uppercase 
tracking-widest ml-1">Credencial de Acceso {editingUser && '(Dejar vacÃo para no alterar)'}</label>
                                              <div className="relative">
                                                  <Key size={16} className="absolute left-4 top-1/2 
-translate-y-1/2 text-slate-300" />
                                                  <input type="password" required={!editingUser} 
className="w-full p-4 pl-12 bg-white border-2 border-slate-100 rounded-2xl text-sm font-bold 
focus:border-indigo-500 outline-none transition-all shadow-sm hover:border-slate-200" value={formData.password} 
onChange={e => setFormData({ ...formData, password: e.target.value })} placeholder="â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢" />
                                              </div>
                                          </div>
                                      </div>
                                  </section>
  
                                  {/* Section 2: Roles y Permisos */}
                                  <section className="space-y-6">
                                      <h3 className="flex items-center gap-3 text-[11px] font-black 
text-indigo-600 uppercase tracking-[0.2em] pb-4 border-b border-slate-200">
                                          <ShieldCheck size={16} /> Roles y Perfiles del Sistema
                                      </h3>
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                          <div className="space-y-2">
                                              <label className="text-[10px] font-black text-slate-500 uppercase 
tracking-widest ml-1">ClasificaciÃ³n Base de Perfil</label>
                                              <select className="w-full p-4 bg-white border-2 border-slate-100 
rounded-2xl text-sm font-black text-slate-700 focus:border-indigo-500 transition-all appearance-none 
cursor-pointer shadow-sm hover:border-slate-200" value={formData.role} onChange={e => setFormData({ 
...formData, role: e.target.value })}>
                                                  <option value="USER_EMPRESA">Usuario EstÃ¡ndar</option>
                                                  <option value="Admin">Administrador (Admin de 
Empresa)</option>
                                                  <option value="Manager">Manager Operativo</option>
                                                  <option value="Sales">Staff Comercial</option>
                                                  {currentUserRole === 'SUPERADMIN' && <option 
value="SUPERADMIN">SUPERADMIN (Global)</option>}
                                              </select>
                                          </div>
                                          <div className="space-y-2">
                                              <label className="text-[10px] font-black text-slate-500 uppercase 
tracking-widest ml-1">Plantilla de Permisos (Rol DinÃ¡mico)</label>
                                              <select className="w-full p-4 bg-white border-2 border-slate-100 
rounded-2xl text-sm font-black text-slate-700 focus:border-indigo-500 transition-all appearance-none 
cursor-pointer shadow-sm hover:border-slate-200" value={formData.roleid} onChange={e => setFormData({ 
...formData, roleid: e.target.value })}>
                                                  <option value="">Sin Plantilla EspecÃ­fica...</option>
                                                  {roles.map(r => <option key={r.id} 
value={r.id}>{r.name}</option>)}
                                              </select>
                                          </div>
                                      </div>
                                  </section>
  
                                  {/* Section 3: Equipos y Asignaciones Operativas */}
                                  <section className="space-y-6">
                                      <h3 className="flex items-center gap-3 text-[11px] font-black 
text-indigo-600 uppercase tracking-[0.2em] pb-4 border-b border-slate-200">
                                          <Building2 size={16} /> Equipos y Nodos Operativos
                                      </h3>
                                      
                                      {currentUserRole === 'SUPERADMIN' && (
                                          <div className="space-y-2 mb-8">
                                              <label className="text-[10px] font-black text-slate-500 uppercase 
tracking-widest ml-1">Tenencia / Empresa Asignada</label>
                                              <select className="w-full p-4 bg-white border-2 border-slate-100 
rounded-2xl text-sm font-black text-slate-700 focus:border-indigo-500 transition-all appearance-none 
cursor-pointer shadow-sm hover:border-slate-200" value={formData.empresa_id} onChange={e => setFormData({ 
...formData, empresa_id: e.target.value })} required={!editingUser}>
                                                  <option value="">SelecciÃ³n Obligatoria...</option>
                                                  {empresas.map(emp => <option key={emp.id} 
value={emp.id}>{emp.name}</option>)}
                                              </select>
                                          </div>
                                      )}
                                      
                                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 
bg-indigo-50/30 p-6 rounded-3xl border border-indigo-50">
                                          <div className="space-y-2">
                                              <label className="text-[10px] font-black text-slate-500 uppercase 
tracking-widest ml-1">Identidad de Vendedor</label>
                                              <select className="w-full p-4 bg-white border-2 border-slate-100 
rounded-2xl text-xs font-black text-slate-700 focus:border-indigo-500 transition-all appearance-none 
cursor-pointer shadow-sm" value={formData.salespersonid} onChange={e => setFormData({ ...formData, 
salespersonid: e.target.value })}>
                                                  <option value="">No Vincular...</option>
                                                  {salespersons.map(s => <option key={s.id} 
value={s.id}>{s.name}</option>)}
                                              </select>
                                          </div>
                                          <div className="space-y-2">
                                              <label className="text-[10px] font-black text-slate-500 uppercase 
tracking-widest ml-1">Sucursal Base (Punto de Venta)</label>
                                              <select className="w-full p-4 bg-white border-2 border-slate-100 
rounded-2xl text-xs font-black text-slate-700 focus:border-indigo-500 transition-all appearance-none 
cursor-pointer shadow-sm" value={formData.pointsofsale_id} onChange={e => setFormData({ ...formData, 
pointsofsale_id: e.target.value })}>
                                                  <option value="">Centro (Por Defecto)</option>
                                                  {sucursales.map((s:any) => <option key={s.id} 
value={s.id}>{s.name || `Pto Vta ${s.id}`}</option>)}
                                              </select>
                                          </div>
                                          <div className="space-y-2">
                                              <label className="text-[10px] font-black text-slate-500 uppercase 
tracking-widest ml-1">Caja por Defecto (TesorerÃa)</label>
                                              <select className="w-full p-4 bg-white border-2 border-slate-100 
rounded-2xl text-xs font-black text-slate-700 focus:border-indigo-500 transition-all appearance-none 
cursor-pointer shadow-sm" value={formData.default_caja_id} onChange={e => setFormData({ ...formData, 
default_caja_id: e.target.value })}>
                                                  <option value="">No Vincular...</option>
                                                  {cajas.map((c:any) => <option key={c.id} 
value={c.id}>{c.nombre}</option>)}
                                              </select>
                                          </div>
                                      </div>
                                  </section>
                              </div>
  
                              <div className="p-8 sm:p-10 bg-slate-50 border-t border-slate-100 shrink-0 sticky 
bottom-0 z-20">
                                  <button
                                      type="submit"
                                      className="w-full py-5 sm:py-6 bg-indigo-600 text-white rounded-[2rem] 
font-black shadow-2xl shadow-indigo-200 hover:bg-indigo-700 hover:-translate-y-1 active:translate-y-0 
transition-all text-sm tracking-[0.2em] uppercase"
                                  >
                                      GUARDAR CAMBIOS DE IDENTIDAD
                                  </button>
                              </div>
                          </form>
                      </div>
                  </div>
              )}
          </div>
      );
  };
  
  export default UserABM;


