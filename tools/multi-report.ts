// Convert the server's unmodified 30-second samples and cumulative bot counters to Markdown.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

interface Sample {
  elapsed: number;
  server?: {
    stats: string; players: number; conns: number;
    tickAvgMs: number; tickMaxMs: number; heapMB: number; rssMB: number;
  };
  count?: number; duration?: number; startAfter?: number;
  done?: boolean; start?: boolean;
  welcome: number; teamed: number; night: number; snap: number; correct: number;
  hidden: number; caught: number; rescued: number; stood: number;
  closed: number; reconnected: number; errors: Record<string, number>;
}
const rate = (value: number, baseline: number) => 100 * (value / baseline - 1);
const percent = (value: number) => `${value > 0 ? '+' : ''}${value.toFixed(1)}%`;
const errorCount = (s: Sample) => Object.values(s.errors).reduce((a, b) => a + b, 0);

export function writeLoadReport(out: string) {
  const rows: Sample[] = readFileSync(join(out, 'samples.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line));
  const first = rows[0]!;
  const last = rows.at(-1)!;
  const samples = rows.filter((s): s is Sample & { server: NonNullable<Sample['server']> } => !!s.server);
  if (!samples.length) return false;
  const base = samples[0]!.server, end = samples.at(-1)!.server;
  const avg = samples.reduce((sum, s) => sum + s.server.tickAvgMs, 0) / samples.length;
  const max = Math.max(...samples.map(s => s.server.tickMaxMs));
  const growth = (key: 'heapMB' | 'rssMB') => rate(end[key], base[key]);
  const expected = Math.floor(first.duration! / 30000);
  const started = rows.find(s => s.start);
  const complete = !!last.done && samples.length === expected && samples.every(s =>
    s.server.players === first.count && s.server.conns >= first.count! + 1);      // the teacher, and the front screen of a free class
  const report = [
    '# T2-4 멀티플레이 부하 시험', '',
    `학생 봇 ${first.count}명과 교사 1명, 설정 시간 ${first.duration! / 60000}분. 첫 서버 표본은 ${base.stats}.`,
    `30초 표본 ${samples.length}/${expected}개. ${complete ? '모든 구간에서 전원 연결 확인.' : '표본 수, 종료 기록 또는 접속 인원 확인 필요.'}`,
    `입장 ${last.welcome}명, 시작 시 조 배정 ${started?.teamed ?? '-'}명, 밤 전환 ${last.night}명. 시작 명령 ${started ? started.elapsed + '초' : '없음'}.`,
    '', '| 지표 | 측정 | 목표 | 판정 |', '|---|---:|---:|---|',
    ...([
      ['틱 평균', avg.toFixed(3) + ' ms', '≤ 2 ms', avg <= 2],
      ['틱 최대', max.toFixed(3) + ' ms', '≤ 5 ms', max <= 5],
      ['힙 변화', percent(growth('heapMB')), '≤ 10%', growth('heapMB') <= 10],
      ['RSS 변화', percent(growth('rssMB')), '≤ 10%', growth('rssMB') <= 10],
      ['오류', errorCount(last), '0', !errorCount(last)],
    ] as const).map(([key, value, target, ok]) => `| ${key} | ${value} | ${target} | ${ok ? '통과' : '초과'} |`),
    '', `끊김 ${last.closed}회, 토큰 재접속 성공 ${last.reconnected}회. 오류 코드별 누계 \`${JSON.stringify(last.errors)}\`.`,
    `숨기 ${last.hidden}회, 잡힘 ${last.caught}회, 구출 ${last.rescued}회, 스스로 일어나기 ${last.stood}회.`,
    `스냅샷 ${last.snap}개, 서버 위치 보정(correct.speed) ${last.correct}회. 위치 보정은 오류 응답과 따로 셌다.`,
    '', '틱 평균은 30초 구간 평균의 산술평균이며, 최대는 모든 구간 중 가장 큰 값이다. 첫 구간도 포함한다.',
    `평균 2ms 초과 ${samples.filter(s => s.server.tickAvgMs > 2).length}구간, 최대 5ms 초과 ${samples.filter(s => s.server.tickMaxMs > 5).length}구간.`,
    '메모리 변화는 첫 30초 표본 대비 각 표본의 변화율이다. 오류·끊김·재접속은 구간별 횟수이며 정상 종료는 제외한다.',
    '', '| 경과(초) | 학생/접속 | 평균(ms) | 최대(ms) | 힙(MB) | 힙 변화 | RSS(MB) | RSS 변화 | 오류 | 끊김 | 재접속 |',
    '|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
  ];
  let prev = first;
  for (const sample of samples) {
    const s = sample.server;
    report.push('| ' + [
      sample.elapsed, `${s.players}/${s.conns}`, s.tickAvgMs.toFixed(3), s.tickMaxMs.toFixed(3),
      s.heapMB, percent(rate(s.heapMB, base.heapMB)), s.rssMB, percent(rate(s.rssMB, base.rssMB)),
      errorCount(sample) - errorCount(prev), sample.closed - prev.closed, sample.reconnected - prev.reconnected,
    ].join(' | ') + ' |');
    prev = sample;
  }
  writeFileSync(join(out, 'report.md'), report.join('\n') + '\n');
  return complete;
}
