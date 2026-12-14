'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import {
  DEFAULT_PACKAGES_LAYOUT,
  fetchPackages,
  fetchPackagesLayout,
  PackageGridColumns,
  PackagesLayoutConfig,
  splitPackagesIntoRows,
} from '@/lib/packages';
import { TravelPackage } from './PackageData';
import PackageCard from './PackageCard';

interface JourneysGridProps {
  initialPackages: TravelPackage[];
  initialLayout?: PackagesLayoutConfig;
}

const UNIFORM_GRID_CLASS: Record<PackageGridColumns, string> = {
  2: 'grid grid-cols-1 md:grid-cols-2 gap-8 items-start',
  3: 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 items-start',
  4: 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 items-start',
};

const CUSTOM_ROW_CLASS: Record<number, string> = {
  1: 'grid grid-cols-1 gap-8 items-start max-w-xl mx-auto',
  2: 'grid grid-cols-1 md:grid-cols-2 gap-8 items-start',
  3: 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 items-start',
  4: 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-start',
  5: 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-5 items-start',
  6: 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-5 items-start',
};

export default function JourneysGrid({
  initialPackages,
  initialLayout = DEFAULT_PACKAGES_LAYOUT,
}: JourneysGridProps) {
  const [packages, setPackages] = useState<TravelPackage[]>(initialPackages);
  const [layout, setLayout] = useState<PackagesLayoutConfig>(initialLayout);

  useEffect(() => {
    setPackages(initialPackages);
  }, [initialPackages]);

  useEffect(() => {
    setLayout(initialLayout);
  }, [initialLayout]);

  useEffect(() => {
    let active = true;

    const refresh = async () => {
      const [latestPackages, latestLayout] = await Promise.all([
        fetchPackages(),
        fetchPackagesLayout(),
      ]);
      if (active) {
        setPackages(latestPackages);
        setLayout(latestLayout);
      }
    };

    refresh();

    const channel = supabase
      .channel('public-packages-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'packages' },
        () => {
          fetchPackages().then((latest) => {
            if (active) setPackages(latest);
          });
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'site_settings', filter: 'key=eq.packages_layout' },
        () => {
          fetchPackagesLayout().then((nextLayout) => {
            if (active) setLayout(nextLayout);
          });
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, []);

  if (packages.length === 0) {
    return (
      <section className="mb-24">
        <div className="bg-[#111416] border border-white/5 rounded-3xl p-12 text-center text-gray-400">
          <p className="text-lg font-medium text-white mb-2">New Signature Journeys Coming Soon</p>
          <p className="text-sm">Our travel architects are updating our curated itineraries. Please check back shortly or request a custom itinerary below.</p>
        </div>
      </section>
    );
  }

  if (layout.mode === 'custom' && layout.customRows.length > 0) {
    const rows = splitPackagesIntoRows(packages, layout.customRows);
    return (
      <section className="mb-24 space-y-8">
        {rows.map((row, rowIdx) => {
          const rowCols = Math.min(6, Math.max(1, layout.customRows[Math.min(rowIdx, layout.customRows.length - 1)] || 3));
          return (
            <div key={`row-${rowIdx}`} className={CUSTOM_ROW_CLASS[rowCols] || CUSTOM_ROW_CLASS[3]}>
              {row.items.map((pkg, idx) => (
                <PackageCard key={pkg.id} pkg={pkg} index={row.startIndex + idx} />
              ))}
            </div>
          );
        })}
      </section>
    );
  }

  return (
    <section className="mb-24">
      <div className={UNIFORM_GRID_CLASS[layout.columns] || UNIFORM_GRID_CLASS[3]}>
        {packages.map((pkg, idx) => (
          <PackageCard key={pkg.id} pkg={pkg} index={idx} />
        ))}
      </div>
    </section>
  );
}
