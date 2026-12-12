// npm test -- --config tools/sim/vitest.config.ts
import { defineConfig, mergeConfig } from 'vitest/config';
import base from '../../vitest.config.ts';

export default mergeConfig(base, defineConfig({ test: { include: ['tools/sim/**/*.test.ts'] } }));
