// Gera dist-arquivo/vmo-plataforma.html: um único arquivo que abre com duplo clique (Edge ou Chrome).
// Útil na fase local, antes de existir servidor. Uso: npm run build:arquivo
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const pasta = 'dist-arquivo';
let html = readFileSync(join(pasta, 'index.html'), 'utf8');
const assets = join(pasta, 'assets');
for (const f of readdirSync(assets)) {
  const conteudo = readFileSync(join(assets, f), 'utf8');
  if (f.endsWith('.js')) {
    html = html.replace(new RegExp(`<script type="module" crossorigin src="\\./assets/${f}"></script>`), () => `<script type="module">${conteudo}</script>`);
  } else if (f.endsWith('.css')) {
    html = html.replace(new RegExp(`<link rel="stylesheet" crossorigin href="\\./assets/${f}">`), () => `<style>${conteudo}</style>`);
  }
}
const favicon = readFileSync(join(pasta, 'favicon.svg')).toString('base64');
html = html.replace('href="./favicon.svg"', `href="data:image/svg+xml;base64,${favicon}"`);
mkdirSync(pasta, { recursive: true });
writeFileSync(join(pasta, 'vmo-plataforma.html'), html);
console.log(`${pasta}/vmo-plataforma.html (${Math.round(html.length / 1024)} kB)`);
