import axios from 'axios';
import MockAdapter from 'axios-mock-adapter';
import { ShippingService } from '../src/service';
import { CarrierRegistry } from '../src/carriers/registry';
import { UpsCarrierAdapter } from '../src/carriers/ups';
import rateSuccess from './fixtures/ups-rate-success.json';
import tokenSuccess from './fixtures/ups-token-success.json';
import type { RateRequest } from '../src/types/domain';

// We test ShippingService using a mock carrier adapter for isolation
import type { CarrierAdapter } from '../src/carriers/base';
import type { CarrierResult, RateQuote } from '../src/types/domain';

class MockCarrierAdapter implements CarrierAdapter {
  readonly carrierId = 'mock';
  private _result: CarrierResult<RateQuote[]> = {
    ok: true,
    data: [
      {
        carrier: 'MOCK',
        serviceCode: 'MOCK_GROUND',
        serviceName: 'Mock Ground',
        totalCharge: 10.0,
        currencyCode: 'USD',
        charges: [{ type: 'BASE', amount: 10.0, currencyCode: 'USD' }],
      },
    ],
  };

  setResult(result: CarrierResult<RateQuote[]>) {
    this._result = result;
  }

  async getRates(_request: RateRequest): Promise<CarrierResult<RateQuote[]>> {
    return this._result;
  }
}

const validRequest: RateRequest = {
  shipper: {
    street1: '100 Main St',
    city: 'Atlanta',
    state: 'GA',
    postalCode: '30301',
    countryCode: 'US',
  },
  recipient: {
    street1: '456 Oak Ave',
    city: 'Los Angeles',
    state: 'CA',
    postalCode: '90001',
    countryCode: 'US',
  },
  packages: [{ weightValue: 5, weightUnit: 'LBS' }],
};

describe('ShippingService', () => {
  let mockAdapter: MockCarrierAdapter;
  let registry: CarrierRegistry;
  let service: ShippingService;

  beforeEach(() => {
    mockAdapter = new MockCarrierAdapter();
    registry = new CarrierRegistry();
    registry.register(mockAdapter);
    service = new ShippingService(registry);
  });

  // ─── Input Validation ──────────────────────────────────────────────────────

  it('should return INVALID_REQUEST for a missing required field', async () => {
    const bad = { ...validRequest, shipper: { ...validRequest.shipper, postalCode: '' } };
    const result = await service.getRates('mock', bad);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('INVALID_REQUEST');
    }
  });

  it('should return INVALID_REQUEST for empty packages array', async () => {
    const result = await service.getRates('mock', { ...validRequest, packages: [] });
    expect(result.ok).toBe(false);
  });

  it('should return INVALID_REQUEST for invalid country code', async () => {
    const bad = {
      ...validRequest,
      recipient: { ...validRequest.recipient, countryCode: 'USA' }, // must be 2 chars
    };
    const result = await service.getRates('mock', bad);
    expect(result.ok).toBe(false);
  });

  it('should return INVALID_REQUEST for mismatched dimensions (only 2 of 3 provided)', async () => {
    const bad = {
      ...validRequest,
      packages: [
        { weightValue: 5, weightUnit: 'LBS' as const, lengthValue: 10, widthValue: 8 },
        // missing heightValue
      ],
    };
    const result = await service.getRates('mock', bad);
    expect(result.ok).toBe(false);
  });

  // ─── Happy Path ────────────────────────────────────────────────────────────

  it('should return ok:true with quotes on a valid request', async () => {
    const result = await service.getRates('mock', validRequest);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data[0].carrier).toBe('MOCK');
      expect(result.data[0].totalCharge).toBe(10.0);
    }
  });

  it('should return UNKNOWN for unregistered carrier', async () => {
    const result = await service.getRates('fedex', validRequest);
    expect(result.ok).toBe(false);
  });

  // ─── shopAllCarriers ───────────────────────────────────────────────────────

  it('should aggregate and sort quotes from all carriers', async () => {
    const mockB = new MockCarrierAdapter();
    // @ts-ignore — override readonly for test
    mockB.carrierId = 'mock2';
    mockB.setResult({
      ok: true,
      data: [
        {
          carrier: 'MOCK2',
          serviceCode: 'MOCK2_EXPRESS',
          serviceName: 'Mock2 Express',
          totalCharge: 5.0,
          currencyCode: 'USD',
          charges: [],
        },
      ],
    });
    registry.register(mockB);

    const result = await service.shopAllCarriers(validRequest);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toHaveLength(2);
      // Cheapest first
      expect(result.data[0].totalCharge).toBe(5.0);
      expect(result.data[1].totalCharge).toBe(10.0);
    }
  });

  it('should return ok:false when all carriers fail', async () => {
    mockAdapter.setResult({
      ok: false,
      error: { code: 'CARRIER_ERROR', message: 'down' },
    });

    const result = await service.shopAllCarriers(validRequest);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe('RATE_NOT_FOUND');
    }
  });
});
