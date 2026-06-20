# PROJECT_MAP.md

Esta es la guía maestra del proyecto TalleColor. Debe mantenerse actualizada con cada cambio significativo.

---

## 1. Diagrama de Flujo de Datos (UI -> DB)

```mermaid
graph TD
    UI[Frontend: React + Vite + Redux] -->|Axios (HTTP API)| API[Backend: Node.js/Express]
    API -->|pg (Pool/Queries)| DB[(Database: PostgreSQL)]
    DB -->|Resultados| API
    API -->|JSON Response| UI
```

## 2. Esquema de Base de Datos (PostgreSQL - Multitenant)

El esquema utiliza el campo `empresa_id` en casi todas las tablas para aislamiento de datos.

### Tablas Principales
*   **Gestión de Tenants:** `empresas`
*   **Definiciones:** `PriceLists`, `Users`, `Providers`, `Taxonomies` (Tipos), `Paletas_Colores`, `Colors`, `Curvas_Talles`, `Sizes`
*   **Inventario (Matrical):** `Articles` (Padre), `Variants` (Hijo/Combinación), `Prices`, `PriceHistory`
*   **Ventas y POS:** `Customers`, `Salespersons`, `DailyCash`, `Sales`, `SaleItems`, `Payments`
*   **AFIP y Logística:** `afip_config`, `InboundShipments`, `InboundShipmentItems`

### Mecanismos Automáticos (Triggers)
*   `trg_UpdateStock_OnSale`: Actualiza inventario al confirmar venta/nota de crédito.
*   `trg_UpdateStock_OnShipment`: Actualiza inventario al confirmar remito de compra.
*(Nota: `trg_CrearVariantes` ha sido eliminado en favor de gestión directa desde Backend).*

---

## 3. Guía de Actualización

**Cada vez que termines una tarea, usa el "Prompt de Seguimiento":**
> *"He terminado de modificar el [Nombre del Módulo]. Analiza el nuevo código, actualiza la Guía Maestro del Proyecto con estos cambios y dime si esta modificación afecta a [dependencias relevantes]."*

---

## 4. Estado de los Módulos (Backend Routes)

| Módulo | Ruta Backend (`/server/src/routes`) | Descripción / Notas |
| :--- | :--- | :--- |
| **Auth** | `auth.ts` | Gestión de inicio de sesión y usuarios. |
| **Inventario** | `articles.ts`, `inventory.ts`, `prices.ts`, `production.ts` | Artículos, variantes, precios y producción. (Gestión de variantes centralizada en backend). |
| **POS / Ventas** | `sales.ts`, `pointOfSale.ts`, `customers.ts`, `salespersons.ts`, `salesOrders.ts` | Operaciones de caja, ventas y clientes. |
| **Compras / Logística** | `purchases.ts`, `shipments.ts`, `providers.ts` | Ingreso de stock, remitos y proveedores. |
| **AFIP** | `afip.ts` | Integración facturación electrónica. |
| **Admin** | `empresas.ts`, `users.ts`, `roles.ts`, `warehouses.ts` | Gestión de sistema y usuarios. |
| **Reportes** | `dashboard.ts`, `reports.ts` | Visualización de datos. |
