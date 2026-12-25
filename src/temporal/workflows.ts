import { proxyActivities } from '@temporalio/workflow';
import type * as activities from './activities';
import { selectBestOffers } from '../domain/offer-selection';
import type { HotelOffer, HotelWorkflowResult } from '../types/hotel';

const {
  fetchSupplierAHotels,
  fetchSupplierBHotels,
  persistHotels,
} = proxyActivities<typeof activities>({
  startToCloseTimeout: '15 seconds',
  scheduleToCloseTimeout: '45 seconds',
  retry: {
    initialInterval: '1 second',
    maximumInterval: '3 seconds',
    backoffCoefficient: 2,
    maximumAttempts: 3,
  },
});

function errorMessage(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason);
}

export async function aggregateHotelOffers(city: string): Promise<HotelWorkflowResult> {
  // These activities are independent, so Temporal can execute them concurrently.
  const [supplierAResult, supplierBResult] = await Promise.allSettled([
    fetchSupplierAHotels(city),
    fetchSupplierBHotels(city),
  ]);

  const supplierAOffers: HotelOffer[] =
    supplierAResult.status === 'fulfilled' ? supplierAResult.value : [];
  const supplierBOffers: HotelOffer[] =
    supplierBResult.status === 'fulfilled' ? supplierBResult.value : [];

  if (supplierAResult.status === 'rejected' && supplierBResult.status === 'rejected') {
    throw new Error(
      `Both suppliers failed. Supplier A: ${errorMessage(supplierAResult.reason)}; ` +
        `Supplier B: ${errorMessage(supplierBResult.reason)}`,
    );
  }

  const hotels = selectBestOffers(supplierAOffers, supplierBOffers);
  await persistHotels(city, hotels);

  const warnings: string[] = [];
  if (supplierAResult.status === 'rejected') {
    warnings.push(`Supplier A unavailable: ${errorMessage(supplierAResult.reason)}`);
  }
  if (supplierBResult.status === 'rejected') {
    warnings.push(`Supplier B unavailable: ${errorMessage(supplierBResult.reason)}`);
  }

  return {
    city,
    hotels,
    suppliers: {
      supplierA: { status: supplierAResult.status === 'fulfilled' ? 'up' : 'down' },
      supplierB: { status: supplierBResult.status === 'fulfilled' ? 'up' : 'down' },
    },
    warnings,
  };
}
