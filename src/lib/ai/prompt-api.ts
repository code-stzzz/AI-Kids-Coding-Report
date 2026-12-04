import { authFetch } from '@/lib/data-api';
import type { PromptAction, PromptSettings } from './prompt-templates';

async function promptRequest(options: RequestInit): Promise<PromptSettings> {
  const response = await authFetch('/api/ai/prompt', { ...options, cache: 'no-store' });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || '提示词服务暂不可用，请重试。');
  return result;
}

export function getPromptSettings(signal?: AbortSignal) {
  return promptRequest({ signal });
}

export function updatePromptSettings(action: PromptAction) {
  return promptRequest({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(action),
  });
}
