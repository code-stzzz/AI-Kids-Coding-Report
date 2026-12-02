import { authFetch } from './data-api';
import type { RadarTemplate } from './radar-templates';

export async function radarTemplateRequest<T>(path = '', options: RequestInit = {}): Promise<T> {
  const response = await authFetch(`/api/radar-templates${path}`, { cache: 'no-store', ...options });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || '雷达图模板服务暂时不可用，请重试。');
  return result;
}

export function getRadarTemplates(signal?: AbortSignal) {
  return radarTemplateRequest<{ templates: RadarTemplate[]; storageReady: boolean }>('', { signal });
}
