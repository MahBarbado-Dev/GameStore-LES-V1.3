import { z } from 'zod';
import { isValidState } from './services/money';

export const ufSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{2}$/, 'UF deve ter 2 letras.')
  .transform((value) => value.toUpperCase())
  .refine(isValidState, 'UF não aceita para entrega.');

export const addressBaseSchema = z.object({
  residenceType: z.string().trim().min(1, 'Tipo de residência é obrigatório.'),
  streetType: z.string().trim().min(1, 'Tipo de logradouro é obrigatório.'),
  street: z.string().trim().min(1, 'Logradouro é obrigatório.'),
  number: z.string().trim().min(1, 'Número é obrigatório.'),
  neighborhood: z.string().trim().min(1, 'Bairro é obrigatório.'),
  zipCode: z.string().trim().min(8, 'CEP é obrigatório.'),
  city: z.string().trim().min(1, 'Cidade é obrigatória.'),
  state: ufSchema,
  country: z.string().trim().min(1, 'País é obrigatório.'),
  notes: z.string().trim().max(200).optional().or(z.literal('')),
});

export const cardBaseSchema = z.object({
  brandId: z.string().min(1, 'Bandeira é obrigatória.'),
  number: z.string().trim().min(13, 'Número do cartão é obrigatório.'),
  printedName: z.string().trim().min(3, 'Nome impresso é obrigatório.'),
  securityCode: z.string().trim().min(3, 'Código de segurança é obrigatório.'),
});
