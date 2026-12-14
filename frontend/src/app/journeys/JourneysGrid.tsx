'use client';

import React, { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { fetchPackages } from '@/lib/packages';
import { TravelPackage } from './PackageData';
import PackageCard from './PackageCard';

interface JourneysGridProps {
  initialPackages: TravelPackage[];
}

export default function JourneysGrid({ initialPackages }: JourneysGridProps) {
  const [packages, setPackages] = useState<TravelPackage[]>(initialPackages);

  useEffect(() => {
    setPackages(initialPackages);
  }, [initialPackages]);

  useEffect(() => {
    let active = true;

    const refresh = async () => {
      const latest = await fetchPackages();
      if (active) {
        setPackages(latest);
      }
    };

    refresh();

    const channel = supabase
      .channel('public-packages-live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'packages' },
        () => {
          refresh();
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
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 items-start">
        {packages.map((pkg, idx) => (
          <PackageCard key={pkg.id} pkg={pkg} index={idx} />
        ))}
      </div>
    </section>
  );
}
