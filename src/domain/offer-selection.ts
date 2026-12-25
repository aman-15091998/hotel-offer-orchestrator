import type { HotelOffer } from '../types/hotel';

/**
 * Deduplicates by trimmed, case-insensitive hotel name and keeps the lowest
 * priced offer. Supplier A wins exact-price ties because its offers are
 * processed first and equal prices do not replace the current selection.
 */
export function selectBestOffers(
  supplierAOffers: HotelOffer[],
  supplierBOffers: HotelOffer[],
): HotelOffer[] {
  const bestByName = new Map<string, HotelOffer>();

  for (const offer of [...supplierAOffers, ...supplierBOffers]) {
    const normalizedName = offer.name.trim().toLowerCase();
    if (!normalizedName) {
      throw new Error('Supplier returned a hotel with an empty name');
    }

    const currentBest = bestByName.get(normalizedName);
    if (!currentBest || offer.price < currentBest.price) {
      bestByName.set(normalizedName, offer);
    }
  }

  // Map preserves first-seen order (Supplier A first, then Supplier B-only hotels).
  return [...bestByName.values()];
}
