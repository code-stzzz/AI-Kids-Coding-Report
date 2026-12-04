import { NextRequest } from 'next/server';
import { aiFailure, aiJson, verifiedUser } from '@/lib/ai/server';
import { readPrompt, savePrompt } from '@/lib/ai/prompt-settings';
import { promptAction } from '@/lib/ai/prompt-templates';

export async function GET(request: NextRequest) {
  try { return aiJson(await readPrompt(await verifiedUser(request))); }
  catch (error) { return aiFailure(error); }
}
export async function POST(request: NextRequest) {
  try {
    const userId = await verifiedUser(request);
    const input = promptAction.safeParse(await request.json().catch(() => null));
    if (!input.success) return aiJson({ error: '请检查操作及选中的模板。保存时名称需为 1–60 个字符，正文需为 1–12000 个字符。' }, 400);
    return aiJson(await savePrompt(userId, input.data));
  } catch (error) { return aiFailure(error); }
}
