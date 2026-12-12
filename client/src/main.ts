// 진입점. 1단계 전까지는 기준 장면(art/lookdev)을 띄운다. 게임 화면이 생기면 ?mode=game 등으로 나눈다.
import './ui/noZoom';

const mode = new URLSearchParams(location.search).get('mode') ?? 'lookdev';
if (mode === 'world') void import('./world/dev');
if (mode === 'player') void import('./player/demo');
if (mode === 'lookdev') void import('./art/lookdev/lookdev');
