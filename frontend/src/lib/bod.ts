import { supabase } from '@/lib/supabase';
import {
  AdvisoryMember,
  boardOfDirectors,
  globalRepresentatives,
} from '@/data/advisory-board';

export type BodCategory = 'director' | 'representative';
export type BodGridColumns = 2 | 3 | 4 | 5;

export interface BodLayoutConfig {
  mode: 'uniform' | 'custom';
  columns: BodGridColumns;
  customRows: number[];
}

export interface BoardMemberItem extends AdvisoryMember {
  id: string;
  category: BodCategory;
  displayOrder: number;
}

export const DEFAULT_BOD_LAYOUTS: Record<BodCategory, BodLayoutConfig> = {
  director: {
    mode: 'uniform',
    columns: 5,
    customRows: [4, 5],
  },
  representative: {
    mode: 'uniform',
    columns: 5,
    customRows: [3, 2],
  },
};

interface SupabaseBoardMemberRow {
  id: string;
  category: string;
  display_order: number;
  name: string;
  title: string;
  role: string;
  description: string;
  image: string;
  linkedin: string;
  is_active: boolean;
}

function mapFallbackMembers(list: AdvisoryMember[], category: BodCategory): BoardMemberItem[] {
  return list.map((m, idx) => ({
    ...m,
    id: `${category}-fallback-${idx + 1}`,
    category,
    displayOrder: idx + 1,
  }));
}

export function normalizeBodLayout(raw: unknown, category: BodCategory): BodLayoutConfig {
  const fallback = DEFAULT_BOD_LAYOUTS[category];
  if (!raw || typeof raw !== 'object') {
    return fallback;
  }

  const obj = raw as { mode?: unknown; columns?: unknown; customRows?: unknown };
  const colsNum = Number(obj.columns);
  const columns: BodGridColumns =
    colsNum === 2 || colsNum === 3 || colsNum === 4 || colsNum === 5
      ? colsNum
      : fallback.columns;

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
    customRows: customRows.length > 0 ? customRows : fallback.customRows,
  };
}

export function splitBodIntoRows<T>(
  items: T[],
  customRows: number[]
): { items: T[]; targetCols: number }[] {
  const counts = customRows.filter((n) => Number.isFinite(n) && n >= 1 && n <= 6);
  if (counts.length === 0) {
    return items.length > 0 ? [{ items, targetCols: 5 }] : [];
  }

  const rows: { items: T[]; targetCols: number }[] = [];
  let cursor = 0;
  let rowIdx = 0;

  while (cursor < items.length) {
    const count = counts[Math.min(rowIdx, counts.length - 1)];
    rows.push({
      items: items.slice(cursor, cursor + count),
      targetCols: count,
    });
    cursor += count;
    rowIdx += 1;
  }

  return rows;
}

export async function fetchBoardMembersAndLayouts(): Promise<{
  directors: BoardMemberItem[];
  representatives: BoardMemberItem[];
  bodLayout: BodLayoutConfig;
  repsLayout: BodLayoutConfig;
}> {
  const fallbackDirectors = mapFallbackMembers(boardOfDirectors, 'director');
  const fallbackReps = mapFallbackMembers(globalRepresentatives, 'representative');

  try {
    const [membersRes, settingsRes] = await Promise.all([
      supabase
        .from('board_members')
        .select('*')
        .eq('is_active', true)
        .order('display_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('site_settings')
        .select('key, value')
        .in('key', ['bod_layout', 'reps_layout']),
    ]);

    let directors = fallbackDirectors;
    let representatives = fallbackReps;

    if (!membersRes.error && Array.isArray(membersRes.data)) {
      const rows = membersRes.data as SupabaseBoardMemberRow[];
      const mapped = rows.map((row) => ({
        id: row.id,
        category: (row.category === 'representative' ? 'representative' : 'director') as BodCategory,
        displayOrder: row.display_order || 1,
        name: row.name,
        title: row.title,
        role: row.role || '',
        description: row.description || '',
        image: row.image || '',
        linkedin: row.linkedin || '',
      }));

      directors = mapped.filter((m) => m.category === 'director');
      representatives = mapped.filter((m) => m.category === 'representative');
    }

    let bodLayout = DEFAULT_BOD_LAYOUTS.director;
    let repsLayout = DEFAULT_BOD_LAYOUTS.representative;

    if (!settingsRes.error && Array.isArray(settingsRes.data)) {
      for (const row of settingsRes.data) {
        if (row.key === 'bod_layout') {
          bodLayout = normalizeBodLayout(row.value, 'director');
        } else if (row.key === 'reps_layout') {
          repsLayout = normalizeBodLayout(row.value, 'representative');
        }
      }
    }

    return { directors, representatives, bodLayout, repsLayout };
  } catch {
    return {
      directors: fallbackDirectors,
      representatives: fallbackReps,
      bodLayout: DEFAULT_BOD_LAYOUTS.director,
      repsLayout: DEFAULT_BOD_LAYOUTS.representative,
    };
  }
}
