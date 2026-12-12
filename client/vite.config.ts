import { defineConfig, type Plugin } from 'vite';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';

// public/private/ (gitignore: reference images, never shipped) must not be copied into the build (P-16).
function dropPrivate(): Plugin {
  let outDir = 'dist';
  return {
    name: 'drop-private', apply: 'build',
    configResolved(c) { outDir = resolve(c.root, c.build.outDir); },
    closeBundle() { rmSync(resolve(outDir, 'private'), { recursive: true, force: true }); },
  };
}

// BASE_PATH is set by the Pages workflow (repo name). Local dev uses '/'.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  server: { host: true, port: 5173 },
  plugins: [dropPrivate()],
});
