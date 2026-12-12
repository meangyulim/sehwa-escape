import { defineConfig } from 'vite';

// BASE_PATH is set by the Pages workflow (repo name). Local dev uses '/'.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  server: { host: true, port: 5173 },
});
