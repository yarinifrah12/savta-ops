import { z } from 'zod';
import { MAX_CARTONS_PER_LINE } from './cartons';

/** Strict carton quantity: a JSON number that is a whole number 1..999. Strings like "3" are refused, not coerced. */
export const cartonQuantitySchema = z
  .number({ invalid_type_error: 'כמות הקרטונים חייבת להיות מספר' })
  .int('אפשר להזמין קרטונים שלמים בלבד')
  .min(1, 'מינימום קרטון אחד')
  .max(MAX_CARTONS_PER_LINE, `מקסימום ${MAX_CARTONS_PER_LINE} קרטונים בשורה`);

export const orderLineInputSchema = z
  .object({
    productId: z.string().uuid(),
    cartonQuantity: cartonQuantitySchema,
  })
  .strict();

export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'תאריך לא תקין');

export const saveOrderSchema = z
  .object({
    requestedDeliveryDate: isoDateSchema.nullable().optional(),
    notes: z.string().max(1000).optional(),
    lines: z
      .array(orderLineInputSchema)
      .max(200)
      .refine((lines) => new Set(lines.map((l) => l.productId)).size === lines.length, {
        message: 'כל מוצר יכול להופיע פעם אחת בהזמנה',
      }),
  })
  .strict();
export type SaveOrderInput = z.infer<typeof saveOrderSchema>;

export const loginSchema = z.object({ username: z.string().min(1).max(100), password: z.string().min(1).max(200) }).strict();
export const otpVerifySchema = z.object({ challengeId: z.string().uuid(), code: z.string().regex(/^\d{6}$/) }).strict();
