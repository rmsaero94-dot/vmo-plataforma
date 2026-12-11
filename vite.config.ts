import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// O CSS do Gantt baixa fontes de um CDN externo. Removemos: a plataforma não faz chamadas para fora.
function semFontesExternas(): Plugin {
  return {
    name: 'sem-fontes-externas',
    enforce: 'pre',
    transform(code, id) {
      if (!id.includes('@svar-ui') || !id.endsWith('.css')) return;
      return code.replace(/@font-face\s*{[^}]*cdn\.svar\.dev[^}]*}/g, '');
    },
  };
}

export default defineConfig(({ mode }) => {
  // Modo "arquivo": tudo num HTML só (imagens embutidas, sem divisão de código).
  const arquivo = mode === 'arquivo';
  return {
    plugins: [semFontesExternas(), react()],
    // Caminhos relativos: o build abre de qualquer pasta ou servidor.
    base: './',
    build: arquivo
      ? {
          outDir: 'dist-arquivo',
          assetsInlineLimit: 10_000_000,
          cssCodeSplit: false,
          rolldownOptions: { output: { inlineDynamicImports: true } },
        }
      : undefined,
  };
});
