export type SupplierName = 'Supplier A' | 'Supplier B';

/** Raw response returned by either mock supplier endpoint. */
export interface SupplierHotel {
  hotelId: string;
  name: string;
  price: number;
  city: string;
  commissionPct: number;
}

/** Normalized offer used by the workflow and exposed by the public API. */
export interface HotelOffer {
  name: string;
  price: number;
  supplier: SupplierName;
  commissionPct: number;
}

export interface SupplierHealth {
  status: 'up' | 'down';
}

export interface HotelWorkflowResult {
  city: string;
  hotels: HotelOffer[];
  suppliers: {
    supplierA: SupplierHealth;
    supplierB: SupplierHealth;
  };
  warnings: string[];
}
