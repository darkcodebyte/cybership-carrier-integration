// ─── Address ────────────────────────────────────────────────────────────────

export interface Address {
  name?: string;
  company?: string;
  street1: string;
  street2?: string;
  city: string;
  state: string;        // 2-letter state/province code
  postalCode: string;
  countryCode: string;  // ISO 3166-1 alpha-2 e.g. "US"
  phone?: string;
}

// ─── Package ────────────────────────────────────────────────────────────────

export type WeightUnit = 'LBS' | 'KGS';
export type DimensionUnit = 'IN' | 'CM';

export interface Package {
  weightValue: number;
  weightUnit: WeightUnit;
  lengthValue?: number;
  widthValue?: number;
  heightValue?: number;
  dimensionUnit?: DimensionUnit;
  /** Optional declared value for insurance */
  declaredValue?: number;
  declaredValueCurrency?: string;
}

// ─── Rate Request ────────────────────────────────────────────────────────────

export type ShipmentServiceCode =
  | 'GROUND'
  | 'EXPRESS'
  | 'EXPRESS_SAVER'
  | 'OVERNIGHT'
  | 'OVERNIGHT_EARLY'
  | '2_DAY'
  | 'ANY'; // ANY = shop all available rates

export interface RateRequest {
  shipper: Address;
  recipient: Address;
  packages: Package[];
  /** If omitted or 'ANY', returns all available services (rate shopping) */
  service?: ShipmentServiceCode;
  /** ISO 4217 currency code for returned rates. Defaults to 'USD'. */
  currencyCode?: string;
}

// ─── Rate Quote ──────────────────────────────────────────────────────────────

export interface RateQuote {
  carrier: string;            // e.g. "UPS"
  serviceCode: string;        // Carrier-native service code e.g. "03"
  serviceName: string;        // Human-readable e.g. "UPS Ground"
  totalCharge: number;        // In currencyCode units
  currencyCode: string;
  /** Estimated transit days if returned by carrier */
  transitDays?: number;
  /** Guaranteed delivery date string if returned by carrier */
  deliveryDate?: string;
  /** Breakdown of charges — for display/debugging */
  charges: ChargeDetail[];
}

export interface ChargeDetail {
  type: string;   // e.g. "BASE", "FUEL_SURCHARGE", "RESIDENTIAL"
  amount: number;
  currencyCode: string;
}

// ─── Carrier Operation Result ────────────────────────────────────────────────

export type CarrierResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: CarrierError };

// ─── Carrier Error ───────────────────────────────────────────────────────────

export type CarrierErrorCode =
  | 'AUTH_FAILED'
  | 'RATE_NOT_FOUND'
  | 'INVALID_REQUEST'
  | 'CARRIER_ERROR'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'PARSE_ERROR'
  | 'RATE_LIMITED'
  | 'UNKNOWN';

export interface CarrierError {
  code: CarrierErrorCode;
  message: string;
  /** HTTP status code if applicable */
  httpStatus?: number;
  /** Raw carrier error details for debugging */
  raw?: unknown;
}
