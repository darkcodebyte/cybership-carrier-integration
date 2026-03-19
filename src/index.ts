import { ShippingService } from './service';
import type { RateRequest } from './types/domain';

async function main() {
  const service = new ShippingService();

  const request: RateRequest = {
    shipper: {
      name: 'Cybership Warehouse',
      street1: '100 Commerce Dr',
      city: 'Atlanta',
      state: 'GA',
      postalCode: '30301',
      countryCode: 'US',
    },
    recipient: {
      name: 'Jane Doe',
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
  };

  console.log('Fetching UPS rates...\n');
  const result = await service.getRates('ups', request);

  if (result.ok) {
    console.log(`Found ${result.data.length} rate(s):\n`);
    for (const quote of result.data) {
      console.log(
        `  ${quote.serviceName.padEnd(30)} $${quote.totalCharge.toFixed(2)} ${quote.currencyCode}` +
          (quote.transitDays ? `  (${quote.transitDays} days)` : '')
      );
    }
  } else {
    console.error('Rate fetch failed:', result.error);
  }
}

main().catch(console.error);
