'use client';

import { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { getPromptSettings } from '@/lib/ai/prompt-api';
import { SYSTEM_PROMPT_ID, type PromptSettings } from '@/lib/ai/prompt-templates';

export function useReportPromptChoice(reportKey: string) {
  const [selection, setSelection] = useState({ reportKey, id: '' });
  if (selection.reportKey !== reportKey) {
    setSelection({ reportKey, id: '' });
  }
  return {
    promptTemplateId: selection.reportKey === reportKey ? selection.id || undefined : undefined,
    setPromptTemplateId: (id: string) => setSelection({ reportKey, id }),
  };
}

export function ReportPromptPicker({ value, onChange, disabled }: {
  value?: string;
  onChange: (id: string) => void;
  disabled: boolean;
}) {
  const id = useId();
  const [settings, setSettings] = useState<PromptSettings | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let request: AbortController | undefined;
    const refresh = () => {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      void getPromptSettings(controller.signal).then(result => {
        if (controller.signal.aborted) return;
        setSettings(result);
        setLoadFailed(false);
      }).catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      });
    };
    refresh();
    window.addEventListener('focus', refresh);
    return () => {
      request?.abort();
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const templates = settings?.templates ?? [];
  const defaultName = templates.find(template => template.id === settings?.defaultTemplateId)?.name
    ?? (settings?.legacyPrompt ? '原有提示词' : '系统内置模板');
  const defaultLabel = settings && !loadFailed ? `账号默认 · ${defaultName}` : '账号默认';
  const unavailable = value && value !== SYSTEM_PROMPT_ID && !templates.some(template => template.id === value);

  return (
    <div className="mb-4 space-y-1">
      <div className="flex items-center justify-between gap-4">
        <label htmlFor={id} className="text-sm font-medium text-gray-700">提示词模板</label>
        <Link href="/settings/ai#report-prompt-templates" target="_blank" rel="noopener noreferrer" className="text-sm text-blue-700 hover:underline">管理模板 ↗</Link>
      </div>
      <select id={id} value={value ?? ''} onChange={event => onChange(event.target.value)} disabled={disabled}
        className="w-full rounded-lg border bg-white px-3 py-2 text-sm">
        <option value="">{defaultLabel}</option>
        <option value={SYSTEM_PROMPT_ID}>系统内置模板</option>
        {templates.map(template => <option key={template.id} value={template.id}>{template.name}</option>)}
        {unavailable && <option value={value} disabled>所选模板已不可用，请重新选择</option>}
      </select>
      {loadFailed && <p role="status" className="text-xs text-amber-700">暂时无法加载模板列表，仍可使用账号默认。</p>}
    </div>
  );
}
