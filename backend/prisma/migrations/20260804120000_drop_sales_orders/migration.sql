-- Remove sales orders (product keeps purchase orders only)
DROP TABLE IF EXISTS "sales_order_line_items";
DROP TABLE IF EXISTS "sales_orders";
DELETE FROM "id_counters" WHERE "prefix" = 'SO';
