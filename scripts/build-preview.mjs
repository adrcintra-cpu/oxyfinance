// Gera a prévia demonstrativa em um único HTML (dist-preview/index.html),
// sem depender do Vite: esbuild para o TSX e a API JS do Tailwind v4 para o CSS.
// Uso: node scripts/build-preview.mjs  (NODE_PATH pode apontar para node_modules globais)
import { build } from 'esbuild';
import { compile } from 'tailwindcss';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(import.meta.url);
const nodePaths = (process.env.NODE_PATH ?? '').split(':').filter(Boolean);

const js = await build({
  entryPoints: [path.join(root, 'src/main.tsx')],
  bundle: true, minify: true, write: false, format: 'iife', target: 'es2020', jsx: 'automatic',
  nodePaths, loader: { '.css': 'empty' },
  alias: { '@supabase/supabase-js': path.join(root, 'scripts/stub-supabase.js'), 'pluggy-connect-sdk': path.join(root, 'scripts/stub-supabase.js') },
  define: { 'process.env.NODE_ENV': '"production"', __OXY_DEMO__: 'true', 'import.meta.env': '{}' },
  logLevel: 'warning',
});

function arquivos(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? arquivos(p) : /\.(tsx?|html)$/.test(f) ? [p] : [];
  });
}
const candidatos = new Set();
for (const f of [...arquivos(path.join(root, 'src'))]) {
  for (const m of readFileSync(f, 'utf8').matchAll(/[A-Za-z0-9_\-:/.\[\]()%#!,]+/g)) candidatos.add(m[0]);
}
const twDir = path.join(root, 'node_modules/tailwindcss');
const css = readFileSync(path.join(root, 'src/styles/globals.css'), 'utf8');
const compiler = await compile(css, {
  base: root,
  loadStylesheet: async (id) => {
    const file = id === 'tailwindcss' ? path.join(twDir, 'index.css') : path.join(twDir, id.replace('tailwindcss/', ''));
    return { content: readFileSync(file, 'utf8'), base: twDir, path: file };
  },
});
const outCss = compiler.build([...candidatos]);

const html = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>OxyFinance · Oxyhub</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Saira:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
<style>${outCss}</style></head>
<body><div id="root"></div><script>${js.outputFiles[0].text}</script></body></html>`;
mkdirSync(path.join(root, 'dist-preview'), { recursive: true });
writeFileSync(path.join(root, 'dist-preview/index.html'), html);
console.log(`dist-preview/index.html · ${(html.length / 1024).toFixed(0)} KB`);
