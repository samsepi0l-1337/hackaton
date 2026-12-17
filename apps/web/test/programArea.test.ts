import { expect, test } from 'bun:test';
import { selectRegionalPrograms } from '../src/lib/programArea';

function card(id: string, title: string, regions = ['부산'], target: string | null = null) {
  return { resource: { id, title, regions, target, agency: '가상 기관', content: '', procedure: null } };
}

const rows = [
  card('wide-first', '프로그램 하나', ['부울경']),
  card('gangseo', '강서구 창업 교육'),
  card('seo-short', '지원 사업', ['부산'], '서구 거주자'),
  card('yeongdo', '영도 예비창업 지원'),
  card('ulsan', '울산 지원', ['울산']),
  card('seo-follows', '서구 후속 사업'),
  card('wide-last', '프로그램 둘'),
];
const districts = ['서구', '강서구', '영도구'];
const ids = (list: typeof rows) => list.map((x) => x.resource.id);

test('district matches precede region-wide items in the original relative order', () => {
  const { shown, wideIds } = selectRegionalPrograms(rows, '부산', '서구', districts);
  expect(ids(shown)).toEqual(['seo-short', 'seo-follows', 'wide-first', 'wide-last']);
  expect([...wideIds]).toEqual(['wide-first', 'wide-last']);
});

test('longer names consume overlapping tokens and short region names stay exact', () => {
  expect(ids(selectRegionalPrograms(rows, '부산', '강서구', districts).shown))
    .toEqual(['gangseo', 'wide-first', 'wide-last']);
  expect(ids(selectRegionalPrograms(rows, '부산', '영도구', districts).shown))
    .toEqual(['yeongdo', 'wide-first', 'wide-last']);
  const short = [card('water', '물의 中이 아니라 중 수질'), card('jung', '중구 공고')];
  expect([...selectRegionalPrograms(short, '부산', '중구', ['중구']).wideIds]).toEqual(['water']);
});

test('unfiltered and area-only routes preserve input order and region semantics', () => {
  expect(selectRegionalPrograms(rows, undefined, undefined, []).shown).toBe(rows);
  const area = selectRegionalPrograms(rows, '부산', undefined, districts);
  expect(ids(area.shown)).toEqual(ids(rows).filter((id) => id !== 'ulsan'));
  expect(area.wideIds.size).toBe(0);
});
