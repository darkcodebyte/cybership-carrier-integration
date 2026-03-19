import { z } from 'zod';

export const AddressSchema = z.object({
  name: z.string().optional(),
  company: z.string().optional(),
  street1: z.string().min(1, 'street1 is required'),
  street2: z.string().optional(),
  city: z.string().min(1, 'city is required'),
  state: z.string().length(2, 'state must be a 2-letter code'),
  postalCode: z.string().min(1, 'postalCode is required'),
  countryCode: z.string().length(2, 'countryCode must be ISO 3166-1 alpha-2'),
  phone: z.string().optional(),
});

export const PackageSchema = z.object({
  weightValue: z.number().positive('weight must be positive'),
  weightUnit: z.enum(['LBS', 'KGS']),
  lengthValue: z.number().positive().optional(),
  widthValue: z.number().positive().optional(),
  heightValue: z.number().positive().optional(),
  dimensionUnit: z.enum(['IN', 'CM']).optional(),
  declaredValue: z.number().nonnegative().optional(),
  declaredValueCurrency: z.string().length(3).optional(),
}).refine(
  (pkg) => {
    // If any dimension is provided, all three must be provided
    const dims = [pkg.lengthValue, pkg.widthValue, pkg.heightValue];
    const provided = dims.filter(Boolean).length;
    return provided === 0 || provided === 3;
  },
  { message: 'All three dimensions (length, width, height) must be provided together' }
);

export const RateRequestSchema = z.object({
  shipper: AddressSchema,
  recipient: AddressSchema,
  packages: z.array(PackageSchema).min(1, 'At least one package is required'),
  service: z
    .enum(['GROUND', 'EXPRESS', 'EXPRESS_SAVER', 'OVERNIGHT', 'OVERNIGHT_EARLY', '2_DAY', 'ANY'])
    .optional()
    .default('ANY'),
  currencyCode: z.string().length(3).optional().default('USD'),
});

export type ValidatedRateRequest = z.infer<typeof RateRequestSchema>;
