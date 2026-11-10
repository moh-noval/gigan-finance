/**
 * @file indonesianRegions.ts
 * @description Coordinate lookup table and helpers for Indonesian provinces and cities.
 * Used by the interactive Map component to place accurate regional pins even when
 * a user selected their region manually instead of via GPS.
 */

export interface CityCoord {
  province: string;
  city: string;
  latitude: number;
  longitude: number;
}

export const INDONESIAN_CITY_COORDS: readonly CityCoord[] = [
  { province: 'DKI Jakarta', city: 'Jakarta Pusat', latitude: -6.1805, longitude: 106.8284 },
  { province: 'DKI Jakarta', city: 'Jakarta Selatan', latitude: -6.2615, longitude: 106.8106 },
  { province: 'DKI Jakarta', city: 'Jakarta Barat', latitude: -6.1674, longitude: 106.7637 },
  { province: 'DKI Jakarta', city: 'Jakarta Timur', latitude: -6.225, longitude: 106.9004 },
  { province: 'DKI Jakarta', city: 'Jakarta Utara', latitude: -6.1214, longitude: 106.7741 },
  { province: 'Jawa Barat', city: 'Bandung', latitude: -6.9175, longitude: 107.6191 },
  { province: 'Jawa Barat', city: 'Bekasi', latitude: -6.2383, longitude: 106.9756 },
  { province: 'Jawa Barat', city: 'Depok', latitude: -6.4025, longitude: 106.7942 },
  { province: 'Jawa Barat', city: 'Bogor', latitude: -6.5971, longitude: 106.806 },
  { province: 'Banten', city: 'Tangerang', latitude: -6.1783, longitude: 106.6319 },
  { province: 'Banten', city: 'Tangerang Selatan', latitude: -6.2886, longitude: 106.7179 },
  { province: 'Banten', city: 'Serang', latitude: -6.1104, longitude: 106.1503 },
  { province: 'Jawa Tengah', city: 'Semarang', latitude: -6.9667, longitude: 110.4167 },
  { province: 'Jawa Tengah', city: 'Surakarta (Solo)', latitude: -7.5755, longitude: 110.8243 },
  { province: 'DI Yogyakarta', city: 'Yogyakarta', latitude: -7.7956, longitude: 110.3695 },
  { province: 'Jawa Timur', city: 'Surabaya', latitude: -7.2575, longitude: 112.7521 },
  { province: 'Jawa Timur', city: 'Malang', latitude: -7.9666, longitude: 112.6326 },
  { province: 'Bali', city: 'Denpasar', latitude: -8.6705, longitude: 115.2126 },
  { province: 'Sumatera Utara', city: 'Medan', latitude: 3.5952, longitude: 98.6722 },
  { province: 'Sumatera Barat', city: 'Padang', latitude: -0.9471, longitude: 100.4172 },
  { province: 'Riau', city: 'Pekanbaru', latitude: 0.5071, longitude: 101.4478 },
  { province: 'Kepulauan Riau', city: 'Batam', latitude: 1.0456, longitude: 104.0305 },
  { province: 'Sumatera Selatan', city: 'Palembang', latitude: -2.9761, longitude: 104.7754 },
  { province: 'Lampung', city: 'Bandar Lampung', latitude: -5.3971, longitude: 105.2668 },
  { province: 'Kalimantan Barat', city: 'Pontianak', latitude: -0.0263, longitude: 109.3425 },
  { province: 'Kalimantan Selatan', city: 'Banjarmasin', latitude: -3.3194, longitude: 114.5908 },
  { province: 'Kalimantan Timur', city: 'Samarinda', latitude: -0.5022, longitude: 117.1536 },
  { province: 'Kalimantan Timur', city: 'Balikpapan', latitude: -1.2379, longitude: 116.8529 },
  { province: 'Sulawesi Selatan', city: 'Makassar', latitude: -5.1477, longitude: 119.4327 },
  { province: 'Sulawesi Tengah', city: 'Palu', latitude: -0.8917, longitude: 119.8707 },
  { province: 'Sulawesi Tenggara', city: 'Kendari', latitude: -3.9985, longitude: 122.513 },
  { province: 'Sulawesi Utara', city: 'Manado', latitude: 1.4748, longitude: 124.8421 },
  { province: 'Nusa Tenggara Barat', city: 'Mataram', latitude: -8.5833, longitude: 116.1167 },
  { province: 'Nusa Tenggara Timur', city: 'Kupang', latitude: -10.1772, longitude: 123.607 },
  { province: 'Maluku', city: 'Ambon', latitude: -3.6954, longitude: 128.1814 },
  { province: 'Papua', city: 'Jayapura', latitude: -2.5916, longitude: 140.669 },
];

/**
 * Resolves valid latitude & longitude for a user record.
 * If the user has exact GPS coordinates, returns them directly; otherwise looks up
 * the coordinates by city, province, or address keywords.
 */
export function resolveUserCoordinates(input: {
  latitude?: number | null;
  longitude?: number | null;
  province?: string | null;
  city?: string | null;
  address?: string | null;
}): { latitude: number; longitude: number; resolvedProvince: string; resolvedCity: string } {
  if (
    typeof input.latitude === 'number' &&
    typeof input.longitude === 'number' &&
    !Number.isNaN(input.latitude) &&
    !Number.isNaN(input.longitude) &&
    (input.latitude !== 0 || input.longitude !== 0)
  ) {
    return {
      latitude: input.latitude,
      longitude: input.longitude,
      resolvedProvince: input.province || 'Indonesia',
      resolvedCity: input.city || 'Lokasi GPS',
    };
  }

  const searchCity = (input.city ?? '').toLowerCase();
  const searchProv = (input.province ?? '').toLowerCase();
  const searchAddr = (input.address ?? '').toLowerCase();

  // 1. Match by City name
  if (searchCity) {
    const byCity = INDONESIAN_CITY_COORDS.find(
      (c) =>
        c.city.toLowerCase() === searchCity ||
        searchCity.includes(c.city.toLowerCase()),
    );
    if (byCity) {
      return {
        latitude: byCity.latitude,
        longitude: byCity.longitude,
        resolvedProvince: input.province || byCity.province,
        resolvedCity: input.city || byCity.city,
      };
    }
  }

  // 2. Match by Province name
  if (searchProv) {
    const byProv = INDONESIAN_CITY_COORDS.find(
      (c) =>
        c.province.toLowerCase() === searchProv ||
        searchProv.includes(c.province.toLowerCase()),
    );
    if (byProv) {
      return {
        latitude: byProv.latitude,
        longitude: byProv.longitude,
        resolvedProvince: input.province || byProv.province,
        resolvedCity: input.city || byProv.city,
      };
    }
  }

  // 3. Infer from free-text address if legacy user registered before region picker existed
  for (const item of INDONESIAN_CITY_COORDS) {
    if (
      searchAddr.includes(item.city.toLowerCase()) ||
      searchAddr.includes(item.province.toLowerCase())
    ) {
      return {
        latitude: item.latitude,
        longitude: item.longitude,
        resolvedProvince: input.province || item.province,
        resolvedCity: input.city || item.city,
      };
    }
  }

  // Default fallback: Jakarta Pusat
  return {
    latitude: -6.1805,
    longitude: 106.8284,
    resolvedProvince: input.province || 'DKI Jakarta',
    resolvedCity: input.city || 'Jakarta Pusat',
  };
}

