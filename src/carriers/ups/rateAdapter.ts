import type { AxiosInstance } from 'axios';
import type { RateRequest, RateQuote, ChargeDetail, CarrierResult } from '../../types/domain';
import type {
  UpsRateRequest,
  UpsRateResponse,
  UpsRatedShipment,
  UpsParty,
  UpsPackage,
} from '../../types/ups';
import type { UpsAuthManager } from './auth';
import { CarrierServiceError, ParseError, AuthError } from '../../errors';
import type { Address, Package } from '../../types/domain';

// Map internal service codes → UPS service codes
// https://developer.ups.com/api/reference/rating/appendix?loc=en_US
const SERVICE_CODE_MAP: Record<string, string> = {
  GROUND: '03',
  EXPRESS: '02',
  EXPRESS_SAVER: '13',
  OVERNIGHT: '01',
  OVERNIGHT_EARLY: '14',
  '2_DAY': '59',
};

// Map UPS service codes → human-readable names
const UPS_SERVICE_NAMES: Record<string, string> = {
  '01': 'UPS Next Day Air',
  '02': 'UPS 2nd Day Air',
  '03': 'UPS Ground',
  '12': 'UPS 3 Day Select',
  '13': 'UPS Next Day Air Saver',
  '14': 'UPS Next Day Air Early',
  '59': 'UPS 2nd Day Air A.M.',
};

export class UpsRateAdapter {
  constructor(
    private readonly httpClient: AxiosInstance,
    private readonly authManager: UpsAuthManager,
    private readonly accountNumber: string,
    private readonly baseUrl: string
  ) {}

  async getRates(request: RateRequest): Promise<CarrierResult<RateQuote[]>> {
    try {
      const token = await this.authManager.getAccessToken();
      const upsRequest = this.buildRequest(request);
      const requestOption = request.service === 'ANY' || !request.service ? 'Shop' : 'Rate';

      // Override the RequestOption based on whether we're shopping or rating a specific service
      upsRequest.RateRequest.Request.RequestOption = requestOption;

      const response = await this.httpClient.post<UpsRateResponse>(
        `${this.baseUrl}/api/rating/v2403/Shop`,
        upsRequest,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            transId: `cybership-${Date.now()}`,
            transactionSrc: 'cybership',
          },
        }
      );

      const quotes = this.parseResponse(response.data, request.currencyCode ?? 'USD');
      return { ok: true, data: quotes };
    } catch (error) {
      if (error instanceof CarrierServiceError) {
        return {
          ok: false,
          error: {
            code: error.code,
            message: error.message,
            httpStatus: error.httpStatus,
            raw: error.raw,
          },
        };
      }

      return {
        ok: false,
        error: {
          code: 'UNKNOWN',
          message: `Unexpected error: ${(error as Error).message}`,
          raw: error,
        },
      };
    }
  }

  // ─── Request Builder ────────────────────────────────────────────────────────

  buildRequest(request: RateRequest): UpsRateRequest {
    return {
      RateRequest: {
        Request: {
          SubVersion: '2403',
          RequestOption: 'Shop', // overridden in getRates()
          TransactionReference: { CustomerContext: 'cybership-rate-request' },
        },
        Shipment: {
          Shipper: {
            ...this.toUpsParty(request.shipper),
            ShipperNumber: this.accountNumber,
          },
          ShipTo: this.toUpsParty(request.recipient),
          ShipFrom: this.toUpsParty(request.shipper),
          ...(request.service && request.service !== 'ANY'
            ? { Service: { Code: this.mapServiceCode(request.service) } }
            : {}),
          Package: request.packages.map(this.toUpsPackage.bind(this)),
          ShipmentRatingOptions: { NegotiatedRatesIndicator: '1' },
        },
      },
    };
  }

  private toUpsParty(address: Address): UpsParty {
    return {
      Name: address.name ?? address.company,
      Address: {
        AddressLine: [
          address.street1,
          ...(address.street2 ? [address.street2] : []),
        ],
        City: address.city,
        StateProvinceCode: address.state,
        PostalCode: address.postalCode,
        CountryCode: address.countryCode,
      },
      ...(address.phone ? { Phone: { Number: address.phone } } : {}),
    };
  }

  private toUpsPackage(pkg: Package): UpsPackage {
    return {
      PackagingType: { Code: '02', Description: 'Package' }, // 02 = customer packaging
      ...(pkg.lengthValue && pkg.widthValue && pkg.heightValue
        ? {
            Dimensions: {
              UnitOfMeasurement: { Code: pkg.dimensionUnit ?? 'IN' },
              Length: pkg.lengthValue.toString(),
              Width: pkg.widthValue.toString(),
              Height: pkg.heightValue.toString(),
            },
          }
        : {}),
      PackageWeight: {
        UnitOfMeasurement: { Code: pkg.weightUnit },
        Weight: pkg.weightValue.toString(),
      },
      ...(pkg.declaredValue
        ? {
            PackageServiceOptions: {
              InsuredValue: {
                CurrencyCode: pkg.declaredValueCurrency ?? 'USD',
                MonetaryValue: pkg.declaredValue.toString(),
              },
            },
          }
        : {}),
    };
  }

  private mapServiceCode(service: string): string {
    const code = SERVICE_CODE_MAP[service];
    if (!code) throw new CarrierServiceError('INVALID_REQUEST', `Unknown service code: ${service}`);
    return code;
  }

  // ─── Response Parser ────────────────────────────────────────────────────────

  parseResponse(raw: UpsRateResponse, currencyCode: string): RateQuote[] {
    const rateResponse = raw?.RateResponse;
    if (!rateResponse) {
      throw new ParseError('Unexpected UPS response shape — missing RateResponse', raw);
    }

    const status = rateResponse.Response?.ResponseStatus?.Code;
    if (status !== '1') {
      throw new CarrierServiceError(
        'CARRIER_ERROR',
        `UPS returned non-success status: ${rateResponse.Response?.ResponseStatus?.Description}`,
        { raw }
      );
    }

    // UPS returns a single object if only one shipment, or an array if multiple
    const shipments = rateResponse.RatedShipment
      ? Array.isArray(rateResponse.RatedShipment)
        ? rateResponse.RatedShipment
        : [rateResponse.RatedShipment]
      : [];

    if (shipments.length === 0) {
      throw new CarrierServiceError('RATE_NOT_FOUND', 'UPS returned no rated shipments', { raw });
    }

    return shipments.map((shipment) => this.toRateQuote(shipment, currencyCode));
  }

  private toRateQuote(shipment: UpsRatedShipment, fallbackCurrency: string): RateQuote {
    // Prefer negotiated rates if available
    const totalCharge = shipment.NegotiatedRateCharges?.TotalCharge ?? shipment.TotalCharges;
    const currency = totalCharge.CurrencyCode ?? fallbackCurrency;
    const serviceCode = shipment.Service.Code;

    const charges: ChargeDetail[] = [
      {
        type: 'TRANSPORTATION',
        amount: parseFloat(shipment.TransportationCharges.MonetaryValue),
        currencyCode: shipment.TransportationCharges.CurrencyCode,
      },
    ];

    const svcOptions = parseFloat(shipment.ServiceOptionsCharges.MonetaryValue);
    if (svcOptions > 0) {
      charges.push({
        type: 'SERVICE_OPTIONS',
        amount: svcOptions,
        currencyCode: shipment.ServiceOptionsCharges.CurrencyCode,
      });
    }

    return {
      carrier: 'UPS',
      serviceCode,
      serviceName: UPS_SERVICE_NAMES[serviceCode] ?? `UPS Service ${serviceCode}`,
      totalCharge: parseFloat(totalCharge.MonetaryValue),
      currencyCode: currency,
      transitDays: shipment.GuaranteedDelivery
        ? parseInt(shipment.GuaranteedDelivery.BusinessDaysInTransit, 10)
        : undefined,
      deliveryDate: shipment.GuaranteedDelivery?.DeliveryByTime,
      charges,
    };
  }
}
