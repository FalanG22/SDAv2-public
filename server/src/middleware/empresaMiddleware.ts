import { Request, Response, NextFunction } from 'express';
import { query } from '../db';

export interface AuthenticatedRequest extends Request {
    empresaId?: number;
    userId?: number;
    userRole?: string;
    isSuperAdmin?: boolean;
}

export const empresaMiddleware = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        // Get empresa_id from query, body, or header
        const empresaIdFromQuery = req.query.empresa_id ? parseInt(req.query.empresa_id as string) : null;
        const empresaIdFromHeader = req.headers['x-empresa-id'] ? parseInt(req.headers['x-empresa-id'] as string) : null;

        const requestedEmpresaId = empresaIdFromQuery || empresaIdFromHeader;

        // Si se solicita una específica, verificar permisos (SuperAdmin puede todo, el resto solo la propia)
        if (requestedEmpresaId) {
            if (req.userRole === 'SUPERADMIN' || requestedEmpresaId === req.empresaId) {
                req.empresaId = requestedEmpresaId;
            } else {
                return res.status(403).json({ error: 'No tiene permisos para acceder a esta empresa' });
            }
        }

        if (!req.empresaId) {
            return res.status(400).json({ error: 'Empresa no especificada' });
        }

        console.log(`[EMPRESA] Accessing empresa_id: ${req.empresaId}`);
        next();
    } catch (err) {
        console.error('[EMPRESA MIDDLEWARE ERROR]:', err);
        res.status(500).json({ error: 'Error de autenticación de empresa' });
    }
};

export const requireEmpresa = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.empresaId) {
        return res.status(403).json({ error: 'Empresa no seleccionada' });
    }
    next();
};

export const addEmpresaFilter = (tableName: string) => {
    return ` AND ${tableName}.empresa_id = $empresaId `;
};

export const getEmpresaId = async (userId: number): Promise<number | null> => {
    try {
        const result = await query('SELECT empresa_id, role FROM users WHERE id = $1', [userId]);
        if (result.rows.length === 0) return null;

        const { empresa_id, role } = result.rows[0];

        // Superadmin can access any empresa
        if (role === 'SUPERADMIN') {
            return empresa_id; // Return user's default empresa
        }

        return empresa_id;
    } catch (err) {
        console.error('Error getting empresa_id:', err);
        return null;
    }
};

export const getEmpresasByUser = async (userId: number): Promise<any[]> => {
    try {
        const result = await query(
            'SELECT e.*, u.role as user_role FROM empresas e JOIN users u ON u.empresa_id = e.id WHERE u.id = $1 AND e.is_active = true',
            [userId]
        );

        // If SUPERADMIN, get all empresas
        if (result.rows[0]?.user_role === 'SUPERADMIN') {
            const allEmpresas = await query('SELECT * FROM empresas WHERE is_active = true');
            return allEmpresas.rows;
        }

        return result.rows;
    } catch (err) {
        console.error('Error getting empresas:', err);
        return [];
    }
};
