import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NextRequest } from 'next/server';
import { POST, GET, DELETE } from '../src/app/api/radar-templates/route';
import { buildReportMessages } from '../src/lib/ai/prompt';
import { generateInput } from '../src/lib/ai/validation';
import { applyRadarTemplate, DEFAULT_RADAR_TEMPLATE, matchingRadarScores } from '../src/lib/radar-templates';

const template = {
  id: '27802116-518d-471f-9bde-8f844adf52a0',
  name: '课堂项目',
  axes: [
    { name: '代码逻辑掌握', description: DEFAULT_RADAR_TEMPLATE.axes[0].description },
    { name: '任务拆解', description: '能把大任务拆成小步骤' },
    { name: '调试', description: '' },
  ],
};

test('old reports still compare, and applying a custom template keeps only matching scores', () => {
  const previous = applyRadarTemplate(DEFAULT_RADAR_TEMPLATE).map(({ name }, i) => ({ name, score: i + 1 }));
  const current = applyRadarTemplate(DEFAULT_RADAR_TEMPLATE).reverse();
  assert.deepEqual(matchingRadarScores(current, previous)?.map(axis => axis.score), [6, 5, 4, 3, 2, 1]);
  const snapshot = applyRadarTemplate(template, [{ ...template.axes[0], score: 9 }, { name: '任务拆解', score: 3, description: '不同标准' }]);
  assert.deepEqual(snapshot.map(axis => axis.score), [9, 8, 8]);
  assert.equal(matchingRadarScores(snapshot, previous), undefined);
  assert.equal(matchingRadarScores(snapshot, snapshot.map((axis, i) => i === 1 ? { ...axis, description: '' } : axis)), undefined);
  assert.deepEqual(snapshot[1], { ...template.axes[1], score: 8 });

  const report = { studentName: '测试学生', languageName: 'Python', courseUnitName: 'U1', currentStageContent: '', radarDimensions: snapshot };
  const messages = buildReportMessages(generateInput.parse(report));
  assert.ok(messages[1].content.includes('能把大任务拆成小步骤'));
  assert.ok(!generateInput.safeParse({ ...report, radarDimensions: snapshot.slice(0, 2) }).success);
  const eight = Array.from({ length: 8 }, (_, i) => ({ name: `维度${i + 1}`, score: 7 }));
  assert.ok(generateInput.safeParse({ ...report, radarDimensions: eight }).success);
  assert.ok(!generateInput.safeParse({ ...report, radarDimensions: [...eight, eight[0]] }).success);
});

test('template writes require a verified owner and missing table preserves the default workflow', async () => {
  const originalFetch = globalThis.fetch;
  const keys = ['COZE_SUPABASE_URL', 'COZE_SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'] as const;
  const originalEnv = keys.map(key => process.env[key]);
  process.env.COZE_SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://db.example.test';
  process.env.COZE_SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'fixture-anon';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fixture-service';
  let missing = false;
  let exists = false;
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    const headers = new Headers(init?.headers);
    if (url.pathname === '/auth/v1/user') {
      const user = headers.get('Authorization')?.slice(7);
      if (user === 'a' || user === 'b') return Response.json({ id: user });
      return Response.json({ message: 'invalid token' }, { status: 401 });
    }
    assert.equal(url.pathname, '/rest/v1/radar_templates');
    if (missing) return Response.json({ code: 'PGRST205' }, { status: 404 });
    if (init?.method === 'POST') {
      assert.equal(JSON.parse(String(init.body)).user_id, 'a');
      exists = true;
      return Response.json(template);
    }
    const owner = url.searchParams.get('user_id');
    assert.ok(owner === 'eq.a' || owner === 'eq.b');
    const visible = owner === 'eq.a' && exists;
    if (init?.method === 'PATCH' || init?.method === 'DELETE') {
      assert.equal(url.searchParams.get('id'), `eq.${template.id}`);
      if (!visible) return Response.json({ code: 'PGRST116', details: 'The result contains 0 rows' }, { status: 406 });
      if (init.method === 'DELETE') exists = false;
      return Response.json(template);
    }
    return Response.json(visible ? [template] : []);
  };
  const request = (method: string, user: string, body?: unknown) => new NextRequest(`https://site.example.test/api/radar-templates?id=${template.id}`, {
    method, headers: { Authorization: `Bearer ${user}` }, ...(body ? { body: JSON.stringify(body) } : {}),
  });
  try {
    assert.equal((await GET(request('GET', 'forged'))).status, 401);
    assert.equal((await POST(request('POST', 'a', { ...template, axes: [template.axes[0], template.axes[0], template.axes[1]] }))).status, 400);
    const { name, axes } = template;
    assert.equal((await POST(request('POST', 'a', { name, axes }))).status, 201);
    assert.deepEqual((await (await GET(request('GET', 'a'))).json()).templates, [template]);
    assert.deepEqual((await (await GET(request('GET', 'b'))).json()).templates, []);
    assert.equal((await POST(request('POST', 'b', template))).status, 404);
    assert.equal((await DELETE(request('DELETE', 'b'))).status, 404);
    assert.equal((await POST(request('POST', 'a', template))).status, 200);
    assert.equal((await DELETE(request('DELETE', 'a'))).status, 200);
    missing = true;
    assert.deepEqual(await (await GET(request('GET', 'a'))).json(), { templates: [], storageReady: false });
  } finally {
    globalThis.fetch = originalFetch;
    keys.forEach((key, i) => {
      if (originalEnv[i] === undefined) delete process.env[key];
      else process.env[key] = originalEnv[i];
    });
  }
});
