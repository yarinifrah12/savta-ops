-- driver role (owner, 2026-12-13); the new order status PACKED is a plain string, no schema change
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'DRIVER';
