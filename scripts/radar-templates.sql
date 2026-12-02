-- 在扣子实际使用的数据库中执行。开发和生产使用不同数据库时，分别执行。
BEGIN;
CREATE TABLE IF NOT EXISTS public.radar_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 40),
  axes JSONB NOT NULL CHECK (jsonb_typeof(axes) = 'array' AND jsonb_array_length(axes) BETWEEN 3 AND 8)
);
CREATE INDEX IF NOT EXISTS radar_templates_user_id_idx ON public.radar_templates (user_id);
ALTER TABLE public.radar_templates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.radar_templates FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.radar_templates TO service_role;
COMMIT;
NOTIFY pgrst, 'reload schema';
