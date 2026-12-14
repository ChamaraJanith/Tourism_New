'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import {
  fetchPackages,
  fetchPackagesGridColumns,
  PackageGridColumns,
} from '@/lib/packages';
import { TravelPackage } from './PackageData';
import PackageCard from './PackageCard';

interface JourneysGridProps {
  initialPackages: TravelPackage[];
  initialColumns?: PackageGridColumns;
}

const GRID_CLASS_BY_COLUMNS: Record<PackageGridColumns, string> = {
  2: 'grid grid-cols-1 md:grid-cols-2 gap-8 items-start',
  3: 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 items-start',
  4: 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 items-start',
};

export default function JourneysGrid({
  initialPackages,
  initialColumns = 3,
}: JourneysGridProps) {
  const [packages, setPackages] = useState<TravelPackage[]>(initialPackages);
  const [columns, setColumns] = useState<PackageGridColumns>(initialColumns);

  useEffect(() => {
    setPackages(initialPackages);
  }, [initialPackages]);

  useEffect(() => {
    setColumns(initialColumns);
  }, [initialColumns]);

  useEffect(() => {
    let active = true;

    const refresh = async () => {
      const [latestPackages, latestColumns] = await Promise.all([
        fetchPackages(),
        fetchPackagesGridColumns(),
      ]);
      if (active) {
        setPackages(latestPackages);
        setColumns(latestColumns);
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
          fetchPackagesGridColumns().then((cols) => {
            if (active) setColumns(cols);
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

  return (
    <section className="mb-24">
      <div className={GRID_CLASS_BY_COLUMNS[columns] || GRID_CLASS_BY_COLUMNS[3]}>
        {packages.map((pkg, idx) => (
          <PackageCard key={pkg.id} pkg={pkg} index={idx} />
        ))}
      </div>
    </section>
  );
}
