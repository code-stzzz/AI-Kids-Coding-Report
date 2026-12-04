import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { getSupabaseCredentials, getSupabaseServiceRoleKey } from '@/storage/database/supabase-client';
import { DEFAULT_REPORT_PROMPT } from './prompt';
import { AIError } from './errors';
import {
  MAX_PROMPT_LENGTH,
  MAX_PROMPT_TEMPLATES,
  SYSTEM_PROMPT_ID,
  promptTemplateSchema,
  type PromptAction,
  type PromptSettings,
} from './prompt-templates';

const table = 'ai_report_prompts';
const legacyRowSchema = z.object({
  prompt: z.string().min(1).max(MAX_PROMPT_LENGTH).nullable(),
  revision: z.number().int().positive(),
});
const rowSchema = z.object({
  templates: z.array(promptTemplateSchema).max(MAX_PROMPT_TEMPLATES),
  default_template_id: z.string().uuid().nullable(),
  revision: z.number().int().positive(),
});

function database() {
  const { url } = getSupabaseCredentials();
  const key = getSupabaseServiceRoleKey();
  if (!key) throw new AIError('提示词管理尚未完成服务端配置。', 503);
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function emptySettings(storageReady: boolean): PromptSettings {
  return { templates: [], defaultTemplateId: SYSTEM_PROMPT_ID, revision: 0, storageReady };
}

function missingTable(code: string) {
  return code === '42P01' || code === 'PGRST205';
}

export async function readPrompt(userId: string): Promise<PromptSettings> {
  const db = database();
  const { data, error } = await db.from(table)
    .select('templates, default_template_id, revision').eq('user_id', userId).maybeSingle();

  if (error && missingTable(error.code)) return emptySettings(false);
  if (error && ['42703', 'PGRST204'].includes(error.code)) {
    const legacy = await db.from(table).select('prompt, revision').eq('user_id', userId).maybeSingle();
    if (legacy.error && !missingTable(legacy.error.code)) throw new AIError('读取提示词失败，请稍后重试。', 503);
    if (!legacy.data) return emptySettings(false);
    const row = legacyRowSchema.safeParse(legacy.data);
    if (!row.success) throw new AIError('已保存的提示词格式异常，请联系管理员。', 503);
    return { ...emptySettings(false), revision: row.data.revision, legacyPrompt: row.data.prompt ?? undefined };
  }
  if (error) throw new AIError('读取提示词失败，请稍后重试。', 503);
  if (!data) return emptySettings(true);

  const row = rowSchema.safeParse(data);
  if (!row.success) throw new AIError('已保存的提示词格式异常，请联系管理员。', 503);
  const { templates, default_template_id, revision } = row.data;
  if (default_template_id && !templates.some(template => template.id === default_template_id)) {
    throw new AIError('默认提示词配置异常，请联系管理员。', 503);
  }
  return { templates, defaultTemplateId: default_template_id ?? SYSTEM_PROMPT_ID, revision, storageReady: true };
}

export async function resolveReportPrompt(userId: string, overrideId?: string) {
  if (overrideId === SYSTEM_PROMPT_ID) return DEFAULT_REPORT_PROMPT;

  const settings = await readPrompt(userId);
  const id = overrideId ?? settings.defaultTemplateId;
  if (id === SYSTEM_PROMPT_ID) return settings.legacyPrompt ?? DEFAULT_REPORT_PROMPT;

  const template = settings.templates.find(item => item.id === id);
  if (!template) throw new AIError('选中的提示词模板已不可用，请重新选择。', 409);
  return template.prompt;
}

export async function savePrompt(userId: string, action: PromptAction): Promise<PromptSettings> {
  const current = await readPrompt(userId);
  if (!current.storageReady) throw new AIError('请先执行提示词模板数据库更新脚本。', 503);
  const conflict = () => new AIError('提示词已在其他页面修改，请重新加载后再保存。', 409);
  if (action.revision !== current.revision) throw conflict();

  let templates = current.templates;
  let defaultTemplateId = current.defaultTemplateId;
  if (action.action !== 'create' && action.id !== SYSTEM_PROMPT_ID && !templates.some(item => item.id === action.id)) {
    throw new AIError('提示词模板已不可用，请重新加载。', 404);
  }

  switch (action.action) {
    case 'create':
      if (templates.length >= MAX_PROMPT_TEMPLATES) throw new AIError('最多可保存 20 份自定义模板。', 400);
      templates = [...templates, { id: randomUUID(), name: action.name, prompt: action.prompt }];
      break;
    case 'update':
      templates = templates.map(item => item.id === action.id ? { ...item, name: action.name, prompt: action.prompt } : item);
      break;
    case 'setDefault':
      defaultTemplateId = action.id;
      break;
    case 'delete':
      templates = templates.filter(item => item.id !== action.id);
      if (defaultTemplateId === action.id) defaultTemplateId = SYSTEM_PROMPT_ID;
      break;
  }

  const row = {
    templates,
    default_template_id: defaultTemplateId === SYSTEM_PROMPT_ID ? null : defaultTemplateId,
    prompt: templates.find(item => item.id === defaultTemplateId)?.prompt ?? null,
    revision: current.revision + 1,
    updated_at: new Date().toISOString(),
  };
  const db = database();
  const { data, error } = current.revision === 0
    ? await db.from(table).insert({ user_id: userId, ...row }).select('user_id')
    : await db.from(table).update(row).eq('user_id', userId).eq('revision', current.revision).select('user_id');
  if (error?.code === '23505' || (!error && data?.length !== 1)) throw conflict();
  if (error) throw new AIError('保存提示词失败，请稍后重试。', 503);
  return { templates, defaultTemplateId, revision: row.revision, storageReady: true };
}
