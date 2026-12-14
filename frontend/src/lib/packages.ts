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

export interface PackagesLayoutConfig {
  mode: 'uniform' | 'custom';
  columns: PackageGridColumns;
  customRows: number[];
}

export const DEFAULT_PACKAGES_LAYOUT: PackagesLayoutConfig = {
  mode: 'uniform',
  columns: 3,
  customRows: [4, 3, 3],
};

export function normalizePackagesLayout(raw: unknown): PackagesLayoutConfig {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_PACKAGES_LAYOUT;
  }

  const obj = raw as { mode?: unknown; columns?: unknown; customRows?: unknown };
  const colsNum = Number(obj.columns);
  const columns: PackageGridColumns =
    colsNum === 2 || colsNum === 3 || colsNum === 4 ? colsNum : 3;

  const customRows = Array.isArray(obj.customRows)
    ? obj.customRows
        .map((n) => Math.floor(Number(n)))
        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 6)
    : [];

  const mode: 'uniform' | 'custom' =
    obj.mode === 'custom' && customRows.length > 0 ? 'custom' : 'uniform';

  return {
    mode,
    columns,
    customRows: customRows.length > 0 ? customRows : DEFAULT_PACKAGES_LAYOUT.customRows,
  };
}

export function splitPackagesIntoRows<T>(items: T[], customRows: number[]): { items: T[]; startIndex: number }[] {
  const counts = customRows.filter((n) => Number.isFinite(n) && n >= 1 && n <= 6);
  if (counts.length === 0) {
    return items.length > 0 ? [{ items, startIndex: 0 }] : [];
  }

  const rows: { items: T[]; startIndex: number }[] = [];
  let cursor = 0;
  let rowIdx = 0;

  while (cursor < items.length) {
    const count = counts[Math.min(rowIdx, counts.length - 1)];
    rows.push({
      items: items.slice(cursor, cursor + count),
      startIndex: cursor,
    });
    cursor += count;
    rowIdx += 1;
  }

  return rows;
}

export async function fetchPackagesLayout(): Promise<PackagesLayoutConfig> {
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'packages_layout')
      .maybeSingle();

    if (error || !data?.value) {
      return DEFAULT_PACKAGES_LAYOUT;
    }

    return normalizePackagesLayout(data.value);
  } catch {
    return DEFAULT_PACKAGES_LAYOUT;
  }
}

export async function fetchPackagesGridColumns(): Promise<PackageGridColumns> {
  const layout = await fetchPackagesLayout();
  return layout.columns;
}
