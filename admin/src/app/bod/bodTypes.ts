import type { CSSProperties } from "react";

export type BodCategory = "director" | "representative";
export type BodGridColumns = 2 | 3 | 4 | 5;

export interface BodLayoutConfig {
  mode: "uniform" | "custom";
  columns: BodGridColumns;
  customRows: number[];
}

export interface BodImageFocus {
  x: number;
  y: number;
  zoom: number;
}

export const DEFAULT_BOD_IMAGE_FOCUS: BodImageFocus = {
  x: 50,
  y: 50,
  zoom: 1,
};

export function normalizeBodImageFocus(raw: unknown): BodImageFocus {
  if (!raw || typeof raw !== "object") {
    return DEFAULT_BOD_IMAGE_FOCUS;
  }
  const obj = raw as { x?: unknown; y?: unknown; zoom?: unknown };
  const x = Number(obj.x);
  const y = Number(obj.y);
  const zoom = Number(obj.zoom);
  return {
    x: Number.isFinite(x) ? Math.min(100, Math.max(0, x)) : 50,
    y: Number.isFinite(y) ? Math.min(100, Math.max(0, y)) : 50,
    zoom: Number.isFinite(zoom) ? Math.min(2.5, Math.max(1, zoom)) : 1,
  };
}

export function getBodImageStyle(focus?: BodImageFocus | null): CSSProperties {
  const f = normalizeBodImageFocus(focus);
  return {
    objectPosition: `${f.x}% ${f.y}%`,
    transform: f.zoom > 1 ? `scale(${f.zoom})` : undefined,
    transformOrigin: `${f.x}% ${f.y}%`,
  };
}

export interface AdminBoardMember {
  id: string;
  category: BodCategory;
  display_order: number;
  name: string;
  title: string;
  role: string;
  description: string;
  image: string;
  image_focus?: BodImageFocus | null;
  linkedin: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export const DEFAULT_BOD_LAYOUT: Record<BodCategory, BodLayoutConfig> = {
  director: {
    mode: "uniform",
    columns: 5,
    customRows: [4, 5],
  },
  representative: {
    mode: "uniform",
    columns: 5,
    customRows: [3, 2],
  },
};

export function bodLayoutSettingsKey(category: BodCategory): string {
  return category === "director" ? "bod_layout" : "reps_layout";
}

export function parseBodCustomPatternInput(input: string): number[] {
  return input
    .split(/[\s,\-x×/|]+/i)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => Math.floor(Number(part)))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 6);
}

export function normalizeBodLayout(raw: unknown, category: BodCategory): BodLayoutConfig {
  const fallback = DEFAULT_BOD_LAYOUT[category];
  if (!raw || typeof raw !== "object") {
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

  const mode: "uniform" | "custom" =
    obj.mode === "custom" && customRows.length > 0 ? "custom" : "uniform";

  return {
    mode,
    columns,
    customRows: customRows.length > 0 ? customRows : fallback.customRows,
  };
}

export function splitBodIntoRows<T>(
  items: T[],
  customRows: number[]
): { items: T[]; startIndex: number; targetCols: number }[] {
  const counts = customRows.filter((n) => Number.isFinite(n) && n >= 1 && n <= 6);
  if (counts.length === 0) {
    return items.length > 0 ? [{ items, startIndex: 0, targetCols: 5 }] : [];
  }

  const rows: { items: T[]; startIndex: number; targetCols: number }[] = [];
  let cursor = 0;
  let rowIdx = 0;

  while (cursor < items.length) {
    const count = counts[Math.min(rowIdx, counts.length - 1)];
    rows.push({
      items: items.slice(cursor, cursor + count),
      startIndex: cursor,
      targetCols: count,
    });
    cursor += count;
    rowIdx += 1;
  }

  return rows;
}

export function resolvePreviewImageUrl(src: string): string {
  if (!src) return "";
  if (src.startsWith("http://") || src.startsWith("https://") || src.startsWith("data:")) {
    return src;
  }
  const frontendBase = (process.env.NEXT_PUBLIC_FRONTEND_URL || "http://localhost:3000").replace(/\/$/, "");
  return `${frontendBase}${src.startsWith("/") ? src : `/${src}`}`;
}

export const BOD_SQL_SETUP = `-- Run this once in your Supabase SQL Editor:
CREATE TABLE IF NOT EXISTS public.board_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL DEFAULT 'director',
  display_order INTEGER NOT NULL DEFAULT 1,
  name TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT 'Director',
  role TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '',
  image_focus JSONB NOT NULL DEFAULT '{"x": 50, "y": 50, "zoom": 1}'::jsonb,
  linkedin TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.board_members
ADD COLUMN IF NOT EXISTS image_focus JSONB NOT NULL DEFAULT '{"x": 50, "y": 50, "zoom": 1}'::jsonb;

ALTER TABLE public.board_members DISABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'board_members'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.board_members;
  END IF;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

INSERT INTO storage.buckets (id, name, public)
VALUES ('bod-images', 'bod-images', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public read bod-images" ON storage.objects;
CREATE POLICY "Public read bod-images" ON storage.objects FOR SELECT USING (bucket_id = 'bod-images');
DROP POLICY IF EXISTS "Public insert bod-images" ON storage.objects;
CREATE POLICY "Public insert bod-images" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'bod-images');
DROP POLICY IF EXISTS "Public update bod-images" ON storage.objects;
CREATE POLICY "Public update bod-images" ON storage.objects FOR UPDATE USING (bucket_id = 'bod-images');
DROP POLICY IF EXISTS "Public delete bod-images" ON storage.objects;
CREATE POLICY "Public delete bod-images" ON storage.objects FOR DELETE USING (bucket_id = 'bod-images');

CREATE TABLE IF NOT EXISTS public.site_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.site_settings DISABLE ROW LEVEL SECURITY;

INSERT INTO public.site_settings (key, value)
VALUES
  ('bod_layout', '{"mode": "uniform", "columns": 5, "customRows": [4, 5]}'::jsonb),
  ('reps_layout', '{"mode": "uniform", "columns": 5, "customRows": [3, 2]}'::jsonb)
ON CONFLICT (key) DO NOTHING;`;

export const BOD_IMAGE_FOCUS_SQL = `-- Run this once in Supabase SQL Editor to save image framing/crop adjustments:
ALTER TABLE public.board_members
ADD COLUMN IF NOT EXISTS image_focus JSONB NOT NULL DEFAULT '{"x": 50, "y": 50, "zoom": 1}'::jsonb;`;

export const DEFAULT_SEED_BOARD_MEMBERS: Omit<
  AdminBoardMember,
  "id" | "created_at" | "updated_at"
>[] = [
  {
    category: "director",
    display_order: 1,
    name: "Michael Wieser",
    title: "Chairman",
    role: "Austrian hotelier and CEO of Dhonakulhi Investments Pvt. Ltd.",
    description:
      "Oversees world-class hospitality properties including Hideaway Beach Resort & Spa and Lily Beach Resort & Spa in the Maldives.",
    linkedin: "https://www.linkedin.com/in/michael-wieser-83664a3a/",
    image: "/images/board_of_directers/Michael_Wieser_1.jpeg",
    is_active: true,
  },
  {
    category: "director",
    display_order: 2,
    name: "Dr. Guenther Jauck",
    title: "Vice Chairman",
    role: "Business Strategy & Management Consultant",
    description:
      "Founder & Partner at Winning Business Models and Strategic Designer of Value Creation Systems",
    linkedin: "https://www.linkedin.com/in/guentherjauck/",
    image: "/images/board_of_directers/Mr.Gunther1.png",
    is_active: true,
  },
  {
    category: "director",
    display_order: 3,
    name: "Gianni Malerba",
    title: "Vice Chairman",
    role: "Hospitality & Asset Development Specialist",
    description:
      "Seasoned hospitality executive specializing in hotel operations, asset development, pre-openings, renovations, rebranding, and performance management, with a proven track record of enhancing operational efficiency and business performance.",
    linkedin: "https://www.linkedin.com/in/giannimalerba/",
    image: "/images/board_of_directers/Mr.Giannan4.png",
    is_active: true,
  },
  {
    category: "director",
    display_order: 4,
    name: "Dr. Dharshana Weerakoon DBA",
    title: "Managing Director",
    role: "Chairman of Global Cooperation (Private) Limited.",
    description:
      "Specializes in international tourism strategy, global partnerships, destination development, and sustainable tourism initiatives.",
    linkedin: "https://www.linkedin.com/in/dharshana-weerakoon/",
    image: "/images/board_of_directers/Darshana_Weerakoon.jpg",
    is_active: true,
  },
  {
    category: "director",
    display_order: 5,
    name: "Dr. Uditha Samaratunga",
    title: "Director",
    role: "Chief Executive Officer of SaaGo Holdings (Private) Limited.",
    description:
      "Business transformation leader specializing in strategic growth and organizational development.",
    linkedin: "https://www.linkedin.com/in/uditha-samaratunga/",
    image: "/images/board_of_directers/Uditha_1.jpg",
    is_active: true,
  },
  {
    category: "director",
    display_order: 6,
    name: "Chris Berenger",
    title: "Director",
    role: "International hospitality executive.",
    description:
      "Has extensive leadership experience in luxury hotels, resorts, and global hospitality operations.",
    linkedin: "https://www.linkedin.com/in/chris-berenger-949b1937/",
    image: "/images/board_of_directers/Chris_Berenger_2.jpeg",
    is_active: true,
  },
  {
    category: "director",
    display_order: 7,
    name: "Piyumal Herath",
    title: "Director",
    role: "Attorney-at-Law, entrepreneur, and business advisor.",
    description: "Provides expertise in legal, commercial, and corporate affairs.",
    linkedin: "https://www.linkedin.com/in/piyumal-herath/",
    image: "/images/board_of_directers/piyumal_1.jpg",
    is_active: true,
  },
  {
    category: "director",
    display_order: 8,
    name: "Muditha Hapuarachchi",
    title: "Director",
    role: "Entrepreneur and Strategic Consultant to Global Cooperation (Private) Limited.",
    description:
      "Specializes in business development, operational strategy, and corporate advisory services.",
    linkedin: "https://www.linkedin.com/in/muditha-hapuarachchi/",
    image: "/images/board_of_directers/Muditha_Hapuarachchi.jpg",
    is_active: true,
  },
  {
    category: "director",
    display_order: 9,
    name: "Yoshitha Jayanetty",
    title: "Director",
    role: "Retired Major of the Sri Lanka Army, Entrepreneur and Strategic Consultant.",
    description:
      "Contributes expertise in strategic planning, risk management, and operational excellence.",
    linkedin: "https://www.linkedin.com/in/yoshitha-jayanetty-02481a53/",
    image: "/images/board_of_directers/Yoshitha_Jayanette.jpg",
    is_active: true,
  },
  {
    category: "representative",
    display_order: 1,
    name: "Warnika Dhanawansha (Germany)",
    title: "Director",
    role: "Founder of CareTours Hamburg (Germany).",
    description:
      "Specializes in tourism marketing, customer relationship management, and sustainable tourism development.",
    linkedin: "https://www.linkedin.com/in/warnika-dhanawansha-bb5476222/",
    image: "/images/board_of_directers/varnika.jpg",
    is_active: true,
  },
  {
    category: "representative",
    display_order: 2,
    name: "Thisara Seneviratne (UK/US)",
    title: "Director",
    role: "UK-based international operations executive with over 30 years of experience.",
    description:
      "Expert in operations management, organizational resilience, and continuous improvement across international markets.",
    linkedin: "https://www.linkedin.com/in/thisara-don/",
    image: "/images/board_of_directers/Thisara_Sen.jpg",
    is_active: true,
  },
  {
    category: "representative",
    display_order: 3,
    name: "V. Shivakumar (India)",
    title: "Director",
    role: "Experienced healthcare consultant and entrepreneur",
    description:
      "Experienced healthcare consultant and entrepreneur with expertise in training and capacity building, he will represent IHV in India, fostering strategic partnerships, business development, and tourism and investment opportunities between India and Sri Lanka.",
    linkedin: "https://www.linkedin.com/in/shivakumar-v-711516289/",
    image: "/images/board_of_directers/shiv1.jpg",
    is_active: true,
  },
  {
    category: "representative",
    display_order: 4,
    name: "Shabnam Raza (Geeta)",
    title: "Director",
    role: "Business Networking Professional",
    description:
      "An experienced business-networking professional with strong associations across Indian business forums, industry organisations and professional networks. Shabnam specialises in building meaningful partnerships, connecting businesses and creating opportunities for cross-border collaboration.",
    linkedin: "https://www.linkedin.com/in/geeta-raza-912003b6/",
    image: "/images/board_of_directers/geet1.png",
    is_active: true,
  },
  {
    category: "representative",
    display_order: 5,
    name: "Dr. Kathleen Duterte",
    title: "Director - International Representative",
    role: "International Business & Strategic Development Professional",
    description:
      "An international business and strategic development professional associated with Dragon Global Solutions LLC, with professional networks spanning the United States, Asia, Africa, and other international markets. At IHV, she supports global tourism and hospitality partnerships, business development, and international market expansion through her professional connections.",
    linkedin: "https://www.linkedin.com/in/dr-kathleen-duterte-099a4a12/",
    image: "/images/board_of_directers/kathlyn.png",
    is_active: true,
  },
];
