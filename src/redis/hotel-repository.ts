import { randomUUID } from 'node:crypto';
import type { RedisClientType } from 'redis';
import { env } from '../config/env';
import type { HotelOffer } from '../types/hotel';

function cityKey(city: string): string {
  return city.trim().toLowerCase().replace(/\s+/g, '-');
}

function redisKeys(city: string) {
  const prefix = `hotels:${cityKey(city)}`;
  return {
    priceIndex: `${prefix}:price-index`,
    details: `${prefix}:details`,
  };
}

/**
 * Replaces a city's Redis snapshot atomically. Versioned temporary keys prevent
 * readers from seeing a half-written combination of the sorted set and hash.
 */
export async function saveHotelsForCity(
  client: RedisClientType,
  city: string,
  hotels: HotelOffer[],
): Promise<void> {
  const keys = redisKeys(city);

  if (hotels.length === 0) {
    await client.multi().del([keys.priceIndex, keys.details]).exec();
    return;
  }

  const version = randomUUID();
  const tempPriceIndex = `${keys.priceIndex}:tmp:${version}`;
  const tempDetails = `${keys.details}:tmp:${version}`;
  const detailEntries = Object.fromEntries(
    hotels.map((hotel) => [hotel.name.trim().toLowerCase(), JSON.stringify(hotel)]),
  );
  const sortedSetEntries = hotels.map((hotel) => ({
    score: hotel.price,
    value: hotel.name.trim().toLowerCase(),
  }));

  await client
    .multi()
    .zAdd(tempPriceIndex, sortedSetEntries)
    .hSet(tempDetails, detailEntries)
    .expire(tempPriceIndex, env.redisCacheTtlSeconds)
    .expire(tempDetails, env.redisCacheTtlSeconds)
    .rename(tempPriceIndex, keys.priceIndex)
    .rename(tempDetails, keys.details)
    .exec();
}

/** Uses Redis ZRANGE ... BYSCORE; the application does not filter the full list. */
export async function getHotelsByPrice(
  client: RedisClientType,
  city: string,
  minPrice?: number,
  maxPrice?: number,
): Promise<HotelOffer[]> {
  const keys = redisKeys(city);
  const min = minPrice ?? '-inf';
  const max = maxPrice ?? '+inf';

  const hotelIds = await client.zRange(keys.priceIndex, min, max, { BY: 'SCORE' });
  if (hotelIds.length === 0) return [];

  const serializedHotels = await client.hmGet(keys.details, hotelIds);
  return serializedHotels
    .filter((value): value is string => value !== null)
    .map((value) => JSON.parse(value) as HotelOffer);
}
