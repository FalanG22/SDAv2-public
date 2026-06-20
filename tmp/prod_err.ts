
>     input_name?: string;
      input_sku?: string;
      unit?: string;
      cost?: number;
      child_recipeid?: number | null;
      child_recipe_name?: string;
      child_batch?: number;
      child_product_name?: string;
      child_product_sku?: string;
      input_type?: string;
      quantity: number | string;
      input_cost?: number;
  };
  
  interface RecipeLabor {
      id?: number;
      labor_id: number;
      labor_name?: string;
      labor_type?: 'Interno' | 'Externo';
      labor_unit_cost?: number;
      labor_cost_type?: 'hour' | 'unit';
>     input_name?: string;
      input_sku?: string;
      input_type?: string;
      product_sku?: string;
  }
  
  interface ProductionOrderItem {
      id: number;
      recipeid: number;
      recipe_name: string;
      product_name: string;
      product_sku: string;
      qty_requested: number;
      qty_produced: number | null;
      cost_estimated: number;
      cost_real: number | null;
  }
  
  interface ProductionOrder {
      id: number;
      recipeid?: number; // legacy
>             let inputName = data.input_name;
              
              // Si es PT y no tiene product_name, buscar en variants
              if (data.recipe_type === 'PT' && data.variantid && !productName) {
                  const vRes = await api.get(`/articles/${data.variantid}`);
                  productName = vRes.data?.name;
              }
>             // Si es SE y no tiene input_name, buscar en inputs
              if (data.recipe_type === 'SE' && data.input_id && !inputName) {
                  const iRes = await api.get(`/production/inputs/${data.input_id}`);
                  inputName = iRes.data?.name;
              }
              
              setRecipeForm({
                  id: data.id,
                  name: data.name,
                  variantid: data.variantid,
                  input_id: data.input_id,
                  product_name: productName,
>                 input_name: inputName,
                  qty_produced: data.qty_produced,
                  notes: data.notes,
                  recipe_type: data.recipe_type,
                  items: data.items || [],
                  labor: data.labor || []
              });
              console.log('>>> Recipe form set:', {
                  variantid: data.variantid,
                  input_id: data.input_id,
                  productName,
                  inputName,
                  laborCount: data.labor?.length
              });
              setRecipeSearch('');
              setComponentSearch('');
              setLaborSearch('');
              setVariants([]);
              fetchData(); // Cargar operaciones de mano de obra
              setIsRecipeModalOpen(true);
              console.log('>>> modal should open now');
>                         input_name: m.name,
                          unit_cost: m.cost,
                          quantity: m.qty,
                          status: 'consumed',
                          input_type: m.isSemielaborado ? 'SE' : 'MP'
                      }));
                      setOrderRequirements(mappedMaterials);
                      const mappedLabor = (r.data.labor || []).map((l: any) => ({
                          ...l,
                          labor_name: l.name,
                          labor_type: l.type,
                          scaled_cost: l.total_cost,
                          scaled_quantity: l.total_qty,
                          sector_name: l.provider_name || 'Interno'
                      }));
                      setOrderLabor(mappedLabor);
                  })
                  .catch(() => { setOrderRequirements([]); setOrderLabor([]); });
              loadLabor = Promise.resolve();
          } else {
              loadResv = api.get(`/production/orders/${order.id}/reservations`)
>                                                             <p className="text-[10px] font-black 
text-slate-700 tracking-tight truncate uppercase leading-tight">{r.product_name || r.input_name || 'Sin 
vincular'}</p>
                                                              <p className="text-[8px] font-bold text-slate-400 
uppercase tracking-widest">{r.product_sku || r.input_sku || 'Sin referencia SKU'}</p>
                                                          </div>
                                                      </div>
  
                                                      {/* Cost + Batch */}
                                                      <div className="flex items-end justify-between">
                                                          <div>
                                                              <p className="text-[8px] font-black 
text-slate-400 uppercase tracking-[0.15em] mb-0.5">Costo Unit.</p>
                                                              <div className="flex items-baseline gap-0.5">
                                                                  <span className="text-xl font-black 
text-slate-900 tracking-tighter leading-none">{fmtCost(r.cost_per_unit).split(',')[0]}</span>
                                                                  <span className="text-[10px] font-black 
text-slate-400">,{fmtCost(r.cost_per_unit).split(',')[1]}</span>
                                                              </div>
                                                          </div>
                                                          <div className="text-right">
                                                              <p className="text-[8px] font-black 
text-slate-400 uppercase tracking-widest mb-0.5">Lote</p>
                                                              <div className="flex items-center gap-1 
justify-end">
                                                                  <span className="text-[11px] font-black 
text-slate-700">{r.qty_produced}</span>
                                                                  <span className="text-[8px] font-black 
text-slate-400 uppercase">unid.</span>
                                                              </div>
                                                          </div>
>                                                         <button key={mp.id} onClick={() => { setRecipeForm({ 
...recipeForm, items: [...(recipeForm.items || []), { inputid: mp.id, quantity: 1, unit: mp.unit, input_name: 
mp.name, cost: mp.cost || 0 }] }); setComponentSearch(''); }} className="w-full p-3 flex items-center 
justify-between hover:bg-slate-50 transition-colors">
                                                              <span className="text-[11px] font-black 
text-slate-700 uppercase">{mp.name}</span>
                                                              <span className="text-[8px] font-black bg-blue-50 
text-blue-600 px-2 py-1 rounded-md">Material</span>
                                                          </button>
                                                      ))}
                                                  </div>
                                              )}
                                          </div>
                                          <div className="max-h-60 overflow-y-auto">
                                              <table className="w-full border-collapse">
                                                  <tbody className="divide-y divide-slate-100 bg-white">
                                                      {(recipeForm.items || []).map((it, idx) => (
                                                          <tr key={idx} className="group/row">
>                                                             <td className="p-4"><span className="text-[12px] 
font-black text-slate-800 uppercase">{it.input_name || it.child_recipe_name}</span></td>
                                                              <td className="p-4 w-32"><input type="number" 
step="0.001" className="w-full bg-slate-50 border border-slate-100 rounded-lg px-2 py-1 text-xs font-black 
text-center" value={it.quantity || ''} onChange={e => { const items = [...(recipeForm.items || [])]; 
items[idx].quantity = e.target.value; setRecipeForm({ ...recipeForm, items }); }} /></td>
                                                              <td className="p-4 w-12"><button onClick={() => { 
const items = [...(recipeForm.items || [])]; items.splice(idx, 1); setRecipeForm({ ...recipeForm, items }); }} 
className="text-slate-300 hover:text-red-500"><Trash2 size={16} /></button></td>


