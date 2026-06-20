const fs = require('fs');
const file = 'client/src/components/Logistics/WarehouseInteractiveMap.tsx';
let code = fs.readFileSync(file, 'utf8');

// 1. Add InboxIcon to imports
if (!code.includes('Inbox as InboxIcon')) {
    code = code.replace(
        "RemoveCircle as RemoveIcon\n} from '@mui/icons-material';",
        "RemoveCircle as RemoveIcon,\n  MoveToInbox as InboxIcon\n} from '@mui/icons-material';"
    );
}

// 2. Add states for inbound queue
const stateBlock = `  const [inboundQueue, setInboundQueue] = useState<any[]>([]);
  const [showInboundQueue, setShowInboundQueue] = useState(false);`;

code = code.replace(
    "const [removeData, setRemoveData] = useState({ locationId: 0, level: 0, code: '', sku: '', maxQty: 0, qty: 1, reason: '' });",
    "const [removeData, setRemoveData] = useState({ locationId: 0, level: 0, code: '', sku: '', maxQty: 0, qty: 1, reason: '' });\n" + stateBlock
);

// 3. Load inbound queue alongside locations
const oldLoadLocations = `  const loadLocations = async () => {
    setLoading(true);
    try {
      const res = await api.get(\`/logistics/locations?warehouse_id=\${selectedWarehouse}\`);
      setLocations(res.data);
    } catch (e) {
      console.error('Error loading locations');
    } finally {
      setLoading(false);
    }
  };`;

const newLoadLocations = `  const loadLocations = async () => {
    setLoading(true);
    try {
      const [resLocs, resQueue] = await Promise.all([
        api.get(\`/logistics/locations?warehouse_id=\${selectedWarehouse}\`),
        api.get(\`/logistics/inbound-queue?warehouse_id=\${selectedWarehouse}\`)
      ]);
      setLocations(resLocs.data);
      setInboundQueue(resQueue.data);
    } catch (e) {
      console.error('Error loading locations and queue');
    } finally {
      setLoading(false);
    }
  };`;

code = code.replace(oldLoadLocations, newLoadLocations);

// 4. Add the "Playa de Recepción" button next to "Almacenamiento Inteligente"
const oldButtons = `<Button 
            variant="contained" 
            startIcon={<SmartIcon />} 
            sx={{ borderRadius: '12px', bgcolor: '#8b5cf6', '&:hover': { bgcolor: '#7c3aed' } }}
            onClick={() => setShowSmartModal(true)}
          >
            Almacenamiento Inteligente
          </Button>
          <Button 
            variant="contained" 
            startIcon={<AddIcon />} 
            sx={{ borderRadius: '12px', bgcolor: 'var(--brand-primary)', '&:hover': { bgcolor: 'var(--brand-secondary)' } }}
            onClick={() => {
              setFormData({ code: '', name: '', x: 0, y: 0, level: 0 });
              setOpenModal(true);
            }}
          >
            Nueva Ubicación
          </Button>`;

const newButtons = `<Button 
            variant="outlined" 
            startIcon={
                <Badge badgeContent={inboundQueue.length} color="error" sx={{ '& .MuiBadge-badge': { right: -5, top: -5 } }}>
                    <InboxIcon />
                </Badge>
            } 
            sx={{ borderRadius: '12px', borderColor: '#3b82f6', color: '#3b82f6', '&:hover': { bgcolor: '#eff6ff', borderColor: '#2563eb' } }}
            onClick={() => setShowInboundQueue(true)}
          >
            Playa de Recepción
          </Button>
          <Button 
            variant="contained" 
            startIcon={<SmartIcon />} 
            sx={{ borderRadius: '12px', bgcolor: '#8b5cf6', '&:hover': { bgcolor: '#7c3aed' } }}
            onClick={() => setShowSmartModal(true)}
          >
            Almacenamiento Inteligente
          </Button>
          <Button 
            variant="contained" 
            startIcon={<AddIcon />} 
            sx={{ borderRadius: '12px', bgcolor: 'var(--brand-primary)', '&:hover': { bgcolor: 'var(--brand-secondary)' } }}
            onClick={() => {
              setFormData({ code: '', name: '', x: 0, y: 0, level: 0 });
              setOpenModal(true);
            }}
          >
            Nueva Ubicación
          </Button>`;

if (!code.includes('Playa de Recepción')) {
    code = code.replace(oldButtons, newButtons);
}

// 5. Add the Drawer / Modal for the Inbound Queue
const queueModal = `
      <Modal open={showInboundQueue} onClose={() => setShowInboundQueue(false)}>
        <Box sx={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: { xs: '100%', md: 450 }, bgcolor: '#f8fafc', p: 4, borderLeft: '1px solid #e2e8f0', overflowY: 'auto', boxShadow: '-10px 0 25px rgba(0,0,0,0.1)' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
                <Box>
                    <Typography variant="h5" sx={{ fontWeight: 900, display: 'flex', alignItems: 'center', gap: 1 }}>
                        <InboxIcon sx={{ color: '#3b82f6' }} /> Playa de Recepción
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#64748b' }}>Mercadería pendiente de almacenamiento.</Typography>
                </Box>
                <IconButton onClick={() => setShowInboundQueue(false)}><XIcon/></IconButton>
            </Box>

            {inboundQueue.length === 0 ? (
                <Box sx={{ p: 4, textAlign: 'center', bgcolor: 'white', borderRadius: '24px', border: '1px dashed #cbd5e1' }}>
                    <Typography variant="body1" sx={{ fontWeight: 'bold', color: '#64748b' }}>No hay mercadería pendiente en playa.</Typography>
                </Box>
            ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {inboundQueue.map((item, i) => (
                        <Paper key={i} sx={{ p: 3, borderRadius: '24px', border: '1px solid #e2e8f0', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05)' }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                                <Box>
                                    <Typography variant="subtitle2" sx={{ fontWeight: 900, color: '#0f172a' }}>{item.sku}</Typography>
                                    <Typography variant="caption" sx={{ color: '#64748b', display: 'block' }}>{item.product_name}</Typography>
                                    <Chip label={item.type} size="small" sx={{ mt: 1, bgcolor: '#e2e8f0', color: '#475569', fontWeight: 'bold', fontSize: '10px' }} />
                                </Box>
                                <Box sx={{ bgcolor: '#eff6ff', p: 1.5, borderRadius: '16px', textAlign: 'center', minWidth: '60px' }}>
                                    <Typography variant="h6" sx={{ fontWeight: 900, color: '#3b82f6', lineHeight: 1 }}>{item.pending_putaway}</Typography>
                                    <Typography variant="caption" sx={{ color: '#3b82f6', fontWeight: 'bold' }}>uds.</Typography>
                                </Box>
                            </Box>
                            <Button 
                                variant="contained" 
                                fullWidth 
                                startIcon={<SmartIcon />}
                                sx={{ bgcolor: '#8b5cf6', '&:hover': { bgcolor: '#7c3aed' }, borderRadius: '12px', fontWeight: 'bold' }}
                                onClick={() => {
                                    setShowInboundQueue(false);
                                    setCurrentSku(item.sku);
                                    setCurrentQty(item.pending_putaway);
                                    setSmartCart([{ sku: item.sku, qty: item.pending_putaway }]);
                                    setShowSmartModal(true);
                                }}
                            >
                                Asignar Estante
                            </Button>
                        </Paper>
                    ))}
                </Box>
            )}
        </Box>
      </Modal>
`;

if (!code.includes('Playa de Recepción</Typography>')) {
    code = code.replace(
        "</Box>\n    </Box>\n  );\n};\n\nexport default WarehouseInteractiveMap;",
        queueModal + "\n    </Box>\n    </Box>\n  );\n};\n\nexport default WarehouseInteractiveMap;"
    );
}

fs.writeFileSync(file, code);
