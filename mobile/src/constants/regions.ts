/**
 * Data Provinsi & Kota/Kabupaten di Indonesia beserta titik koordinat tengah (latitude, longitude).
 * Digunakan saat registrasi pengguna (Pilih Daerah atau Deteksi Lokasi GPS terdekat)
 * serta untuk memetakan sebaran titik pengguna pada Peta Dashboard Developer/Admin.
 */

export interface RegionCity {
  city: string;
  latitude: number;
  longitude: number;
}

export interface RegionProvince {
  province: string;
  cities: readonly RegionCity[];
}

export const INDONESIAN_REGIONS: readonly RegionProvince[] = [
  {
    province: 'DKI Jakarta',
    cities: [
      { city: 'Jakarta Pusat', latitude: -6.1805, longitude: 106.8284 },
      { city: 'Jakarta Selatan', latitude: -6.2615, longitude: 106.8106 },
      { city: 'Jakarta Barat', latitude: -6.1674, longitude: 106.7637 },
      { city: 'Jakarta Timur', latitude: -6.225, longitude: 106.9004 },
      { city: 'Jakarta Utara', latitude: -6.1214, longitude: 106.9265 },
    ],
  },
  {
    province: 'Jawa Barat',
    cities: [
      { city: 'Kota Bandung', latitude: -6.9175, longitude: 107.6191 },
      { city: 'Kota Bekasi', latitude: -6.2383, longitude: 106.9756 },
      { city: 'Kota Bogor', latitude: -6.5971, longitude: 106.806 },
      { city: 'Kota Depok', latitude: -6.4025, longitude: 106.7942 },
      { city: 'Kota Cirebon', latitude: -6.732, longitude: 108.5523 },
      { city: 'Kab. Bandung', latitude: -7.0252, longitude: 107.5198 },
      { city: 'Kab. Karawang', latitude: -6.3227, longitude: 107.3376 },
    ],
  },
  {
    province: 'Banten',
    cities: [
      { city: 'Kota Tangerang', latitude: -6.1783, longitude: 106.6319 },
      { city: 'Kota Tangerang Selatan', latitude: -6.2886, longitude: 106.7179 },
      { city: 'Kota Serang', latitude: -6.1104, longitude: 106.164 },
      { city: 'Kota Cilegon', latitude: -6.0025, longitude: 106.0111 },
    ],
  },
  {
    province: 'Jawa Tengah',
    cities: [
      { city: 'Kota Semarang', latitude: -6.9667, longitude: 110.4167 },
      { city: 'Kota Surakarta (Solo)', latitude: -7.5755, longitude: 110.8243 },
      { city: 'Kota Magelang', latitude: -7.4797, longitude: 110.2177 },
      { city: 'Kab. Banyumas (Purwokerto)', latitude: -7.4244, longitude: 109.2302 },
      { city: 'Kota Tegal', latitude: -6.8694, longitude: 109.1402 },
    ],
  },
  {
    province: 'DI Yogyakarta',
    cities: [
      { city: 'Kota Yogyakarta', latitude: -7.7956, longitude: 110.3695 },
      { city: 'Kab. Sleman', latitude: -7.7162, longitude: 110.3556 },
      { city: 'Kab. Bantul', latitude: -7.8878, longitude: 110.3289 },
    ],
  },
  {
    province: 'Jawa Timur',
    cities: [
      { city: 'Kota Surabaya', latitude: -7.2575, longitude: 112.7521 },
      { city: 'Kota Malang', latitude: -7.9666, longitude: 112.6326 },
      { city: 'Kab. Sidoarjo', latitude: -7.4478, longitude: 112.7183 },
      { city: 'Kab. Gresik', latitude: -7.1566, longitude: 112.6555 },
      { city: 'Kota Kediri', latitude: -7.848, longitude: 112.0178 },
    ],
  },
  {
    province: 'Bali & Nusa Tenggara',
    cities: [
      { city: 'Kota Denpasar', latitude: -8.6705, longitude: 115.2126 },
      { city: 'Kab. Badung', latitude: -8.5819, longitude: 115.1771 },
      { city: 'Kota Mataram', latitude: -8.5833, longitude: 116.1167 },
      { city: 'Kota Kupang', latitude: -10.1772, longitude: 123.607 },
    ],
  },
  {
    province: 'Sumatera Utara',
    cities: [
      { city: 'Kota Medan', latitude: 3.5952, longitude: 98.6722 },
      { city: 'Kota Binjai', latitude: 3.6001, longitude: 98.4854 },
      { city: 'Kota Pematangsiantar', latitude: 2.9595, longitude: 99.0682 },
    ],
  },
  {
    province: 'Sumatera Barat & Riau',
    cities: [
      { city: 'Kota Padang', latitude: -0.9471, longitude: 100.4172 },
      { city: 'Kota Bukittinggi', latitude: -0.3056, longitude: 100.3692 },
      { city: 'Kota Pekanbaru', latitude: 0.5071, longitude: 101.4478 },
      { city: 'Kota Batam', latitude: 1.0456, longitude: 104.0305 },
    ],
  },
  {
    province: 'Sumatera Selatan & Lampung',
    cities: [
      { city: 'Kota Palembang', latitude: -2.9761, longitude: 104.7754 },
      { city: 'Kota Bandar Lampung', latitude: -5.3971, longitude: 105.2668 },
      { city: 'Kota Jambi', latitude: -1.6101, longitude: 103.6131 },
      { city: 'Kota Bengkulu', latitude: -3.7928, longitude: 102.2608 },
    ],
  },
  {
    province: 'Aceh',
    cities: [
      { city: 'Kota Banda Aceh', latitude: 5.5483, longitude: 95.3238 },
      { city: 'Kota Lhokseumawe', latitude: 5.1801, longitude: 97.1507 },
    ],
  },
  {
    province: 'Kalimantan Timur & Utara',
    cities: [
      { city: 'Kota Balikpapan', latitude: -1.2379, longitude: 116.8529 },
      { city: 'Kota Samarinda', latitude: -0.5022, longitude: 117.1536 },
      { city: 'Kota Bontang', latitude: 0.1333, longitude: 117.5 },
      { city: 'Kota Tarakan', latitude: 3.3, longitude: 117.6333 },
    ],
  },
  {
    province: 'Kalimantan Selatan, Tengah & Barat',
    cities: [
      { city: 'Kota Banjarmasin', latitude: -3.3194, longitude: 114.5908 },
      { city: 'Kota Banjarbaru', latitude: -3.442, longitude: 114.8321 },
      { city: 'Kota Palangka Raya', latitude: -2.2136, longitude: 113.9108 },
      { city: 'Kota Pontianak', latitude: -0.0263, longitude: 109.3425 },
    ],
  },
  {
    province: 'Sulawesi Selatan & Barat',
    cities: [
      { city: 'Kota Makassar', latitude: -5.1477, longitude: 119.4327 },
      { city: 'Kab. Gowa', latitude: -5.2039, longitude: 119.4518 },
      { city: 'Kab. Maros', latitude: -5.0057, longitude: 119.5724 },
      { city: 'Kota Parepare', latitude: -4.0135, longitude: 119.6255 },
      { city: 'Kota Palopo', latitude: -2.9926, longitude: 120.1969 },
      { city: 'Kab. Mamuju', latitude: -2.6778, longitude: 118.8865 },
    ],
  },
  {
    province: 'Sulawesi Tengah, Tenggara & Utara',
    cities: [
      { city: 'Kota Palu', latitude: -0.8917, longitude: 119.8707 },
      { city: 'Kota Kendari', latitude: -3.9985, longitude: 122.513 },
      { city: 'Kota Manado', latitude: 1.4748, longitude: 124.8421 },
      { city: 'Kota Gorontalo', latitude: 0.5435, longitude: 123.0568 },
    ],
  },
  {
    province: 'Maluku & Papua',
    cities: [
      { city: 'Kota Ambon', latitude: -3.6954, longitude: 128.1814 },
      { city: 'Kota Ternate', latitude: 0.7893, longitude: 127.3774 },
      { city: 'Kota Jayapura', latitude: -2.5337, longitude: 140.7181 },
      { city: 'Kota Sorong', latitude: -0.8762, longitude: 131.2558 },
    ],
  },
];

/**
 * Mencari Provinsi & Kota terdekat berdasarkan koordinat GPS (latitude, longitude).
 */
export function findNearestIndonesianRegion(
  latitude: number,
  longitude: number,
): { province: string; city: string; latitude: number; longitude: number } {
  let best = {
    province: INDONESIAN_REGIONS[0].province,
    city: INDONESIAN_REGIONS[0].cities[0].city,
    latitude,
    longitude,
  };
  let minDistanceSq = Number.POSITIVE_INFINITY;

  for (const prov of INDONESIAN_REGIONS) {
    for (const c of prov.cities) {
      const dLat = latitude - c.latitude;
      const dLon = longitude - c.longitude;
      const distSq = dLat * dLat + dLon * dLon;
      if (distSq < minDistanceSq) {
        minDistanceSq = distSq;
        best = {
          province: prov.province,
          city: c.city,
          latitude,
          longitude,
        };
      }
    }
  }
  return best;
}

