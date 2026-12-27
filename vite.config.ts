import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { copyFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

// alphaTab's audio worklet (inlined as a data: URL by default) imports ./alphaTab.core.mjs,
// which must sit next to the worklet file. We keep the worklet as a real file and copy core beside it.
const ALPHA_DIST = resolve('node_modules/@coderline/alphatab/dist');

function alphaTabCore(): Plugin {
  return {
    name: 'alphatab-core-next-to-worklet',
    closeBundle() {
      const out = resolve('dist/assets');
      mkdirSync(out, { recursive: true });
      copyFileSync(join(ALPHA_DIST, 'alphaTab.core.mjs'), join(out, 'alphaTab.core.mjs'));
    },
  };
}

export default defineConfig({
  plugins: [react(), alphaTabCore()],
  base: './',
  build: { assetsInlineLimit: 0 },
});
