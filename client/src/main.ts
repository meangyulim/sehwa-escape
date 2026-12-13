// 진입점. 1단계 전까지는 기준 장면(art/lookdev)을 띄운다. 게임 화면이 생기면 ?mode=game 등으로 나눈다.
import './ui/noZoom';

const query = new URLSearchParams(location.search);
const mode = query.get('teacher') === '1' ? 'teacher' : query.get('mode') ?? 'lookdev';
if (mode === 'teacher' || mode === 'lobby') void import('./ui/entry').then(m => m.enter(mode, query));
if (mode === 'sound') void import('./audio/soundTest').then(m => m.soundTest());
if (mode === 'world') void import('./world/dev');
if (mode === 'player') void import('./player/demo');
if (mode === 'lookdev') void import('./art/lookdev/lookdev');
