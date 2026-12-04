-- 在应用实际连接的数据库执行。支持首次初始化和旧单份提示词升级，可重复执行。
BEGIN;
CREATE TABLE IF NOT EXISTS public.ai_report_prompts (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  prompt TEXT CHECK (prompt IS NULL OR char_length(trim(prompt)) BETWEEN 1 AND 12000),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.ai_report_prompts
  ADD COLUMN IF NOT EXISTS templates JSONB,
  ADD COLUMN IF NOT EXISTS default_template_id UUID;

-- 仅迁移尚未初始化模板列表的账号，保留原单份内容和默认效果。
WITH legacy AS MATERIALIZED (
  SELECT user_id, prompt, gen_random_uuid() AS template_id
  FROM public.ai_report_prompts
  WHERE templates IS NULL
)
UPDATE public.ai_report_prompts AS settings
SET templates = CASE WHEN legacy.prompt IS NULL THEN '[]'::jsonb
                     ELSE jsonb_build_array(jsonb_build_object(
                       'id', legacy.template_id, 'name', '原有提示词', 'prompt', legacy.prompt
                     )) END,
    default_template_id = CASE WHEN legacy.prompt IS NULL THEN NULL ELSE legacy.template_id END,
    revision = settings.revision + 1
FROM legacy
WHERE settings.user_id = legacy.user_id;

ALTER TABLE public.ai_report_prompts
  ALTER COLUMN templates SET DEFAULT '[]'::jsonb,
  ALTER COLUMN templates SET NOT NULL;
ALTER TABLE public.ai_report_prompts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_report_prompts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_report_prompts TO service_role;
COMMIT;
NOTIFY pgrst, 'reload schema';
