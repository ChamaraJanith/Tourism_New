import { supabase } from '@/lib/supabase';
import { PACKAGES, PackageItineraryItem, TravelPackage } from '@/app/journeys/PackageData';

export interface SupabasePackageRow {
  id: string;
  display_order: number;
  title: string;
  duration: string;
  description: string;
  images: string[] | null;
  includes: string[] | null;
  ideal_for: string | null;
  itinerary: PackageItineraryItem[] | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export function mapPackageRow(row: SupabasePackageRow): TravelPackage {
  const validItinerary = Array.isArray(row.itinerary) && row.itinerary.length > 0
    ? row.itinerary.filter((item) => item && (item.day || item.title))
    : undefined;

  return {
    id: row.id,
    displayOrder: row.display_order,
    title: row.title,
    duration: row.duration,
    description: row.description,
    images: Array.isArray(row.images) ? row.images.filter(Boolean) : [],
    includes: Array.isArray(row.includes) ? row.includes.filter(Boolean) : [],
    idealFor: row.ideal_for || '',
    itinerary: validItinerary,
    isActive: row.is_active,
  };
}

export async function fetchPackages(): Promise<TravelPackage[]> {
  try {
    const { data, error } = await supabase
      .from('packages')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error || !data) {
      return PACKAGES;
    }

    return (data as SupabasePackageRow[]).map(mapPackageRow);
  } catch {
    return PACKAGES;
  }
}

export type PackageGridColumns = 2 | 3 | 4;

export async function fetchPackagesGridColumns(): Promise<PackageGridColumns> {
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'packages_layout')
      .maybeSingle();

    if (error || !data?.value) {
      return 3;
    }

    const cols = Number((data.value as { columns?: unknown })?.columns);
    if (cols === 2 || cols === 3 || cols === 4) {
      return cols;
    }
    return 3;
  } catch {
    return 3;
  }
}
