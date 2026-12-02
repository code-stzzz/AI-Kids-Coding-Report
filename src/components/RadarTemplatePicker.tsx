'use client';

import { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { getRadarTemplates } from '@/lib/radar-template-api';
import { applyRadarTemplate, DEFAULT_RADAR_TEMPLATE, type RadarTemplate } from '@/lib/radar-templates';
import type { RadarDimension } from '@/lib/data-api';

export function RadarTemplatePicker({ dimensions, onChange, disabled, initialScore = 8 }: {
  dimensions: RadarDimension[];
  onChange: (dimensions: RadarDimension[]) => void;
  disabled?: boolean;
  initialScore?: number;
}) {
  const id = useId();
  const [templates, setTemplates] = useState<RadarTemplate[]>([]);
  const [selected, setSelected] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let request: AbortController;
    const refresh = async () => {
      request?.abort();
      const current = new AbortController();
      request = current;
      try {
        const result = await getRadarTemplates(current.signal);
        if (current.signal.aborted) return;
        setTemplates(result.templates);
        setError(result.storageReady ? '' : '初始化模板数据库后，即可保存和选用自定义模板。');
      } catch (error) {
        if (!current.signal.aborted) setError(error instanceof Error ? error.message : '未能读取自定义模板。');
      }
    };
    void refresh();
    window.addEventListener('focus', refresh);
    return () => {
      request?.abort();
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const options = [DEFAULT_RADAR_TEMPLATE, ...templates];
  const matches = (template: RadarTemplate) => template.axes.length === dimensions.length
    && template.axes.every((axis, index) => axis.name === dimensions[index].name
      && (axis.description === (dimensions[index].description || '')
        || (template.id === 'default' && dimensions[index].description === undefined)));
  const active = options.find(template => template.id === selected && matches(template))
    || options.find(matches);

  return (
    <div className="mb-4 space-y-2">
      <div className="flex items-center justify-between gap-4">
        <label className="text-sm font-medium text-gray-700" htmlFor={id}>雷达图模板</label>
        <Link href="/settings/radar-templates" target="_blank" rel="noopener noreferrer" className="text-sm text-blue-700 hover:underline">管理模板 ↗</Link>
      </div>
      <select id={id} className="w-full rounded-xl border bg-white px-3 py-2.5 text-sm" value={active?.id || ''} disabled={disabled} onChange={event => {
        const template = options.find(option => option.id === event.target.value);
        if (!template) return;
        setSelected(template.id);
        onChange(applyRadarTemplate(template, dimensions, initialScore));
      }}>
        {!active && <option value="" disabled>报告当前维度</option>}
        {options.map(template => <option key={template.id} value={template.id}>{template.name}（{template.axes.length} 项）</option>)}
      </select>
      <p className="text-xs text-gray-500">切换后，同名且说明一致的维度保留分数，新维度从 {initialScore} 分开始。</p>
      {error && <p className="text-sm text-amber-700" role="status">{error}</p>}
    </div>
  );
}
