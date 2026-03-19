import type { CarrierAdapter } from './base';

/**
 * CarrierRegistry holds all registered carrier adapters.
 * Inject adapters at startup; query them by carrierId.
 */
export class CarrierRegistry {
  private readonly adapters = new Map<string, CarrierAdapter>();

  register(adapter: CarrierAdapter): void {
    if (this.adapters.has(adapter.carrierId)) {
      throw new Error(`Carrier '${adapter.carrierId}' is already registered`);
    }
    this.adapters.set(adapter.carrierId, adapter);
  }

  get(carrierId: string): CarrierAdapter {
    const adapter = this.adapters.get(carrierId.toLowerCase());
    if (!adapter) {
      throw new Error(
        `No adapter registered for carrier '${carrierId}'. ` +
          `Registered: [${Array.from(this.adapters.keys()).join(', ')}]`
      );
    }
    return adapter;
  }

  getAll(): CarrierAdapter[] {
    return Array.from(this.adapters.values());
  }

  has(carrierId: string): boolean {
    return this.adapters.has(carrierId.toLowerCase());
  }
}
