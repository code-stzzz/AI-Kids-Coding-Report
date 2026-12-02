import type { RadarDimension } from './data-api';

export const MIN_RADAR_AXES = 3;
export const MAX_RADAR_AXES = 8;
export const MAX_RADAR_AXIS_NAME = 20;
export const MAX_RADAR_DESCRIPTION = 160;
export const MAX_RADAR_TEMPLATE_NAME = 40;

export interface RadarAxis {
  name: string;
  description: string;
}

export interface RadarTemplate {
  id: string;
  name: string;
  axes: RadarAxis[];
}

export const DEFAULT_RADAR_TEMPLATE: RadarTemplate = {
  id: 'default',
  name: '默认六维能力',
  axes: [
    { name: '代码逻辑掌握', description: '理解程序执行流程，能够设计合理的算法逻辑' },
    { name: '语法规范运用', description: '正确使用编程语言的语法规则，代码风格规范' },
    { name: '问题排查解决', description: '能够独立发现和解决代码中的错误和问题' },
    { name: '课堂专注参与', description: '课堂学习专注度高，积极参与互动讨论' },
    { name: '创意拓展实现', description: '能够举一反三，创造性地扩展项目功能' },
    { name: '知识点复用能力', description: '能够将已学知识灵活应用到新场景中' },
  ],
};

export function applyRadarTemplate(template: RadarTemplate, current: RadarDimension[] = [], initialScore = 8): RadarDimension[] {
  return template.axes.map(axis => {
    const matching = current.find(dimension => dimension.name === axis.name
      && (dimension.description || '') === axis.description);
    return { ...axis, score: matching?.score ?? initialScore };
  });
}

export function matchingRadarScores(current: RadarDimension[], previous?: RadarDimension[]) {
  if (!previous || current.length < MIN_RADAR_AXES || previous.length !== current.length) return;
  const byName = new Map(previous.map(axis => [axis.name, axis]));
  if (byName.size !== previous.length || new Set(current.map(axis => axis.name)).size !== current.length) return;
  const aligned: RadarDimension[] = [];
  for (const axis of current) {
    const match = byName.get(axis.name);
    if (!match || (match.description !== undefined && axis.description !== undefined && match.description !== axis.description)) return;
    aligned.push(match);
  }
  return aligned;
}
