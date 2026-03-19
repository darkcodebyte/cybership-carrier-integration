import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { UpsRateAdapter } from '../src/carriers/ups/rateAdapter';
import { UpsAuthManager } from '../src/carriers/ups/auth';
import rateSuccess from './fixtures/ups-rate-success.json';
import rateError from './fixtures/ups-rate-error.json';
import tokenSuccess from './fixtures/ups-token-success.json';
import type { RateRequest } from '../src/types/domain';
import { createHttpClient } from '../src/http/client';

const BASE_URL = 'https://onlinetools.ups.com';
const AUTH_URL = `${BASE_URL}/security/v1/oauth/token`;
const RATE_URL = `${BASE_URL}/api/rating/v2403/Shop`;

const sampleRequest: RateRequest = {
  shipper: {
    name: 'Test Shipper',
    street1: '100 Commerce Dr',
    city: 'Atlanta',
    state: 'GA',
    postalCode: '30301',
    countryCode: 'US',
  },
  recipient: {
    name: 'Test Recipient',
    street1: '456 Main St',
    city: 'Los Angeles',
    state: 'CA',
    postalCode: '90001',
    countryCode: 'US',
  },
  packages: [
    {
      weightValue: 5,
      weightUnit: 'LBS',
      lengthValue: 12,
      widthValue: 8,
      heightValue: 6,
      dimensionUnit: 'IN',
    },
  ],
  service: 'ANY',
  currencyCode: 'USD',
};

describe('UpsRateAdapter', () => {
  let mock: MockAdapter;
  let httpClient: ReturnType<typeof axios.create>;
  let authManager: UpsAuthManager;
  let adapter: UpsRateAdapter;

  beforeEach(() => {
    httpClient = createHttpClient({ baseURL: BASE_URL });
    mock = new MockAdapter(httpClient);
    authManager = new UpsAuthManager(httpClient, 'test-id', 'test-secret', AUTH_URL);
    adapter = new UpsRateAdapter(httpClient, authManager, '123456789', BASE_URL);

    // Default: auth always succeeds
    mock.onPost(AUTH_URL).reply(200, {
      ...tokenSuccess,
      issued_at: Date.now().toString(),
    });
  });

  afterEach(() => mock.restore());

  // ─── Request Building ──────────────────────────────────────────────────────

  it('should build a valid UPS rate request from domain model', () => {
    const built = adapter.buildRequest(sampleRequest);

    const shipment = built.RateRequest.Shipment;
    expect(shipment.ShipTo.Address.City).toBe('Los Angeles');
    expect(shipment.ShipTo.Address.StateProvinceCode).toBe('CA');
    expect(shipment.Shipper.ShipperNumber).toBe('123456789');
    expect(shipment.Package[0].PackageWeight.Weight).toBe('5');
    expect(shipment.Package[0].PackageWeight.UnitOfMeasurement.Code).toBe('LBS');
    expect(shipment.Package[0].Dimensions?.Length).toBe('12');
  });

  it('should set Service code when a specific service is requested', () => {
    const specificRequest = { ...sampleRequest, service: 'GROUND' as const };
    const built = adapter.buildRequest(specificRequest);
    expect(built.RateRequest.Shipment.Service?.Code).toBe('03');
  });

  it('should omit Service block when service is ANY', () => {
    const built = adapter.buildRequest(sampleRequest);
    expect(built.RateRequest.Shipment.Service).toBeUndefined();
  });

  // ─── Response Parsing ──────────────────────────────────────────────────────

  it('should parse a successful UPS rate response into RateQuote[]', () => {
    const quotes = adapter.parseResponse(rateSuccess as any, 'USD');

    expect(quotes).toHaveLength(2);

    const ground = quotes.find((q) => q.serviceCode === '03');
    expect(ground).toBeDefined();
    expect(ground!.serviceName).toBe('UPS Ground');
    // Should prefer negotiated rate
    expect(ground!.totalCharge).toBe(19.80);
    expect(ground!.currencyCode).toBe('USD');
    expect(ground!.transitDays).toBe(5);

    const secondDay = quotes.find((q) => q.serviceCode === '02');
    expect(secondDay).toBeDefined();
    expect(secondDay!.totalCharge).toBe(45.00);
    expect(secondDay!.deliveryDate).toBe('23:00');
  });

  it('should throw ParseError on malformed response', () => {
    expect(() => adapter.parseResponse({} as any, 'USD')).toThrow(
      expect.objectContaining({ code: 'PARSE_ERROR' })
    );
  });

  it('should throw CarrierError when ResponseStatus is not 1', () => {
    const badResponse = {
      RateResponse: {
        Response: {
          ResponseStatus: { Code: '0', Description: 'Failure' },
        },
        RatedShipment: [],
      },
    };
    expect(() => adapter.parseResponse(badResponse as any, 'USD')).toThrow(
      expect.objectContaining({ code: 'CARRIER_ERROR' })
    );
  });

  // ─── End-to-End getRates ───────────────────────────────────────────────────

  it('should return ok:true with quotes on a successful API call', async () => {
    mock.onPost(RATE_URL).reply(200, rateSuccess);

    const result = await adapter.getRates(sampleRequest);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toHaveLength(2);
      expect(result.data[0].carrier).toBe('UPS');
    }
  });

  it('should return ok:false on a 4xx carrier error', async () => {
    mock.onPost(RATE_URL).reply(400, rateError);

    const result = await adapter.getRates(sampleRequest);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('INVALID_REQUEST');
      expect(result.error.httpStatus).toBe(400);
    }
  });

  it('should return ok:false on a 500 server error', async () => {
    mock.onPost(RATE_URL).reply(500, { message: 'Internal Server Error' });

    const result = await adapter.getRates(sampleRequest);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('CARRIER_ERROR');
      expect(result.error.httpStatus).toBe(500);
    }
  });

  it('should return ok:false on rate limit (429)', async () => {
    mock.onPost(RATE_URL).reply(429, { message: 'Too Many Requests' });

    const result = await adapter.getRates(sampleRequest);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('RATE_LIMITED');
    }
  });

  it('should return ok:false on network timeout', async () => {
    mock.onPost(RATE_URL).timeout();

    const result = await adapter.getRates(sampleRequest);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(['TIMEOUT', 'NETWORK_ERROR']).toContain(result.error.code);
    }
  });

  it('should return ok:false when auth fails', async () => {
    mock.onPost(AUTH_URL).reply(401, { error: 'invalid_client' });

    const result = await adapter.getRates(sampleRequest);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('AUTH_FAILED');
    }
  });
});
