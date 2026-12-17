// Standalone browser regression against the production web bundle; no Rust API needed.
import assert from 'node:assert/strict';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');
const base = 'http://127.0.0.1:15173';
const dist = fileURLToPath(new URL('../apps/web/dist', import.meta.url));

function card(id, title, region = '부산') {
  return {
    resource: { id, title, regions: [region], agency: '테스트 기관', content: '테스트 공고',
      type: '교육', recruitStatus: 'always', target: null, procedure: null, url: null,
      stages: [], prep: null, affiliationLimit: null, costPeriod: null, endDate: null,
      checkedAt: null, sourceExcerpt: null, industryTags: [], capabilityTags: [],
      contextIds: [], conditions: null, test: false },
    reason: '테스트', reasonProvenance: 'rule', condition: { status: 'check', checks: [] },
    regionMatch: false, liked: false, views: 0,
  };
}

const district = Array.from({ length: 10 }, (_, i) => card(`district-${i}`, `서구 공고 ${i}`));
const wide = [card('wide-0', '지역 공고 A'), card('wide-1', '지역 공고 B', '부울경')];
const excluded = [
  card('other-district', '강서구 공고'),
  card('other-region', '서구 다른 지역 공고', '울산'),
  ...Array.from({ length: 7 }, (_, i) => card(`other-${i}`, `해운대구 공고 ${i}`)),
];
// Wide cards arrive first, but only exact-district cards belong on the filtered first page.
const cards = [...wide, ...excluded, ...district];
const ids = (rows) => rows.map(({ resource }) => `/programs/${resource.id}`);

test('district paging and submitted search preserve order without refetching on local changes', async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, headless: true });
  try {
    const page = await browser.newPage({ serviceWorkers: 'block' });
    page.setDefaultTimeout(8000);
    const queries = [];
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== base) return route.abort();
      if (url.pathname === '/api/auth/me') return route.fulfill({ json: { user: null } });
      if (url.pathname === '/api/resources') {
        const q = url.searchParams.get('q');
        queries.push(q);
        return route.fulfill({ json: { items: q === '서구 공고 3' ? [district[3]] : cards } });
      }
      if (url.pathname.startsWith('/api/')) return route.abort();
      const path = resolve(dist, '.' + (url.pathname === '/programs' ? '/index.html' : url.pathname));
      if (!path.startsWith(dist + sep)) return route.abort();
      return route.fulfill({ path });
    });

    const waitCards = (rows) => page.waitForFunction((expected) => {
      const actual = Array.from(document.querySelectorAll('article h3 a'), (a) => a.getAttribute('href'));
      return actual.length === expected.length && actual.every((href, i) => href === expected[i]);
    }, ids(rows));
    const urlParams = () => new URL(page.url()).searchParams;
    const afterRender = () => page.evaluate(() => new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))));

    await page.goto(base + '/programs');
    await waitCards(cards.slice(0, 10));
    assert.deepEqual(queries, [null]);

    await page.locator('#rr').click();
    await page.getByRole('button', { name: '부산', exact: true }).click();
    await page.getByRole('button', { name: '서구', exact: true }).click();
    await waitCards(district);
    assert.equal(urlParams().get('region'), '부산');
    assert.equal(urlParams().get('district'), '서구');

    const pagination = page.getByRole('navigation', { name: '페이지' });
    await pagination.getByRole('button', { name: '2', exact: true }).click();
    await waitCards(wide);
    assert.equal(await pagination.locator('[aria-current="page"]').textContent(), '2');
    assert.equal(urlParams().get('page'), '2');
    assert.equal(await page.locator('article').getByText('부산 전역', { exact: true }).count(), 2);

    await page.locator('#rq').fill('  서구 공고 3  ');
    await afterRender();
    await waitCards(wide);
    assert.equal(urlParams().has('q'), false);
    assert.equal(urlParams().get('page'), '2');
    assert.deepEqual(queries, [null], 'selecting a district, paging, and typing must not refetch');

    await page.locator('#rq').press('Enter');
    await waitCards([district[3]]);
    assert.equal(urlParams().get('q'), '서구 공고 3');
    assert.equal(urlParams().get('district'), '서구');
    assert.equal(urlParams().has('page'), false);
    assert.deepEqual(queries, [null, '서구 공고 3']);
  } finally {
    await browser.close();
  }
});
