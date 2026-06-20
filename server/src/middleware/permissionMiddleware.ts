import { Request, Response, NextFunction } from 'express';
import { query } from '../db';

type PermissionAction = 'view' | 'create' | 'edit' | 'delete';

const checkModuleAccess = (permissions: any, module: string, action?: PermissionAction): boolean => {
    const perm = permissions[module];
    if (!perm) return false;

    // Backward compatible: boolean true = full access
    if (perm === true) return true;

    // Granular: object with action keys
    if (typeof perm === 'object') {
        if (!action) return true; // no specific action asked = any access
        return perm[action] === true;
    }

    return false;
};

export const checkPermission = (module: string | string[], action?: PermissionAction) => {
    return async (req: any, res: Response, next: NextFunction) => {
        try {
            const user = req.user;
            if (!user) return res.status(401).json({ error: 'No autenticado' });

            // SUPERADMIN bypass
            if (user.role === 'SUPERADMIN') return next();

            // Admin bypass only for module-level, check granular if action specified
            if (user.role === 'Admin' && !action) return next();

            if (!user.role_id) return res.status(403).json({ error: 'Usuario sin rol asignado' });

            const result = await query('SELECT Permissions FROM Roles WHERE ID = $1 AND empresa_id = $2', [user.role_id, user.empresa_id]);

            if (result.rows.length === 0) {
                return res.status(403).json({ error: 'Rol no encontrado o inválido' });
            }

            const permissions = result.rows[0].permissions || {};
            const requiredModules = Array.isArray(module) ? module : [module];

            // Admin with specific action check
            if (user.role === 'Admin' && action) {
                // Admin still needs the specific action permission unless SUPERADMIN
                const hasAccess = requiredModules.some(mod => checkModuleAccess(permissions, mod, action));
                if (hasAccess) return next();
                return res.status(403).json({
                    error: `No tienes permiso para realizar esta acción en el módulo: ${Array.isArray(module) ? module.join(' o ') : module}`,
                    required: { module, action }
                });
            }

            const hasAccess = requiredModules.some(mod => checkModuleAccess(permissions, mod, action));

            if (hasAccess) {
                return next();
            } else {
                return res.status(403).json({
                    error: `No tienes permisos para acceder al módulo: ${Array.isArray(module) ? module.join(' o ') : module}`,
                    required: module
                });
            }
        } catch (e) {
            console.error('[PERMISSION MIDDLEWARE ERROR]:', e);
            res.status(500).json({ error: 'Error al verificar permisos' });
        }
    };
};

export const checkRole = (allowedRoles: string[]) => {
    return (req: any, res: Response, next: NextFunction) => {
        if (!req.user || !allowedRoles.includes(req.user.role)) {
            return res.status(403).json({ error: 'Acceso denegado: Rol insuficiente.' });
        }
        next();
    };
};

export const hasPermission = (permissions: any, module: string, action?: PermissionAction): boolean => {
    return checkModuleAccess(permissions, module, action);
};