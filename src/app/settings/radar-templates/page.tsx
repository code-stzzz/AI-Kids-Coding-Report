'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { RadarChart } from '@/components/RadarChart';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getRadarTemplates, radarTemplateRequest } from '@/lib/radar-template-api';
import {
  applyRadarTemplate, DEFAULT_RADAR_TEMPLATE, MIN_RADAR_AXES, MAX_RADAR_AXES,
  MAX_RADAR_AXIS_NAME, MAX_RADAR_DESCRIPTION, MAX_RADAR_TEMPLATE_NAME, type RadarAxis, type RadarTemplate,
} from '@/lib/radar-templates';

function newTemplate(): RadarTemplate {
  return { id: '', name: '', axes: DEFAULT_RADAR_TEMPLATE.axes.map(axis => ({ ...axis })) };
}

export default function RadarTemplatesPage() {
  const [templates, setTemplates] = useState<RadarTemplate[]>([]);
  const [draft, setDraft] = useState(newTemplate);
  const [storageReady, setStorageReady] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void getRadarTemplates(controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setTemplates(result.templates);
      setStorageReady(result.storageReady);
      setError('');
    }).catch(error => {
      if (!controller.signal.aborted) setError(error.message);
    });
    return () => controller.abort();
  }, [loadAttempt]);

  function editAxis(index: number, change: Partial<RadarAxis>) {
    setDraft(current => ({ ...current, axes: current.axes.map((axis, i) => i === index ? { ...axis, ...change } : axis) }));
  }

  function moveAxis(index: number, direction: -1 | 1) {
    setDraft(current => {
      const axes = [...current.axes];
      const target = index + direction;
      [axes[index], axes[target]] = [axes[target], axes[index]];
      return { ...current, axes };
    });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !storageReady) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const saved = await radarTemplateRequest<RadarTemplate>('', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: draft.id || undefined, name: draft.name, axes: draft.axes }),
      });
      setTemplates(current => [...current.filter(t => t.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN')));
      setDraft(saved);
      setNotice('已保存，可以在编写学习报告时选用。');
    } catch (error) {
      setError(error instanceof Error ? error.message : '保存失败，请重试。');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (busy || !draft.id || !confirm(`删除「${draft.name}」模板？已保存报告仍可查看原有雷达图。`)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await radarTemplateRequest(`?${new URLSearchParams({ id: draft.id })}`, { method: 'DELETE' });
      setTemplates(current => current.filter(t => t.id !== draft.id));
      setDraft(newTemplate());
      setNotice('模板已删除。');
    } catch (error) {
      setError(error instanceof Error ? error.message : '删除失败，请重试。');
    } finally {
      setBusy(false);
    }
  }

  const preview = applyRadarTemplate({
    ...draft,
    axes: draft.axes.map((axis, i) => ({ ...axis, name: axis.name.trim() || `维度 ${i + 1}` })),
  });

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <Link href="/" className="mb-5 inline-flex items-center gap-2 text-sm text-blue-700"><ArrowLeft size={16} />返回首页</Link>
      <h1 className="text-2xl font-semibold text-slate-900">能力雷达图模板</h1>
      <p className="mt-2 text-sm text-slate-600">为不同课程设计 3–8 个评价维度，保存后可在报告中选用。</p>
      {storageReady === false && <p role="status" className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">请先在网站使用的数据库执行 radar-templates.sql，执行后刷新此页。</p>}
      {error && <div role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">
        {error}
        {storageReady === null && <button type="button" className="ml-3 underline" onClick={() => setLoadAttempt(n => n + 1)}>重新加载</button>}
      </div>}
      {notice && <p role="status" className="mt-4 text-sm text-green-700">{notice}</p>}
      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <form onSubmit={save} className="rounded-2xl border bg-white p-5">
          <fieldset disabled={busy} className="space-y-4">
            <label className="block text-sm font-medium">编辑模板
              <select value={draft.id} onChange={event => {
                setDraft(templates.find(t => t.id === event.target.value) || newTemplate());
                setNotice('');
                setError('');
              }} className="mt-1 block w-full rounded-lg border p-2.5">
                <option value="">新建模板（从默认六维开始）</option>
                {templates.map(template => <option key={template.id} value={template.id}>{template.name}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium">模板名称
              <Input className="mt-1" maxLength={MAX_RADAR_TEMPLATE_NAME} required value={draft.name} placeholder="例如：Python 项目实践" onChange={event => setDraft(current => ({ ...current, name: event.target.value }))} />
            </label>
            {draft.axes.map((axis, index) => (
              <div key={index} className="rounded-xl border bg-slate-50 p-3">
                <div className="flex items-end gap-2">
                  <label className="min-w-0 flex-1 text-sm font-medium">维度 {index + 1}
                    <Input className="mt-1 bg-white" maxLength={MAX_RADAR_AXIS_NAME} value={axis.name} required onChange={event => editAxis(index, { name: event.target.value })} />
                  </label>
                  <Button type="button" variant="outline" size="icon" disabled={index === 0} aria-label={`上移维度 ${index + 1}`} onClick={() => moveAxis(index, -1)}><ArrowUp /></Button>
                  <Button type="button" variant="outline" size="icon" disabled={index === draft.axes.length - 1} aria-label={`下移维度 ${index + 1}`} onClick={() => moveAxis(index, 1)}><ArrowDown /></Button>
                  <Button type="button" variant="outline" size="icon" disabled={draft.axes.length <= MIN_RADAR_AXES} aria-label={`移除维度 ${index + 1}`} onClick={() => setDraft(current => ({ ...current, axes: current.axes.filter((_, i) => i !== index) }))}><Trash2 /></Button>
                </div>
                <label className="mt-2 block text-sm text-slate-600">评分说明（选填）
                  <Input className="mt-1 bg-white" maxLength={MAX_RADAR_DESCRIPTION} value={axis.description} onChange={event => editAxis(index, { description: event.target.value })} />
                </label>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" disabled={draft.axes.length >= MAX_RADAR_AXES} onClick={() => setDraft(current => ({ ...current, axes: [...current.axes, { name: '', description: '' }] }))}><Plus />增加维度</Button>
              <Button type="submit" disabled={!storageReady || busy}>{busy ? '处理中…' : '保存模板'}</Button>
              {draft.id && <Button type="button" variant="outline" onClick={remove}>删除模板</Button>}
            </div>
          </fieldset>
        </form>
        <section className="self-start rounded-2xl border bg-white p-5 lg:sticky lg:top-5">
          <h2 className="font-semibold text-slate-900">雷达图预览</h2>
          <RadarChart dimensions={preview} editable={false} showScore={false} size={260} />
        </section>
      </div>
    </main>
  );
}
