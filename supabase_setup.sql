-- 1. Create the `companions` table
CREATE TABLE companions (
  id uuid DEFAULT uuid_generate_v4() PRIMARY KEY,
  package_id text NOT NULL UNIQUE,
  name text NOT NULL,
  author_id uuid REFERENCES auth.users NOT NULL,
  author_name text NOT NULL,
  description text,
  downloads integer DEFAULT 0,
  rating numeric DEFAULT 5.0,
  icon_type text DEFAULT 'grid',
  gradient text DEFAULT 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
  images text[] DEFAULT '{}',
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 2. Enable Row Level Security (RLS)
ALTER TABLE companions ENABLE ROW LEVEL SECURITY;

-- 3. RLS Policies for `companions`
-- Anyone can read companions
CREATE POLICY "Companions are publically viewable" 
ON companions FOR SELECT 
USING (true);

-- Only authenticated users can insert companions
CREATE POLICY "Authenticated users can publish companions" 
ON companions FOR INSERT 
WITH CHECK (auth.uid() = author_id);

-- 4. Create Storage Buckets
INSERT INTO storage.buckets (id, name, public) VALUES ('packages', 'packages', true);
INSERT INTO storage.buckets (id, name, public) VALUES ('images', 'images', true);

-- 5. RLS Policies for Storage
-- Anyone can read files
CREATE POLICY "Files are publically viewable" 
ON storage.objects FOR SELECT 
USING (bucket_id IN ('packages', 'images'));

-- Authenticated users can upload files
CREATE POLICY "Authenticated users can upload files" 
ON storage.objects FOR INSERT 
WITH CHECK (
  auth.role() = 'authenticated' AND 
  bucket_id IN ('packages', 'images')
);
