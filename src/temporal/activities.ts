import { env } from '../config/env';
import type { HotelOffer, SupplierHotel, SupplierName } from '../types/hotel';
import { redisClient } from '../redis/client';
import { saveHotelsForCity } from '../redis/hotel-repository';

async function fetchSupplierHotels(
  supplier: SupplierName,
  endpoint: 'supplierA' | 'supplierB',
  city: string,
): Promise<HotelOffer[]> {
  const url = `${env.supplierBaseUrl}/${endpoint}/hotels?city=${encodeURIComponent(city)}`;
  console.info(`[activity] requesting ${supplier} for city=${city}`);

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5_000) });
    if (!response.ok) {
      throw new Error(`${supplier} returned HTTP ${response.status}`);
    }

    const payload: unknown = await response.json();
    if (!Array.isArray(payload)) {
      throw new Error(`${supplier} returned an invalid response (expected an array)`);
    }

    return payload.map((item: SupplierHotel) => {
      if (
        !item ||
        typeof item.name !== 'string' ||
        !item.name.trim() ||
        typeof item.price !== 'number' ||
        !Number.isFinite(item.price) ||
        item.price < 0 ||
        typeof item.commissionPct !== 'number' ||
        !Number.isFinite(item.commissionPct)
      ) {
        throw new Error(`${supplier} returned an invalid hotel record`);
      }

      return {
        name: item.name.trim(),
        price: item.price,
        supplier,
        commissionPct: item.commissionPct,
      };
    });
  } catch (error) {
    console.error(`[activity] ${supplier} failed for city=${city}`, error);
    throw error;
  }
}

export function fetchSupplierAHotels(city: string): Promise<HotelOffer[]> {
  return fetchSupplierHotels('Supplier A', 'supplierA', city);
}

export function fetchSupplierBHotels(city: string): Promise<HotelOffer[]> {
  return fetchSupplierHotels('Supplier B', 'supplierB', city);
}

export async function persistHotels(city: string, hotels: HotelOffer[]): Promise<void> {
  console.info(`[activity] saving ${hotels.length} deduplicated hotels to Redis for city=${city}`);
  await saveHotelsForCity(redisClient, city, hotels);
}
