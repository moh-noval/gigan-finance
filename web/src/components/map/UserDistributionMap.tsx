'use client';

/**
 * @file UserDistributionMap.tsx
 * @description Interactive Map component (Leaflet + OpenStreetMap) for the Gigan Finance
 * Developer / Main Admin Web Console.
 * Displays pin markers and proportional circles across Indonesia to visualize where
 * Gigan Finance users originate, with rich interactive popups listing the users in each region.
 */

import type * as LeafletTypes from 'leaflet';
import { Globe, Layers } from 'lucide-react';
import React, { useEffect, useRef } from 'react';
import type { RegionCluster } from '../../entities/adminUser';

export interface UserDistributionMapProps {
  /** Regional clusters with coordinates and user counts. */
  clusters: readonly RegionCluster[];
  /** Currently active province filter ('ALL' or province name). */
  selectedProvince: string;
}

/**
 * Renders an interactive Indonesia map with circle markers for every region where
 * Gigan Finance users are registered.
 */
export function UserDistributionMap({
  clusters,
  selectedProvince,
}: UserDistributionMapProps): React.JSX.Element {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<LeafletTypes.Map | null>(null);
  const layerGroupRef = useRef<LeafletTypes.LayerGroup | null>(null);

  /**
   * Initializes the Leaflet map instance once on client mount and updates markers
   * whenever `clusters` or `selectedProvince` changes.
   */
  useEffect(() => {
    let isMounted = true;

    async function initOrUpdateMap(): Promise<void> {
      if (!mapContainerRef.current) return;
      const L = await import('leaflet');
      if (!isMounted || !mapContainerRef.current) return;

      // Initialize map if not yet created
      if (!mapInstanceRef.current) {
        const map = L.map(mapContainerRef.current, {
          center: [-2.5489, 118.0149], // Center of Indonesia
          zoom: 5,
          minZoom: 4,
          maxZoom: 16,
          scrollWheelZoom: true,
        });

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; OpenStreetMap contributors • Gigan Finance GeoMonitor',
        }).addTo(map);

        layerGroupRef.current = L.layerGroup().addTo(map);
        mapInstanceRef.current = map;
      }

      const map = mapInstanceRef.current;
      const layerGroup = layerGroupRef.current;
      if (!map || !layerGroup) return;

      layerGroup.clearLayers();

      const visibleClusters =
        selectedProvince === 'ALL'
          ? clusters
          : clusters.filter((c) => c.province === selectedProvince);

      for (const cluster of visibleClusters) {
        const hasSuspended = cluster.suspendedUsers > 0;
        const radius = Math.min(28, 10 + cluster.totalUsers * 3);

        const marker = L.circleMarker([cluster.latitude, cluster.longitude], {
          radius,
          color: hasSuspended ? '#E11D48' : '#0F766E',
          weight: 2.5,
          fillColor: hasSuspended ? '#F43F5E' : '#14B8A6',
          fillOpacity: 0.72,
        });

        const sampleUsersHtml = cluster.users
          .slice(0, 5)
          .map(
            (u) =>
              `<li style="margin-bottom:3px;">
                <strong>${escapeHtml(u.fullName)}</strong>
                <span style="color:#64748B;">(${escapeHtml(u.whatsappNumber ?? u.email)})</span>
                ${
                  u.status === 'suspended'
                    ? '<span style="color:#E11D48;font-weight:700;">[SUSPENDED]</span>'
                    : ''
                }
              </li>`,
          )
          .join('');

        const popupHtml = `
          <div style="min-width:210px;font-family:system-ui,-apple-system,sans-serif;font-size:12px;line-height:1.45;">
            <div style="font-weight:800;font-size:13px;color:#0F172A;margin-bottom:2px;">
              ${escapeHtml(cluster.city)}, ${escapeHtml(cluster.province)}
            </div>
            <div style="color:#0D9488;font-weight:700;margin-bottom:6px;">
              Total: ${cluster.totalUsers} Pengguna (Aktif: ${cluster.activeUsers}${
                cluster.suspendedUsers > 0 ? `, Suspended: ${cluster.suspendedUsers}` : ''
              })
            </div>
            <ul style="padding-left:15px;margin:0;color:#334155;">
              ${sampleUsersHtml}
            </ul>
            ${
              cluster.users.length > 5
                ? `<div style="margin-top:4px;color:#64748B;font-size:11px;">+${
                    cluster.users.length - 5
                  } pengguna lainnya di daerah ini</div>`
                : ''
            }
          </div>
        `;

        marker.bindPopup(popupHtml);
        marker.addTo(layerGroup);
      }

      // Fly to filtered province or reset to all Indonesia
      if (selectedProvince !== 'ALL' && visibleClusters.length > 0) {
        const target = visibleClusters[0];
        map.flyTo([target.latitude, target.longitude], 8, { duration: 0.9 });
      } else {
        map.flyTo([-2.5489, 118.0149], 5, { duration: 0.9 });
      }
    }

    void initOrUpdateMap();

    return () => {
      isMounted = false;
    };
  }, [clusters, selectedProvince]);

  /**
   * Cleans up the Leaflet map instance when the component unmounts.
   */
  useEffect(() => {
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, []);

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
            <Globe className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Peta Sebaran Titik Daerah Pengguna (Indonesia Maps)
            </h2>
            <p className="text-xs text-slate-500">
              Klik titik lingkaran pada peta untuk melihat daftar pengguna di kota/daerah tersebut
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs font-semibold text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-teal-500 ring-2 ring-teal-700/30" />
            Daerah User Aktif
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-rose-500 ring-2 ring-rose-700/30" />
            Terdapat User Pelanggaran
          </span>
          <span className="hidden items-center gap-1 text-slate-400 sm:inline-flex">
            <Layers className="h-3.5 w-3.5" />
            {clusters.length} Titik Kota
          </span>
        </div>
      </div>

      {/* Map Canvas Container */}
      <div
        ref={mapContainerRef}
        className="z-10 h-[400px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
      />
    </div>
  );
}

/**
 * Escapes special HTML characters before injecting text into Leaflet popup templates.
 */
function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

