// 반 기록 파일(T5-143): 반 이름마다 방 이름과 찾은 것, 그리고 지금 열려 있는 수업(T5-146). 미니PC 의 server/.data/classes.json 하나에 둔다(gitignore).
// 쓰기는 옆에 새 파일을 만들고 바꿔 끼운다 — 쓰는 도중 꺼져도 지난 기록이 남는다. 읽을 수 없으면 빈 것으로 시작하고, 쓸 수 없어도 수업은 그대로 간다.
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { readOpened, readSaved, type Opened, type Saved, type Shelf } from './board';

/** 이만큼까지만 둔다(오래된 반부터 잊는다) */
const MAX_CLASSES = 60;

export function fileShelf(file: string, log: (s: string) => void = () => {}): Shelf & { done(): Promise<void> } {
  const all = new Map<string, Saved>();
  let opened: Opened | null = null;
  try {
    if (existsSync(file)) {
      const f = JSON.parse(readFileSync(file, 'utf8')) as { classes?: unknown[]; opened?: unknown };
      for (const q of f.classes ?? []) { const v = readSaved(q); if (v?.name) all.set(v.name, v); }
      opened = readOpened(f.opened);
    }
  } catch (e) {
    log(`class records unreadable, starting empty: ${String(e)}`);
    try { renameSync(file, `${file}.bad`); } catch { /* 그대로 */ }
  }
  let busy: Promise<void> | null = null, again = false;
  const write = (): void => {
    if (busy) { again = true; return; }
    busy = (async () => {
      do {
        again = false;
        try {
          mkdirSync(dirname(file), { recursive: true });
          await writeFile(`${file}.new`, JSON.stringify({ v: 1, classes: [...all.values()], ...(opened ? { opened } : {}) }), 'utf8');
          await rename(`${file}.new`, file);
        } catch (e) { log(`class records not saved: ${String(e)}`); }
      } while (again);
      busy = null;
    })();
  };
  return {
    opened: () => opened,
    setOpened(v) { if (JSON.stringify(v) !== JSON.stringify(opened)) { opened = v; write(); } },
    names: () => [...all.values()].sort((a, b) => b.at - a.at).map((v) => v.name),
    load: (name) => { const v = all.get(name); return v ? structuredClone(v) : null; },
    save(v) {
      all.set(v.name, structuredClone(v));
      if (all.size > MAX_CLASSES) { const old = [...all.values()].sort((a, b) => a.at - b.at)[0]; if (old) all.delete(old.name); }
      write();
    },
    drop(name) { if (all.delete(name)) write(); },
    done: async () => { while (busy) await busy; },
  };
}
