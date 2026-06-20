const fs = require('fs');
const file = 'client/src/components/ArticleEntry.tsx';
let code = fs.readFileSync(file, 'utf8');

// 1. Add Trash2 to imports
code = code.replace(
    "CheckCircle2, AlertCircle, TrendingUp, Zap, ChevronRight, List, ShoppingCart, Printer } from 'lucide-react';",
    "CheckCircle2, AlertCircle, TrendingUp, Zap, ChevronRight, List, ShoppingCart, Printer, Trash2 } from 'lucide-react';"
);

// 2. Add states for delete modal
const statesRegex = /const \[showLabelsModal, setShowLabelsModal\] = useState\(false\);/;
const newStates = `const [showLabelsModal, setShowLabelsModal] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [deleteConfirmText, setDeleteConfirmText] = useState('');
    const [isDeleting, setIsDeleting] = useState(false);`;
code = code.replace(statesRegex, newStates);

// 3. Add handleDelete function
const deleteFunction = `
    const handleDelete = async () => {
        if (deleteConfirmText !== formData.sku) {
            alert('El código no coincide. Ingrese el SKU exacto para confirmar.');
            return;
        }
        setIsDeleting(true);
        try {
            await api.delete(\`/articles/\${id}\`);
            alert('Artículo eliminado exitosamente.');
            navigate('/articles');
        } catch (e: any) {
            alert(e.response?.data?.error || 'Error al eliminar el artículo.');
        } finally {
            setIsDeleting(false);
        }
    };
`;
code = code.replace("const handleSave = async () => {", deleteFunction + "\n    const handleSave = async () => {");

// 4. Add the Delete button next to the Save button
const oldHeaderBtns = `                        <button
                        onClick={handleSave}
                        className="flex items-center justify-center gap-3 text-white px-8 py-5 rounded-2xl font-black shadow-lg w-full md:w-auto transition-all active:scale-95 text-xs tracking-widest"
                        style={{ background: 'var(--brand-primary)', boxShadow: 'var(--shadow-md)' }}
                    >
                        <Save size={22} />
                        GUARDAR CAMBIOS
                    </button>
                </div>`;

const newHeaderBtns = `                    <div className="flex gap-2 w-full md:w-auto">
                        {id && (
                            <button
                                onClick={() => setShowDeleteModal(true)}
                                className="flex items-center justify-center gap-3 text-red-600 bg-red-50 hover:bg-red-100 px-6 py-5 rounded-2xl font-black transition-all active:scale-95 text-xs tracking-widest border border-red-100"
                            >
                                <Trash2 size={22} />
                            </button>
                        )}
                        <button
                            onClick={handleSave}
                            className="flex items-center justify-center gap-3 text-white px-8 py-5 rounded-2xl font-black shadow-lg flex-1 md:flex-none transition-all active:scale-95 text-xs tracking-widest"
                            style={{ background: 'var(--brand-primary)', boxShadow: 'var(--shadow-md)' }}
                        >
                            <Save size={22} />
                            GUARDAR CAMBIOS
                        </button>
                    </div>
                </div>`;
code = code.replace(oldHeaderBtns, newHeaderBtns);

// 5. Add the Delete Modal before the last </div>
const deleteModal = `
            {showDeleteModal && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-[2rem] p-8 max-w-md w-full shadow-2xl border border-slate-100">
                        <div className="flex flex-col items-center text-center gap-4">
                            <div className="w-16 h-16 bg-red-100 text-red-600 rounded-full flex items-center justify-center mb-2">
                                <Trash2 size={32} />
                            </div>
                            <h3 className="text-xl font-black text-slate-800 tracking-tight">¿Eliminar Artículo Permanentemente?</h3>
                            <p className="text-sm font-medium text-slate-500 mb-2">
                                Está a punto de eliminar el artículo <b className="text-slate-800">{formData.name}</b> y todas sus variantes de talle/color. Esta acción no se puede deshacer y liberará cualquier stock asignado.
                            </p>
                            
                            <div className="w-full space-y-2 text-left bg-slate-50 p-4 rounded-2xl border border-slate-100">
                                <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Escriba el SKU <span className="text-slate-800 select-all">{formData.sku}</span> para confirmar</label>
                                <input 
                                    type="text" 
                                    value={deleteConfirmText}
                                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                                    className="w-full p-4 bg-white border-2 border-red-100 rounded-xl focus:border-red-500 outline-none font-bold text-slate-800 transition-all text-center"
                                    placeholder={formData.sku}
                                />
                            </div>

                            <div className="flex gap-3 w-full mt-4">
                                <button 
                                    onClick={() => { setShowDeleteModal(false); setDeleteConfirmText(''); }}
                                    className="flex-1 py-4 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-black text-[11px] uppercase tracking-widest transition-all"
                                >
                                    Cancelar
                                </button>
                                <button 
                                    onClick={handleDelete}
                                    disabled={deleteConfirmText !== formData.sku || isDeleting}
                                    className="flex-1 py-4 bg-red-600 hover:bg-red-700 text-white rounded-xl font-black text-[11px] uppercase tracking-widest transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-red-200"
                                >
                                    {isDeleting ? 'ELIMINANDO...' : 'ELIMINAR'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
`;

code = code.replace("        </>\n    );\n};\n\nexport default ArticleEntry;", deleteModal + "\n        </>\n    );\n};\n\nexport default ArticleEntry;");

fs.writeFileSync(file, code);
