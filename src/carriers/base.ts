import type { RateRequest, RateQuote, CarrierResult } from '../types/domain';

/**
 * Every carrier adapter implements this interface.
 * The service layer depends only on this contract.
 */
export interface CarrierAdapter {
  /** Short carrier identifier, e.g. "ups", "fedex" */
  readonly carrierId: string;

  /**
   * Fetch rate quote(s) for a shipment.
   * Returns all available services when request.service === 'ANY'.
   */
  getRates(request: RateRequest): Promise<CarrierResult<RateQuote[]>>;
}
