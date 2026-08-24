-- New catalog products are not in inventory until opted in.
ALTER TABLE "products" ALTER COLUMN "trackInventory" SET DEFAULT false;
