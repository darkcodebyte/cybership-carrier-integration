import { CarrierRegistry } from './carriers/registry';
import { UpsCarrierAdapter } from './carriers/ups';
import { RateRequestSchema } from './validation/schemas';
import { ValidationError } from './errors';
import type { RateRequest, RateQuote, CarrierResult } from './types/domain';
import { ZodError } from 'zod';

export class ShippingService {
  private readonly registry: CarrierRegistry;

  constructor(registry?: CarrierRegistry) {
    this.registry = registry ?? this.buildDefaultRegistry();
  }

  /**
   * Fetch rates from a specific carrier.
   * Validates the request before dispatching to the adapter.
   */
  async getRates(
    carrierId: string,
    request: RateRequest
  ): Promise<CarrierResult<RateQuote[]>> {
    try {
      const validated = RateRequestSchema.parse(request);
      const adapter = this.registry.get(carrierId);
      return adapter.getRates(validated as RateRequest);
    } catch (error) {
      if (error instanceof ZodError) {
        const messages = error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join('; ');
        return {
          ok: false,
          error: {
            code: 'INVALID_REQUEST',
            message: `Validation failed: ${messages}`,
            raw: error.errors,
          },
        };
      }

      if (error instanceof ValidationError) {
        return {
          ok: false,
          error: { code: error.code, message: error.message, raw: error.raw },
        };
      }

      return {
        ok: false,
        error: {
          code: 'UNKNOWN',
          message: (error as Error).message,
          raw: error,
        },
      };
    }
  }

  /**
   * Shop all registered carriers for the best rate.
   * Returns a flat list of all quotes, sorted by price ascending.
   */
  async shopAllCarriers(request: RateRequest): Promise<CarrierResult<RateQuote[]>> {
    try {
      const validated = RateRequestSchema.parse(request);
      const adapters = this.registry.getAll();

      const results = await Promise.allSettled(
        adapters.map((adapter) => adapter.getRates(validated as RateRequest))
      );

      const allQuotes: RateQuote[] = [];
      const errors: string[] = [];

      for (const result of results) {
        if (result.status === 'fulfilled') {
          if (result.value.ok) {
            allQuotes.push(...result.value.data);
          } else {
            errors.push(result.value.error.message);
          }
        } else {
          errors.push(result.reason?.message ?? 'Unknown error');
        }
      }

      if (allQuotes.length === 0) {
        return {
          ok: false,
          error: {
            code: 'RATE_NOT_FOUND',
            message: `No rates available from any carrier. Errors: ${errors.join('; ')}`,
          },
        };
      }

      // Sort by total charge ascending
      allQuotes.sort((a, b) => a.totalCharge - b.totalCharge);
      return { ok: true, data: allQuotes };
    } catch (error) {
      if (error instanceof ZodError) {
        return {
          ok: false,
          error: {
            code: 'INVALID_REQUEST',
            message: `Validation failed: ${error.errors.map((e) => e.message).join('; ')}`,
          },
        };
      }

      return {
        ok: false,
        error: { code: 'UNKNOWN', message: (error as Error).message },
      };
    }
  }

  private buildDefaultRegistry(): CarrierRegistry {
    const registry = new CarrierRegistry();
    registry.register(new UpsCarrierAdapter());
    return registry;
  }
}
