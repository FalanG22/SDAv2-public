const fs = require('fs');

// 1. Create server/src/routes/driver.ts
const driverRouter = `import { Router, Request, Response } from 'express';
import { query } from '../db';

const router = Router();

// Middleware to verify driver token
const verifyDriverToken = async (req: Request, res: Response, next: any) => {
    const { id } = req.params;
    const token = req.headers['x-driver-token'] || req.query.token;
    
    if (!token) return res.status(401).json({ error: 'Token de acceso no proporcionado.' });
    
    try {
        const routeRes = await query('SELECT id FROM logistics_routes WHERE id = $1 AND driver_token = $2', [id, token]);
        if (routeRes.rows.length === 0) return res.status(403).json({ error: 'Token inválido o ruta no encontrada.' });
        next();
    } catch(e) {
        res.status(500).json({ error: 'Error interno del servidor.' });
    }
};

router.get('/routes/:id', verifyDriverToken, async (req: Request, res: Response) => {
    try {
        const routeRes = await query(\`
            SELECT r.*, v.plate as vehicle_plate, v.max_weight_kg, v.max_volume_m3, d.name as driver_name 
            FROM logistics_routes r 
            LEFT JOIN logistics_vehicles v ON r.vehicle_id = v.id 
            LEFT JOIN logistics_drivers d ON r.driver_id = d.id 
            WHERE r.id = $1
        \`, [req.params.id]);

        const itemsRes = await query(\`
            SELECT ri.*, 
                   so.customer_id, so.status as order_status, 
                   c.latitud as order_lat, c.longitud as order_lng,
                   c.name as customer_name, c.address as customer_address, c.city as customer_city 
            FROM logistics_route_items ri
            LEFT JOIN sale_orders so ON ri.sale_order_id = so.id
            LEFT JOIN customers c ON so.customer_id = c.id
            WHERE ri.route_id = $1
            ORDER BY ri.sequence_order ASC
        \`, [req.params.id]);

        res.json({
            ...routeRes.rows[0],
            items: itemsRes.rows
        });
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

router.put('/routes/:id/status', verifyDriverToken, async (req: Request, res: Response) => {
    try {
        const { status } = req.body;
        const result = await query('UPDATE logistics_routes SET status = $1 WHERE id = $2 RETURNING *', [status, req.params.id]);
        res.json(result.rows[0]);
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

router.put('/routes/:id/location', verifyDriverToken, async (req: Request, res: Response) => {
    try {
        const { lat, lng } = req.body;
        await query(
            'UPDATE logistics_routes SET current_lat = $1, current_lng = $2, last_location_update = CURRENT_TIMESTAMP WHERE id = $3',
            [lat, lng, req.params.id]
        );
        res.json({ message: 'Location updated' });
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

router.put('/routes/:id/stops/:stopId', verifyDriverToken, async (req: Request, res: Response) => {
    try {
        const { status } = req.body;
        const riRes = await query('UPDATE logistics_route_items SET status = $1 WHERE id = $2 RETURNING sale_order_id', [status, req.params.stopId]);
        
        if (status === 'completed' && riRes.rows[0]?.sale_order_id) {
            await query("UPDATE sale_orders SET status = 'completed', completed_at = CURRENT_TIMESTAMP WHERE id = $1", [riRes.rows[0].sale_order_id]);
        } else if (status === 'failed' && riRes.rows[0]?.sale_order_id) {
            await query("UPDATE sale_orders SET status = 'failed' WHERE id = $1", [riRes.rows[0].sale_order_id]);
        }
        res.json({ message: 'Stop updated' });
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

export default router;
`;
fs.writeFileSync('server/src/routes/driver.ts', driverRouter);

// 2. Mount it in server/src/index.ts
let indexCode = fs.readFileSync('server/src/index.ts', 'utf8');
if (!indexCode.includes("import driverRoutes from './routes/driver';")) {
    indexCode = indexCode.replace(
        "import logisticsRoutes from './routes/logistics';",
        "import logisticsRoutes from './routes/logistics';\nimport driverRoutes from './routes/driver';"
    );
    indexCode = indexCode.replace(
        "app.use('/api/logistics', authMiddleware, logisticsRoutes);",
        "app.use('/api/logistics', authMiddleware, logisticsRoutes);\napp.use('/api/driver', driverRoutes);" // Mounted without authMiddleware
    );
    fs.writeFileSync('server/src/index.ts', indexCode);
}

// 3. Update TMSDashboard.tsx to include token in the button
let tmsCode = fs.readFileSync('client/src/components/Logistics/TMSDashboard.tsx', 'utf8');
tmsCode = tmsCode.replace(
    "onClick={() => window.open(`/driver/route/${selectedRouteDetails.id}`, '_blank')}",
    "onClick={() => window.open(`/driver/route/${selectedRouteDetails.id}?token=${selectedRouteDetails.driver_token}`, '_blank')}"
);
fs.writeFileSync('client/src/components/Logistics/TMSDashboard.tsx', tmsCode);

// 4. Update DriverApp.tsx to use axios directly with token header
let driverCode = fs.readFileSync('client/src/components/Logistics/DriverApp.tsx', 'utf8');
driverCode = driverCode.replace(
    "import { useParams } from 'react-router-dom';",
    "import { useParams, useSearchParams } from 'react-router-dom';\nimport axios from 'axios';"
);
driverCode = driverCode.replace("import { api } from '../../services/api';", "");

const componentStart = `export default function DriverApp() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const baseURL = import.meta.env.VITE_API_URL || '/api';
  
  const api = axios.create({
      baseURL,
      headers: { 'x-driver-token': token || '' }
  });`;

driverCode = driverCode.replace(/export default function DriverApp\(\) \{[\s\S]*?const \[loading, setLoading\] = useState\(true\);/s, 
    componentStart + "\n  const [route, setRoute] = useState<any>(null);\n  const [loading, setLoading] = useState(true);"
);

// We need to change /api/logistics paths in DriverApp to /driver
driverCode = driverCode.replace(/\/logistics\/routes\//g, "/driver/routes/");

fs.writeFileSync('client/src/components/Logistics/DriverApp.tsx', driverCode);

