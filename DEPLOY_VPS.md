# Plan de Deploy a Producción (VPS)
# Fecha: 2026-05-16
# Cambios incluidos: OC delete, Inventory Labels, Google Maps API Key, Address geocoding completo

## 1. CONECTARSE AL VPS
```bash
ssh root@sendasoft.ar
```

## 2. IR AL DIRECTORIO DEL PROYECTO
```bash
cd /path/to/tallecolor
```

## 3. PULL DE LOS CAMBIOS
```bash
git pull origin main
```

## 4. REBUILD DE TODOS LOS SERVICIOS
```bash
docker-compose build --no-cache
```

## 5. RESTART DE TODOS LOS SERVICIOS
```bash
docker-compose down
docker-compose up -d
```

## 6. VERIFICAR
```bash
docker-compose ps
docker-compose logs -f api
```

## 7. VERIFICAR FUNCIONALIDADES

### Google Maps en TMS
Ir a https://sendasoft.ar/tms — el mapa debería cargar sin errores.

### Búsqueda de direcciones en Clientes (NUEVO)
Ir a https://sendasoft.ar/customers → crear/editar cliente
- Escribir dirección (ej: "Av Corrientes 1234")
- Deberían aparecer sugerencias de Google Maps mientras se escribe
- Al seleccionar, el mapa se centra en la ubicación exacta
- El número de casa se extrae automáticamente

## RESUMEN DE CAMBIOS

### Server (production.ts)
- Fix warehouses query (`active` columna no existía)
- Serial multi-empresa: `E{empresaId}A{n}` en vez de `A{n}`
- Serial increment fix (duplicate key)

### Server (purchases.ts)
- OC delete validation (remitos vinculados)
- `total_remitos` field en query
- Fix `mr.docnumber` → `mr.remitonumber`

### Client (PurchaseOrders.tsx)
- Botón Eliminar condition fix

### Client (CustomerABM.tsx) - REFACTOR COMPLETO
- **100% Google Maps**: Eliminada API georef argentina
- `useGoogleMapsGeocoder` hook: geocoding, reverse geocoding, autocomplete
- `AddressAutocomplete` component: UI profesional con autocompletado
- Direcciones con número funcionan: "Av Corrientes 1234" → ubicación exacta
- ~300 líneas menos de código, más limpio y mantenible

### Client (.env.production)
- **NUEVO**: Archivo `.env.production` con `VITE_GOOGLE_MAPS_API_KEY`
- Vite lo lee automáticamente durante `npm run build`
- No requiere cambios en docker-compose.yml ni Dockerfile
