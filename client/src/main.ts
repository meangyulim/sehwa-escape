// 진입점. 1단계 전까지는 기준 장면(art/lookdev)을 띄운다. 게임 화면이 생기면 ?mode=game 등으로 나눈다.
import './ui/noZoom';

const query = new URLSearchParams(location.search);
// 옛 혼자 해 보기 주소(?mode=player, 1단계 시제품)는 같은 층·chaser 값으로 최신 게임(?mode=solo)으로 넘긴다(T3-45). 시제품은 ?mode=proto(도구용)
if (query.get('mode') === 'player') {
  const next = new URLSearchParams({ mode: 'solo' });
  for (const k of ['floor', 'chaser']) { const v = query.get(k); if (v !== null) next.set(k, v); }
  location.replace(`${location.pathname}?${next}${location.hash}`);
}
// 스토리만 보기(T5-112, 12/25 선생님: "부장님 없는 테스트도 있나 스토리만 빠르게 보려고"): 혼자 하기에 '다음' 단추를 얹은 것(solo/story.ts). 혼자 하기인지는 여러 곳이 주소로 알아본다 → 주소를 먼저 바꿔 적는다
if (query.get('mode') === 'story') {
  query.set('mode', 'solo'); query.set('story', '1');
  history.replaceState(null, '', `${location.pathname}?${query}${location.hash}`);
}
// 주소 하나(T5-105): 아무것도 안 붙은 주소 = 학생 입장(거기서 선생님도 들어간다). 기준 장면은 ?mode=lookdev, 또는 그 도구들이 쓰는 ?view=
// ?screen=1 = 교실 앞 화면(T5-143): 선생님의 문으로 들어가 조작 없는 그림만 띄운다
const mode = query.get('teacher') === '1' || query.get('screen') === '1' ? 'teacher' : query.get('mode') ?? (query.has('view') || query.has('shot') ? 'lookdev' : 'lobby');
if (mode === 'teacher' || mode === 'lobby') void import('./ui/entry').then(m => m.enter(mode, query));
if (mode === 'solo') void import('./solo').then(m => m.enterSolo(query));
if (mode === 'sound') void import('./audio/soundTest').then(m => m.soundTest());
if (mode === 'world') void import('./world/dev');
if (mode === 'proto') void import('./player/demo');
if (mode === 'lookdev') void import('./art/lookdev/lookdev');
