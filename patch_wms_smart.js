const fs = require('fs');
const file = 'client/src/components/Logistics/WarehouseInteractiveMap.tsx';
let code = fs.readFileSync(file, 'utf8');

// 1. Add AutoGraphIcon import
code = code.replace(
    "InfoOutlined as InfoIcon",
    "InfoOutlined as InfoIcon,\n  AutoGraph as SmartIcon"
);

// 2. Add state variables for smart putaway
const newStates = `
  const [showSmartModal, setShowSmartModal] = useState(false);
  const [smartFormData, setSmartFormData] = useState({ sku: '', qty: 1 });
  const [smartPlan, setSmartPlan] = useState<any>(null);
  const [isPlanning, setIsPlanning] = useState(false);
`;
code = code.replace(
    "const [isStoring, setIsStoring] = useState(false);",
    "const [isStoring, setIsStoring] = useState(false);\n" + newStates
);

// 3. Add handleSmartPlan function
const smartFunctions = `
  const handleSmartPlan = async () => {
      if (!smartFormData.sku || smartFormData.qty <= 0) return alert('Ingrese un SKU y una cantidad válida.');
      setIsPlanning(true);
      try {
          const res = await api.post('/logistics/smart-putaway/plan', {
              warehouse_id: selectedWarehouse,
              sku: smartFormData.sku,
              quantity: smartFormData.qty,
              capacity_per_level: config.capacityPerLevel || 100
          });
          setSmartPlan(res.data);
      } catch (e: any) {
          alert(e.response?.data?.error || 'Error al planificar el almacenamiento.');
      } finally {
          setIsPlanning(false);
      }
  };

  const handleExecuteSmartPlan = async () => {
      if (!smartPlan) return;
      setLoading(true);
      try {
          await api.post('/logistics/smart-putaway/execute', {
              plan: smartPlan.plan,
              item_id: smartPlan.item.id,
              is_input: smartPlan.isInput
          });
          setShowSmartModal(false);
          setSmartPlan(null);
          setSmartFormData({ sku: '', qty: 1 });
          loadLocations();
          alert('Almacenamiento Inteligente ejecutado con éxito.');
      } catch (e: any) {
          alert(e.response?.data?.error || 'Error al ejecutar el plan.');
      } finally {
          setLoading(false);
      }
  };
`;

code = code.replace(
    "const handleConfirmStorage = async (targetLevel: number) => {",
    smartFunctions + "\n  const handleConfirmStorage = async (targetLevel: number) => {"
);

// 4. Add the Smart Putaway Button next to "Nueva Ubicación"
const newBtn = `
          <Button 
            variant="contained" 
            startIcon={<SmartIcon />} 
            sx={{ borderRadius: '12px', bgcolor: '#8b5cf6', '&:hover': { bgcolor: '#7c3aed' } }}
            onClick={() => setShowSmartModal(true)}
          >
            Almacenamiento Inteligente
          </Button>
`;
code = code.replace(
    "<Button \n            variant=\"contained\" \n            startIcon={<AddIcon />}",
    newBtn + "\n          <Button \n            variant=\"contained\" \n            startIcon={<AddIcon />}"
);

// 5. Add the Smart Putaway Modal at the end of the file
const smartModal = `
      <Modal open={showSmartModal} onClose={() => { setShowSmartModal(false); setSmartPlan(null); }}>
        <Box sx={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: { xs: '95%', md: 600 }, bgcolor: 'white', p: 4, borderRadius: '32px', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', maxHeight: '90vh', overflowY: 'auto' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                <Box>
                    <Typography variant="h5" sx={{ fontWeight: 900, display: 'flex', alignItems: 'center', gap: 1 }}>
                        <SmartIcon sx={{ color: '#8b5cf6' }} /> Almacenamiento Inteligente
                    </Typography>
                    <Typography variant="body2" sx={{ color: 'var(--text-secondary)' }}>Distribución automática equitativa según FIFO y capacidad.</Typography>
                </Box>
                <IconButton onClick={() => { setShowSmartModal(false); setSmartPlan(null); }}><XIcon/></IconButton>
            </Box>

            <Box sx={{ display: 'flex', gap: 2, mb: 3 }}>
                <TextField 
                    size="small" 
                    label="SKU del Artículo" 
                    fullWidth 
                    value={smartFormData.sku} 
                    onChange={e => setSmartFormData({...smartFormData, sku: e.target.value})}
                    sx={{ '& .MuiOutlinedInput-root': { borderRadius: '12px' } }}
                />
                <TextField 
                    type="number" 
                    size="small" 
                    label="Cantidad" 
                    value={smartFormData.qty} 
                    onChange={e => setSmartFormData({...smartFormData, qty: Number(e.target.value)})}
                    sx={{ width: 120, '& .MuiOutlinedInput-root': { borderRadius: '12px' } }}
                />
                <Button 
                    variant="contained" 
                    onClick={handleSmartPlan}
                    disabled={isPlanning}
                    sx={{ borderRadius: '12px', bgcolor: '#8b5cf6', fontWeight: 'bold' }}
                >
                    {isPlanning ? 'Calculando...' : 'Planificar'}
                </Button>
            </Box>

            {smartPlan && (
                <Box sx={{ mt: 2, p: 3, bgcolor: '#f8fafc', borderRadius: '24px', border: '1px solid #e2e8f0' }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 900, mb: 2, color: '#0f172a' }}>PLAN DE ALMACENAMIENTO (SKU: {smartFormData.sku.toUpperCase()})</Typography>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                        {smartPlan.plan.map((step: any, idx: number) => (
                            <Box key={idx} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', p: 1.5, bgcolor: 'white', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                                <Box>
                                    <Typography variant="body2" sx={{ fontWeight: 'bold', color: step.action === 'PENDING' ? '#ef4444' : '#0f172a' }}>
                                        {step.code}
                                    </Typography>
                                    <Typography variant="caption" sx={{ color: '#64748b' }}>{step.reason}</Typography>
                                </Box>
                                <Chip label={\`+ \${step.qty} uds.\`} size="small" sx={{ fontWeight: 'bold', bgcolor: step.action === 'PENDING' ? '#fee2e2' : '#d1fae5', color: step.action === 'PENDING' ? '#ef4444' : '#059669' }} />
                            </Box>
                        ))}
                    </Box>

                    <Box sx={{ mt: 3, p: 2, bgcolor: 'white', borderRadius: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Box>
                            <Typography variant="caption" sx={{ fontWeight: 'bold', color: '#64748b', display: 'block' }}>TOTAL ASIGNADO</Typography>
                            <Typography variant="h6" sx={{ fontWeight: 900, color: '#10b981', lineHeight: 1 }}>{smartPlan.totalPlanned} / {smartFormData.qty}</Typography>
                        </Box>
                        <Button 
                            variant="contained" 
                            onClick={handleExecuteSmartPlan}
                            disabled={smartPlan.totalPlanned === 0 || loading}
                            sx={{ borderRadius: '12px', bgcolor: '#0f172a', fontWeight: 'bold' }}
                        >
                            CONFIRMAR Y EJECUTAR
                        </Button>
                    </Box>

                    {smartPlan.remaining > 0 && (
                        <Typography variant="caption" sx={{ color: '#ef4444', fontWeight: 'bold', display: 'block', mt: 2, textAlign: 'center' }}>
                            Atención: Hay {smartPlan.remaining} unidades que no entran en el depósito actual (Capacidad máxima de bin superada).
                        </Typography>
                    )}
                </Box>
            )}
        </Box>
      </Modal>
`;

code = code.replace(
    "</Box>\n    </Box>\n  );\n};\n\nexport default WarehouseInteractiveMap;",
    smartModal + "\n    </Box>\n  );\n};\n\nexport default WarehouseInteractiveMap;"
);

fs.writeFileSync(file, code);
