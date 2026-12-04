'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { DEFAULT_REPORT_PROMPT } from '@/lib/ai/prompt';
import { getPromptSettings, updatePromptSettings } from '@/lib/ai/prompt-api';
import {
  MAX_PROMPT_LENGTH, MAX_PROMPT_NAME, MAX_PROMPT_TEMPLATES, SYSTEM_PROMPT_ID,
  type PromptAction, type PromptSettings, type PromptTemplate,
} from '@/lib/ai/prompt-templates';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const systemTemplate: PromptTemplate = { id: SYSTEM_PROMPT_ID, name: '系统内置模板', prompt: DEFAULT_REPORT_PROMPT };

export function ReportPromptSettings() {
  const [settings, setSettings] = useState<PromptSettings | null>(null);
  const [selectedId, setSelectedId] = useState(SYSTEM_PROMPT_ID);
  const [draft, setDraft] = useState<PromptTemplate | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    void getPromptSettings(controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setSettings(result);
      setSelectedId(result.defaultTemplateId);
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : '读取提示词失败。');
    }).finally(() => {
      if (!controller.signal.aborted) setBusy(false);
    });
    return () => controller.abort();
  }, []);

  const templates = settings?.templates ?? [];
  const selected = selectedId === SYSTEM_PROMPT_ID
    ? systemTemplate
    : templates.find(template => template.id === selectedId);
  const form = draft ?? selected ?? systemTemplate;
  const isNew = form.id === '';
  const isSystem = form.id === SYSTEM_PROMPT_ID;
  const isDefault = form.id === settings?.defaultTemplateId;
  const atLimit = templates.length >= MAX_PROMPT_TEMPLATES;
  const lostTemplate = Boolean(draft?.id && !selected);

  function selectTemplate(id: string, newDraft: PromptTemplate | null = null) {
    if (draft && !confirm('放弃当前未保存的修改？')) return;
    setSelectedId(id);
    setDraft(newDraft);
    setNotice('');
    setError('');
  }

  async function reload() {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      const next = await getPromptSettings();
      setSettings(next);
      if (!draft && !next.templates.some(item => item.id === selectedId) && selectedId !== SYSTEM_PROMPT_ID) {
        setSelectedId(next.defaultTemplateId);
      }
      setNotice(draft ? '已刷新模板列表，当前草稿仍在。' : '已刷新模板列表。');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '读取提示词失败。');
    } finally {
      setBusy(false);
    }
  }

  async function apply(action: PromptAction) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const next = await updatePromptSettings(action);
      setSettings(next);
      if (action.action === 'create') {
        const created = next.templates.find(item => !templates.some(previous => previous.id === item.id));
        if (created) setSelectedId(created.id);
      } else if (action.action === 'delete') {
        setSelectedId(next.defaultTemplateId);
      }
      setDraft(null);
      setNotice(action.action === 'setDefault' ? '已设为账号默认提示词。' : action.action === 'delete' ? '模板已删除。' : '模板已保存。');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存提示词失败。');
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !settings?.storageReady || !draft || isSystem || lostTemplate) return;
    const values = { revision: settings.revision, name: form.name.trim(), prompt: form.prompt.trim() };
    void apply(isNew ? { action: 'create', ...values } : { action: 'update', id: form.id, ...values });
  }

  function remove() {
    if (busy || !settings || isNew || isSystem) return;
    const message = isDefault
      ? '删除当前默认模板？账号默认提示词将切回系统内置模板。'
      : '删除这份提示词模板？';
    if (confirm(message)) void apply({ action: 'delete', id: form.id, revision: settings.revision });
  }

  const defaultName = templates.find(item => item.id === settings?.defaultTemplateId)?.name ?? systemTemplate.name;
  const editable = Boolean(settings?.storageReady && !busy && !isSystem && !lostTemplate);
  return (
    <section id="report-prompt-templates" className="mb-6 space-y-4 rounded-2xl border bg-white p-6">
      <div>
        <h2 className="text-lg font-semibold">报告提示词模板</h2>
        <p className="mt-1 text-sm text-slate-500">为不同场景保存写作要求，设为默认后会用于新打开的报告。生成时也可以临时选择。</p>
      </div>
      {settings?.storageReady && <p className="text-sm text-slate-600">账号默认：{defaultName}</p>}
      {settings && !settings.storageReady && (
        <p role="status" className="text-sm text-amber-700">请先执行数据库更新脚本，启用多份模板。报告生成仍可使用原提示词。</p>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {notice && <p role="status" className="text-sm text-green-700">{notice}</p>}
      {lostTemplate && <p role="alert" className="text-sm text-amber-700">原模板已被删除，可将当前草稿复制为新模板。</p>}
      <div className="flex flex-wrap items-end gap-2">
        <label className="block min-w-52 flex-1 text-sm font-medium">编辑模板
          <select value={selectedId} disabled={busy || !settings?.storageReady} onChange={event => selectTemplate(event.target.value)} className="mt-1 block w-full rounded-lg border bg-white p-2">
            <option value={SYSTEM_PROMPT_ID}>系统内置模板{settings?.defaultTemplateId === SYSTEM_PROMPT_ID ? '（默认）' : ''}</option>
            {templates.map(item => <option key={item.id} value={item.id}>{item.name}{item.id === settings?.defaultTemplateId ? '（默认）' : ''}</option>)}
            {isNew && <option value="">新建模板草稿</option>}
            {lostTemplate && <option value={selectedId}>已删除模板的草稿</option>}
          </select>
        </label>
        <Button type="button" variant="outline" disabled={busy || !settings?.storageReady || atLimit}
          onClick={() => selectTemplate('', { id: '', name: '', prompt: '' })}>新建</Button>
        <Button type="button" variant="outline" disabled={busy || !settings?.storageReady || atLimit || isNew}
          onClick={() => {
            setSelectedId('');
            setDraft({ id: '', name: `${form.name.slice(0, MAX_PROMPT_NAME - 3)} 副本`, prompt: form.prompt });
            setError('');
            setNotice('');
          }}>复制为新模板</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => void reload()}>重新加载</Button>
      </div>
      <form className="space-y-3" onSubmit={save}>
        {!isSystem && (
          <label className="block text-sm font-medium">模板名称
            <Input className="mt-1" maxLength={MAX_PROMPT_NAME} value={form.name} required disabled={!editable}
              onChange={event => setDraft({ ...form, name: event.target.value })} />
          </label>
        )}
        <label className="block text-sm font-medium">写作要求
          <textarea rows={12} maxLength={MAX_PROMPT_LENGTH} value={settings?.legacyPrompt ?? form.prompt} readOnly={!editable} required
            onChange={event => setDraft({ ...form, prompt: event.target.value })}
            className="mt-1 block w-full rounded-xl border p-3 text-sm leading-6 read-only:bg-slate-50" />
        </label>
        {editable && <p className="text-xs text-slate-500">{form.prompt.length} / {MAX_PROMPT_LENGTH} 字符</p>}
        <div className="flex flex-wrap gap-2">
          {!isSystem && <Button type="submit" disabled={!editable || !draft || !form.name.trim() || !form.prompt.trim()}>保存模板</Button>}
          {draft && <Button type="button" variant="outline" disabled={busy}
            onClick={() => selectTemplate(selected?.id ?? settings?.defaultTemplateId ?? SYSTEM_PROMPT_ID)}>取消修改</Button>}
          {!isNew && <Button type="button" variant="outline" disabled={busy || !settings?.storageReady || isDefault || !!draft}
            onClick={() => settings && void apply({ action: 'setDefault', id: form.id, revision: settings.revision })}>设为默认</Button>}
          {!isNew && !isSystem && <Button type="button" variant="outline" disabled={busy || !settings?.storageReady || !!draft}
            onClick={remove}>删除模板</Button>}
        </div>
      </form>
    </section>
  );
}
