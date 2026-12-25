import type { SupplierHotel } from '../types/hotel';

const supplierAHotels: SupplierHotel[] = [
  { hotelId: 'a-del-1', name: 'Holtin', price: 6000, city: 'delhi', commissionPct: 10 },
  { hotelId: 'a-del-2', name: 'Radison', price: 5900, city: 'delhi', commissionPct: 13 },
  { hotelId: 'a-del-3', name: 'Taj Palace', price: 12000, city: 'delhi', commissionPct: 15 },
  { hotelId: 'a-del-4', name: 'The Leela', price: 15000, city: 'delhi', commissionPct: 12 },
  { hotelId: 'a-del-5', name: 'The Oberoi', price: 21000, city: 'delhi', commissionPct: 16 },
  { hotelId: 'a-mum-1', name: 'Marine Plaza', price: 9800, city: 'mumbai', commissionPct: 11 },
  { hotelId: 'a-mum-2', name: 'Trident Nariman Point', price: 14500, city: 'mumbai', commissionPct: 14 },
];

const supplierBHotels: SupplierHotel[] = [
  { hotelId: 'b-del-1', name: 'Holtin', price: 5340, city: 'delhi', commissionPct: 20 },
  { hotelId: 'b-del-2', name: 'Radison', price: 6200, city: 'delhi', commissionPct: 18 },
  { hotelId: 'b-del-3', name: 'Taj Palace', price: 11800, city: 'delhi', commissionPct: 11 },
  { hotelId: 'b-del-4', name: 'ITC Maurya', price: 9000, city: 'delhi', commissionPct: 17 },
  { hotelId: 'b-del-5', name: 'The Oberoi', price: 19500, city: 'delhi', commissionPct: 19 },
  { hotelId: 'b-mum-1', name: 'Marine Plaza', price: 9200, city: 'mumbai', commissionPct: 16 },
  { hotelId: 'b-mum-2', name: 'The Taj Mahal Palace', price: 18000, city: 'mumbai', commissionPct: 12 },
];

export function getMockSupplierHotels(supplier: 'A' | 'B', city: string): SupplierHotel[] {
  const source = supplier === 'A' ? supplierAHotels : supplierBHotels;
  return source.filter((hotel) => hotel.city === city);
}
