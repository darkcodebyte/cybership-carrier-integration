// ─── UPS Auth ────────────────────────────────────────────────────────────────

export interface UpsTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number; // seconds
  issued_at: string;  // epoch ms as string
}

// ─── UPS Rate Request ────────────────────────────────────────────────────────

export interface UpsRateRequest {
  RateRequest: {
    Request: {
      SubVersion?: string;
      RequestOption: string; // "Rate" or "Shop"
      TransactionReference?: {
        CustomerContext?: string;
      };
    };
    Shipment: {
      Shipper: UpsParty & { ShipperNumber: string };
      ShipTo: UpsParty;
      ShipFrom: UpsParty;
      Service?: { Code: string; Description?: string };
      Package: UpsPackage[];
      ShipmentRatingOptions?: { NegotiatedRatesIndicator?: string };
    };
  };
}

export interface UpsParty {
  Name?: string;
  Address: {
    AddressLine?: string | string[];
    City: string;
    StateProvinceCode: string;
    PostalCode: string;
    CountryCode: string;
  };
  Phone?: { Number: string };
}

export interface UpsPackage {
  PackagingType: { Code: string; Description?: string };
  Dimensions?: {
    UnitOfMeasurement: { Code: string };
    Length: string;
    Width: string;
    Height: string;
  };
  PackageWeight: {
    UnitOfMeasurement: { Code: string };
    Weight: string;
  };
  PackageServiceOptions?: {
    InsuredValue?: { CurrencyCode: string; MonetaryValue: string };
  };
}

// ─── UPS Rate Response ───────────────────────────────────────────────────────

export interface UpsRateResponse {
  RateResponse: {
    Response: {
      ResponseStatus: { Code: string; Description: string };
      Alert?: UpsAlert | UpsAlert[];
    };
    RatedShipment: UpsRatedShipment | UpsRatedShipment[];
  };
}

export interface UpsAlert {
  Code: string;
  Description: string;
}

export interface UpsRatedShipment {
  Service: { Code: string };
  RatedShipmentAlert?: UpsAlert | UpsAlert[];
  BillingWeight: { UnitOfMeasurement: { Code: string }; Weight: string };
  TransportationCharges: UpsMoney;
  ServiceOptionsCharges: UpsMoney;
  TotalCharges: UpsMoney;
  NegotiatedRateCharges?: { TotalCharge: UpsMoney };
  GuaranteedDelivery?: { BusinessDaysInTransit: string; DeliveryByTime?: string };
  RatedPackage: UpsRatedPackage | UpsRatedPackage[];
}

export interface UpsRatedPackage {
  BaseServiceCharge?: UpsMoney;
  TransportationCharges: UpsMoney;
  ServiceOptionsCharges: UpsMoney;
  TotalCharges: UpsMoney;
  Weight: string;
  BillingWeight: { UnitOfMeasurement: { Code: string }; Weight: string };
  Accessorial?: { Code: string; Name: string; Value?: UpsMoney }[];
}

export interface UpsMoney {
  CurrencyCode: string;
  MonetaryValue: string;
}

// ─── UPS Error Response ──────────────────────────────────────────────────────

export interface UpsErrorResponse {
  response?: {
    errors?: Array<{ code: string; message: string }>;
  };
  errors?: Array<{ code: string; message: string }>;
}
