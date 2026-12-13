-- Owner 2026-12-13: dishes without a category are shown as "תוספות".
UPDATE "Product" SET "category" = 'תוספות' WHERE "category" = 'ללא קטגוריה';
