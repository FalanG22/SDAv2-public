const { query } = require('./server/src/db');

async function createWarehouseFunctions() {
  try {
    console.log('Creating get_warehouse_for_pos function...');
    
    await query(`
      CREATE OR REPLACE FUNCTION get_warehouse_for_pos(
        p_empresa_id INT,
        p_pos_id INT,
        p_product_type VARCHAR
      ) RETURNS INT AS $$
      DECLARE
        v_warehouse_id INT;
      BEGIN
        -- Try to get warehouse from POS configuration
        SELECT w.id INTO v_warehouse_id
        FROM warehouses w
        WHERE w.id IN (
          SELECT unnest(p.allowed_warehouses)
          FROM pointsofsale p
          WHERE p.id = p_pos_id AND p.empresa_id = p_empresa_id
        )
        AND w.type = p_product_type
        AND w.empresa_id = p_empresa_id
        LIMIT 1;
        
        -- If POS doesn't have allowed warehouses, get default by type
        IF v_warehouse_id IS NULL THEN
          SELECT w.id INTO v_warehouse_id
          FROM warehouses w
          WHERE w.empresa_id = p_empresa_id
            AND w.type = p_product_type
            AND w.is_default = true
          LIMIT 1;
        END IF;
        
        -- Fallback: any warehouse of that type
        IF v_warehouse_id IS NULL THEN
          SELECT w.id INTO v_warehouse_id
          FROM warehouses w
          WHERE w.empresa_id = p_empresa_id
            AND w.type = p_product_type
          LIMIT 1;
        END IF;
        
        RETURN v_warehouse_id;
      END;
      $$ LANGUAGE plpgsql;
    `);
    
    console.log('Function get_warehouse_for_pos created successfully!');
    
    // Verify it works
    const testResult = await query(`
      SELECT get_warehouse_for_pos(1, 1, 'PT') as warehouse_id
    `);
    console.log('Test result:', testResult.rows[0]);
    
  } catch (err) {
    console.error('Error creating function:', err.message);
  } finally {
    process.exit(0);
  }
}

createWarehouseFunctions();
