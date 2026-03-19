import { createHttpClient } from '../../http/client';
import { config } from '../../config';
import { UpsAuthManager } from './auth';
import { UpsRateAdapter } from './rateAdapter';
import type { CarrierAdapter } from '../base';
import type { RateRequest, RateQuote, CarrierResult } from '../../types/domain';

export class UpsCarrierAdapter implements CarrierAdapter {
  public readonly carrierId = 'ups';

  private readonly authManager: UpsAuthManager;
  private readonly rateAdapter: UpsRateAdapter;

  constructor() {
    const httpClient = createHttpClient({ baseURL: config.ups.baseUrl });

    this.authManager = new UpsAuthManager(
      httpClient,
      config.ups.clientId,
      config.ups.clientSecret,
      config.ups.authUrl
    );

    this.rateAdapter = new UpsRateAdapter(
      httpClient,
      this.authManager,
      config.ups.accountNumber,
      config.ups.baseUrl
    );
  }

  async getRates(request: RateRequest): Promise<CarrierResult<RateQuote[]>> {
    return this.rateAdapter.getRates(request);
  }
}
