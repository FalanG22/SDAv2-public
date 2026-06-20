import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { Router, Request, Response } from 'express';
import { query } from '../db';

const router = Router();

// ===================== DRIVER LOGIN =====================
router.post('/login', async (req: Request, res: Response) => {
    const { username, password } = req.body;
    try {
        const driverRes = await query('SELECT id, empresa_id, name, password FROM logistics_drivers WHERE username = $1 AND status IN (\'active\', \'available\', \'on_duty\')', [username]);
        if (driverRes.rows.length === 0) {
            return res.status(401).json({ error: 'Credenciales inválidas o usuario inactivo.' });
        }
        
        const driver = driverRes.rows[0];
        const match = await bcrypt.compare(password, driver.password);
        if (!match) {
            return res.status(401).json({ error: 'Credenciales inválidas.' });
        }
        
        const token = jwt.sign(
            { id: driver.id, empresa_id: driver.empresa_id, role: 'driver' }, 
            process.env.JWT_SECRET || 'secret_key', 
            { expiresIn: '7d' }
        );
        
        res.json({
            token,
            driver: {
                id: driver.id,
                name: driver.name,
                empresa_id: driver.empresa_id
            }
        });
    } catch(e: any) {
        res.status(500).json({ error: e.message });
    }
});

// Middleware to verify JWT token
const verifyDriverJWT = (req: Request, res: Response, next: any) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'Token no proporcionado.' });
    
    jwt.verify(token, process.env.JWT_SECRET || 'secret_key', (err: any, decoded: any) => {
        if (err) return res.status(403).json({ error: 'Token inválido o expirado.' });
        if (decoded.role !== 'driver') return res.status(403).json({ error: 'Acceso denegado.' });
        (req as any).driver = decoded;
        next();
    });
};

// Get assigned active routes for the logged-in driver
router.get('/my-routes', verifyDriverJWT, async (req: Request, res: Response) => {
    const driverId = (req as any).driver.id;
    try {
        const routeRes = await query(`
            SELECT r.*, v.plate as vehicle_plate
            FROM logistics_routes r 
            LEFT JOIN logistics_vehicles v ON r.vehicle_id = v.id 
            WHERE r.driver_id = $1 AND r.status IN ('optimized', 'in_transit')
            ORDER BY r.created_at DESC
        `, [driverId]);
        res.json(routeRes.rows);
    } catch(e: any) {
        res.status(500).json({ error: e.message });
    }
});

router.get('/routes/:id', verifyDriverJWT, async (req: Request, res: Response) => {
    try {
        // Only return route if it belongs to the driver
        const driverId = (req as any).driver.id;
        
        const routeRes = await query(`
            SELECT r.*, v.plate as vehicle_plate, v.max_weight_kg, v.max_volume_m3, d.name as driver_name 
            FROM logistics_routes r 
            LEFT JOIN logistics_vehicles v ON r.vehicle_id = v.id 
            LEFT JOIN logistics_drivers d ON r.driver_id = d.id 
            WHERE r.id = $1 AND r.driver_id = $2
        `, [req.params.id, driverId]);

        if (routeRes.rows.length === 0) return res.status(404).json({ error: 'Ruta no encontrada o no asignada.' });

        const itemsRes = await query(`
            SELECT ri.*, 
                   so.customer_id, so.status as order_status, 
                   c.latitud as order_lat, c.longitud as order_lng,
                   c.name as customer_name, c.address as customer_address, c.city as customer_city 
            FROM logistics_route_items ri
            LEFT JOIN sale_orders so ON ri.sale_order_id = so.id
            LEFT JOIN customers c ON so.customer_id = c.id
            WHERE ri.route_id = $1
            ORDER BY ri.sequence_order ASC
        `, [req.params.id]);

        res.json({
            ...routeRes.rows[0],
            items: itemsRes.rows
        });
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

router.put('/routes/:id/status', verifyDriverJWT, async (req: Request, res: Response) => {
    try {
        const { status } = req.body;
        const driverId = (req as any).driver.id;
        const empresaId = (req as any).driver.empresa_id;
        const result = await query('UPDATE logistics_routes SET status = $1 WHERE id = $2 AND driver_id = $3 RETURNING *', [status, req.params.id, driverId]);

        if (status === 'completed') {
            // Update any remaining in_transit serials for this route's completed stops
            const { confirmDeliveryComplete } = await import('../utils/serialAssignmentHelper');
            const serialRes = await query(`
                SELECT psa.serial_number FROM picking_serial_assignments psa
                JOIN sale_order_items soi ON psa.sale_order_item_id = soi.id
                JOIN logistics_route_items ri ON ri.sale_order_id = soi.order_id
                WHERE ri.route_id = $1 AND ri.status = 'completed' AND psa.status = 'in_transit'
            `, [req.params.id]);
            const serials = serialRes.rows.map((r: any) => r.serial_number);
            if (serials.length > 0) {
                await confirmDeliveryComplete(empresaId, serials, null, Number(req.params.id));
            }
        }

        res.json(result.rows[0]);
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

router.put('/routes/:id/location', verifyDriverJWT, async (req: Request, res: Response) => {
    try {
        const { lat, lng } = req.body;
        const driverId = (req as any).driver.id;
        await query(
            'UPDATE logistics_routes SET current_lat = $1, current_lng = $2, last_location_update = CURRENT_TIMESTAMP WHERE id = $3 AND driver_id = $4',
            [lat, lng, req.params.id, driverId]
        );
        res.json({ message: 'Location updated' });
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

router.put('/routes/:id/stops/:stopId', verifyDriverJWT, async (req: Request, res: Response) => {
    try {
        const { status } = req.body;
        const driverId = (req as any).driver.id;
        const empresaId = (req as any).driver.empresa_id;
        const riRes = await query('UPDATE logistics_route_items SET status = $1 WHERE id = $2 RETURNING sale_order_id', [status, req.params.stopId]);
        const saleOrderId = riRes.rows[0]?.sale_order_id;
        
        if (status === 'completed' && saleOrderId) {
            await query("UPDATE sale_orders SET status = 'completed', completed_at = CURRENT_TIMESTAMP WHERE id = $1", [saleOrderId]);
            // Update serials: in_transit → sold
            const { confirmDeliveryComplete } = await import('../utils/serialAssignmentHelper');
            const serialRes = await query(`
                SELECT psa.serial_number FROM picking_serial_assignments psa
                JOIN sale_order_items soi ON psa.sale_order_item_id = soi.id
                WHERE soi.order_id = $1 AND psa.status = 'in_transit'
            `, [saleOrderId]);
            const serials = serialRes.rows.map((r: any) => r.serial_number);
            if (serials.length > 0) {
                await confirmDeliveryComplete(empresaId, serials, null, Number(req.params.id));
            }
        } else if (status === 'failed' && saleOrderId) {
            await query("UPDATE sale_orders SET status = 'failed' WHERE id = $1", [saleOrderId]);
            const { confirmFailedDelivery } = await import('../utils/serialAssignmentHelper');
            const serialRes = await query(`
                SELECT psa.serial_number FROM picking_serial_assignments psa
                JOIN sale_order_items soi ON psa.sale_order_item_id = soi.id
                WHERE soi.order_id = $1 AND psa.status = 'in_transit'
            `, [saleOrderId]);
            const serials = serialRes.rows.map((r: any) => r.serial_number);
            if (serials.length > 0) {
                await confirmFailedDelivery(empresaId, serials, Number(req.params.id), 'Marcado como fallida por el chofer');
            }
        }
        res.json({ message: 'Stop updated' });
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
});

export default router;
