-- ==============================================================================
-- BOARD OF DIRECTORS & GLOBAL REPRESENTATIVES + CDN IMAGE STORAGE SETUP
-- Run this once in your Supabase SQL Editor
-- ==============================================================================

-- 1. Create board_members table
CREATE TABLE IF NOT EXISTS public.board_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL DEFAULT 'director', -- 'director' | 'representative'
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

-- Ensure image_focus column exists if table was created earlier
ALTER TABLE public.board_members
ADD COLUMN IF NOT EXISTS image_focus JSONB NOT NULL DEFAULT '{"x": 50, "y": 50, "zoom": 1}'::jsonb;

-- Disable RLS so frontend and admin can read/write smoothly (consistent with users, testimonials & packages)
ALTER TABLE public.board_members DISABLE ROW LEVEL SECURITY;

-- Enable Realtime updates
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'board_members'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.board_members;
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- 2. Create Public Storage Bucket ("bod-images") for CDN image uploads
INSERT INTO storage.buckets (id, name, public)
VALUES ('bod-images', 'bod-images', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public read bod-images" ON storage.objects;
CREATE POLICY "Public read bod-images"
ON storage.objects FOR SELECT
USING (bucket_id = 'bod-images');

DROP POLICY IF EXISTS "Public insert bod-images" ON storage.objects;
CREATE POLICY "Public insert bod-images"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'bod-images');

DROP POLICY IF EXISTS "Public update bod-images" ON storage.objects;
CREATE POLICY "Public update bod-images"
ON storage.objects FOR UPDATE
USING (bucket_id = 'bod-images');

DROP POLICY IF EXISTS "Public delete bod-images" ON storage.objects;
CREATE POLICY "Public delete bod-images"
ON storage.objects FOR DELETE
USING (bucket_id = 'bod-images');

-- 3. Ensure site_settings exists and seed default BOD & Global Representatives grid layouts
CREATE TABLE IF NOT EXISTS public.site_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.site_settings DISABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'site_settings'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.site_settings;
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

INSERT INTO public.site_settings (key, value)
VALUES
  ('bod_layout', '{"mode": "uniform", "columns": 5, "customRows": [4, 5]}'::jsonb),
  ('reps_layout', '{"mode": "uniform", "columns": 5, "customRows": [3, 2]}'::jsonb)
ON CONFLICT (key) DO NOTHING;

-- 4. Seed initial Board of Directors & Global Representatives (only if table is empty)
INSERT INTO public.board_members (category, display_order, name, title, role, description, image, linkedin, is_active)
SELECT * FROM (
  VALUES
  -- Board of Directors (9)
  (
    'director',
    1,
    'Michael Wieser',
    'Chairman',
    'Austrian hotelier and CEO of Dhonakulhi Investments Pvt. Ltd.',
    'Oversees world-class hospitality properties including Hideaway Beach Resort & Spa and Lily Beach Resort & Spa in the Maldives.',
    '/images/board_of_directers/Michael_Wieser_1.jpeg',
    'https://www.linkedin.com/in/michael-wieser-83664a3a/',
    true
  ),
  (
    'director',
    2,
    'Dr. Guenther Jauck',
    'Vice Chairman',
    'Business Strategy & Management Consultant',
    'Founder & Partner at Winning Business Models and Strategic Designer of Value Creation Systems',
    '/images/board_of_directers/Mr.Gunther1.png',
    'https://www.linkedin.com/in/guentherjauck/',
    true
  ),
  (
    'director',
    3,
    'Gianni Malerba',
    'Vice Chairman',
    'Hospitality & Asset Development Specialist',
    'Seasoned hospitality executive specializing in hotel operations, asset development, pre-openings, renovations, rebranding, and performance management, with a proven track record of enhancing operational efficiency and business performance.',
    '/images/board_of_directers/Mr.Giannan4.png',
    'https://www.linkedin.com/in/giannimalerba/',
    true
  ),
  (
    'director',
    4,
    'Dr. Dharshana Weerakoon DBA',
    'Managing Director',
    'Chairman of Global Cooperation (Private) Limited.',
    'Specializes in international tourism strategy, global partnerships, destination development, and sustainable tourism initiatives.',
    '/images/board_of_directers/Darshana_Weerakoon.jpg',
    'https://www.linkedin.com/in/dharshana-weerakoon/',
    true
  ),
  (
    'director',
    5,
    'Dr. Uditha Samaratunga',
    'Director',
    'Chief Executive Officer of SaaGo Holdings (Private) Limited.',
    'Business transformation leader specializing in strategic growth and organizational development.',
    '/images/board_of_directers/Uditha_1.jpg',
    'https://www.linkedin.com/in/uditha-samaratunga/',
    true
  ),
  (
    'director',
    6,
    'Chris Berenger',
    'Director',
    'International hospitality executive.',
    'Has extensive leadership experience in luxury hotels, resorts, and global hospitality operations.',
    '/images/board_of_directers/Chris_Berenger_2.jpeg',
    'https://www.linkedin.com/in/chris-berenger-949b1937/',
    true
  ),
  (
    'director',
    7,
    'Piyumal Herath',
    'Director',
    'Attorney-at-Law, entrepreneur, and business advisor.',
    'Provides expertise in legal, commercial, and corporate affairs.',
    '/images/board_of_directers/piyumal_1.jpg',
    'https://www.linkedin.com/in/piyumal-herath/',
    true
  ),
  (
    'director',
    8,
    'Muditha Hapuarachchi',
    'Director',
    'Entrepreneur and Strategic Consultant to Global Cooperation (Private) Limited.',
    'Specializes in business development, operational strategy, and corporate advisory services.',
    '/images/board_of_directers/Muditha_Hapuarachchi.jpg',
    'https://www.linkedin.com/in/muditha-hapuarachchi/',
    true
  ),
  (
    'director',
    9,
    'Yoshitha Jayanetty',
    'Director',
    'Retired Major of the Sri Lanka Army, Entrepreneur and Strategic Consultant.',
    'Contributes expertise in strategic planning, risk management, and operational excellence.',
    '/images/board_of_directers/Yoshitha_Jayanette.jpg',
    'https://www.linkedin.com/in/yoshitha-jayanetty-02481a53/',
    true
  ),
  -- Global Representatives (5)
  (
    'representative',
    1,
    'Warnika Dhanawansha (Germany)',
    'Director',
    'Founder of CareTours Hamburg (Germany).',
    'Specializes in tourism marketing, customer relationship management, and sustainable tourism development.',
    '/images/board_of_directers/varnika.jpg',
    'https://www.linkedin.com/in/warnika-dhanawansha-bb5476222/',
    true
  ),
  (
    'representative',
    2,
    'Thisara Seneviratne (UK/US)',
    'Director',
    'UK-based international operations executive with over 30 years of experience.',
    'Expert in operations management, organizational resilience, and continuous improvement across international markets.',
    '/images/board_of_directers/Thisara_Sen.jpg',
    'https://www.linkedin.com/in/thisara-don/',
    true
  ),
  (
    'representative',
    3,
    'V. Shivakumar (India)',
    'Director',
    'Experienced healthcare consultant and entrepreneur',
    'Experienced healthcare consultant and entrepreneur with expertise in training and capacity building, he will represent IHV in India, fostering strategic partnerships, business development, and tourism and investment opportunities between India and Sri Lanka.',
    '/images/board_of_directers/shiv1.jpg',
    'https://www.linkedin.com/in/shivakumar-v-711516289/',
    true
  ),
  (
    'representative',
    4,
    'Shabnam Raza (Geeta)',
    'Director',
    'Business Networking Professional',
    'An experienced business-networking professional with strong associations across Indian business forums, industry organisations and professional networks. Shabnam specialises in building meaningful partnerships, connecting businesses and creating opportunities for cross-border collaboration.',
    '/images/board_of_directers/geet1.png',
    'https://www.linkedin.com/in/geeta-raza-912003b6/',
    true
  ),
  (
    'representative',
    5,
    'Dr. Kathleen Duterte',
    'Director - International Representative',
    'International Business & Strategic Development Professional',
    'An international business and strategic development professional associated with Dragon Global Solutions LLC, with professional networks spanning the United States, Asia, Africa, and other international markets. At IHV, she supports global tourism and hospitality partnerships, business development, and international market expansion through her professional connections.',
    '/images/board_of_directers/kathlyn.png',
    'https://www.linkedin.com/in/dr-kathleen-duterte-099a4a12/',
    true
  )
) AS seed(category, display_order, name, title, role, description, image, linkedin, is_active)
WHERE NOT EXISTS (SELECT 1 FROM public.board_members);
