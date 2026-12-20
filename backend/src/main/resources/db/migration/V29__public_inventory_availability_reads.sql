-- Public discovery and checkout can validate available stock without exposing the
-- tenant's inventory to the seller-only inventory APIs.
CREATE POLICY inventory_select_public ON inventory FOR SELECT
    USING (current_setting('app.actor_scope', true) IN ('public', 'customer')
        AND EXISTS (
            SELECT 1 FROM product_variants v
            JOIN products p ON p.id = v.product_id AND p.tenant_id = v.tenant_id
            JOIN stores s ON s.id = p.store_id AND s.tenant_id = p.tenant_id
            JOIN tenants t ON t.id = s.tenant_id
            WHERE v.id = inventory.product_variant_id AND v.tenant_id = inventory.tenant_id
              AND v.is_active AND p.status = 'PUBLISHED'
              AND s.status = 'PUBLISHED' AND t.status = 'APPROVED'
        ));
