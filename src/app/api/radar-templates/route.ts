import { NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { verifiedUser, aiJson, aiFailure } from '@/lib/ai/server';
import { AIError } from '@/lib/ai/errors';
import { getSupabaseCredentials, getSupabaseServiceRoleKey } from '@/storage/database/supabase-client';
import { MAX_RADAR_AXES, MAX_RADAR_AXIS_NAME, MAX_RADAR_DESCRIPTION, MAX_RADAR_TEMPLATE_NAME, MIN_RADAR_AXES } from '@/lib/radar-templates';

const templateInput = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(MAX_RADAR_TEMPLATE_NAME),
  axes: z.array(z.object({
    name: z.string().trim().min(1).max(MAX_RADAR_AXIS_NAME),
    description: z.string().trim().max(MAX_RADAR_DESCRIPTION),
  }).strict()).min(MIN_RADAR_AXES).max(MAX_RADAR_AXES),
}).strict();

function templatesTable() {
  const { url } = getSupabaseCredentials();
  const key = getSupabaseServiceRoleKey();
  if (!key) throw new AIError('雷达图模板服务尚未完成配置。', 503);
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).from('radar_templates');
}

function missingTable(code?: string) {
  return code === '42P01' || code === 'PGRST205';
}

export async function GET(request: NextRequest) {
  try {
    const userId = await verifiedUser(request, '请先登录后查看雷达图模板。');
    const { data, error } = await templatesTable().select('id, name, axes').eq('user_id', userId).order('name').order('id');
    if (missingTable(error?.code)) return aiJson({ templates: [], storageReady: false });
    if (error) throw new AIError('读取雷达图模板失败，请重试。', 503);
    return aiJson({ templates: data, storageReady: true });
  } catch (error) {
    return aiFailure(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const userId = await verifiedUser(request, '请先登录后保存雷达图模板。');
    const input = templateInput.safeParse(await request.json().catch(() => null));
    if (!input.success) return aiJson({ error: '请填写模板名称和 3–8 个维度名称，并检查文字长度。' }, 400);
    const { id, name, axes } = input.data;
    if (new Set(axes.map(axis => axis.name.normalize('NFKC').toLowerCase())).size !== axes.length) {
      return aiJson({ error: '同一模板中的维度名称不能重复。' }, 400);
    }
    const table = templatesTable();
    const query = id ? table.update({ name, axes }).eq('id', id).eq('user_id', userId) : table.insert({ user_id: userId, name, axes });
    const { data, error } = await query.select('id, name, axes').maybeSingle();
    if (missingTable(error?.code)) throw new AIError('请先在数据库执行雷达图模板初始化脚本。', 503);
    if (error) throw new AIError('保存雷达图模板失败，请重试。', 503);
    if (!data) throw new AIError('找不到此模板，请重新加载。', 404);
    return aiJson(data, id ? 200 : 201);
  } catch (error) {
    return aiFailure(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const userId = await verifiedUser(request, '请先登录后删除雷达图模板。');
    const id = z.string().uuid().safeParse(request.nextUrl.searchParams.get('id'));
    if (!id.success) return aiJson({ error: '请选择一个自定义模板。' }, 400);
    const { data, error } = await templatesTable().delete().eq('id', id.data).eq('user_id', userId).select('id').maybeSingle();
    if (error) throw new AIError('删除雷达图模板失败，请重试。', 503);
    if (!data) throw new AIError('找不到此模板，请重新加载。', 404);
    return aiJson({ success: true });
  } catch (error) {
    return aiFailure(error);
  }
}
