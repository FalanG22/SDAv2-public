import { getAfipInstance } from './src/utils/afipHelper';

async function runTest() {
    try {
        console.log('--- TEST WSFE ---');
        const { afip, config } = await getAfipInstance();

        console.log(`\nUsando CUIT: ${config.cuit} | Punto de Venta: ${config.pto_vta} | Entorno: ${config.environment}`);

        console.log('\n[1] Consultando Monedas Admitidas...');
        const currencies = await afip.electronicBillingService.getCurrenciesTypes();
        console.log('Monedas recibidas:', currencies.length > 0 ? currencies.slice(0, 3) : currencies);

        console.log('\n[2] Consultando Tipos de Comprobantes...');
        const voucherTypes = await afip.electronicBillingService.getVoucherTypes();
        console.log('Comprobantes recibidos:', voucherTypes.length > 0 ? voucherTypes.slice(0, 3) : voucherTypes);

        console.log(`\n[3] Consultando Último Comprobante para Pto.Vta ${config.pto_vta} / Tipo 6 (Factura B)...`);
        const lastVoucher = await afip.electronicBillingService.getLastVoucher(config.pto_vta, 6);
        console.log('Respuesta Último Comprobante:', lastVoucher);

        console.log('\n--- COMUNICACIÓN WSFE TOTALMENTE EXITOSA ---');
    } catch (e: any) {
        console.error('\n--- ERROR EN COMUNICACIÓN WSFE ---');
        console.error(e.message || e);
        if (e.response) {
            console.error('Detalles de AFIP:', e.response.data);
        }
    }
}

runTest();
