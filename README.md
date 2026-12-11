# Plataforma VMO

Gestão do portfólio, dos programas (Vetor, Fluxo, Lastro), dos projetos e dos subprojetos do VMO da AGEO.

Repositório privado: contém dados da empresa. Não compartilhe.

## Rodar

Requer Node.js 22 ou mais recente.

```bash
npm install
npm run dev      # desenvolvimento em http://localhost:5173
npm test         # regras de negócio (datas dos gates, farol, códigos)
npm run build    # gera a pasta dist/ para publicar
npm run build:arquivo  # gera dist-arquivo/vmo-plataforma.html, um arquivo só que abre com duplo clique
```

A pasta `dist/` é estática: abre em qualquer servidor web interno (IIS, nginx) sem configuração.

## Fase local (dezembro de 2026 até a TI liberar o servidor)

- Os dados ficam no IndexedDB do navegador. Cada navegador tem a sua base.
- No primeiro acesso, a base é carregada com os cadastros padrão dos manuais Rev.02 e a carteira 2027 da planilha de capacidade Rev.09 (`src/data/carteira-2027.json`).
- O usuário é escolhido no seletor do topo. Não há senha nesta fase: as restrições de perfil escondem telas, mas não protegem os dados. Use HH fictício nos testes.
- Faça cópia diária em **Dados > Exportar base**.

## Fase servidor (após validação 100%)

A tela não muda. Trocam três peças:

1. `src/data/store.ts` passa a chamar a API em vez do IndexedDB.
2. API Node.js + TypeScript com SQL Server da empresa (as regras de `src/domain` são reaproveitadas).
3. Login Microsoft (Entra ID) substitui o seletor de usuário em `src/session/sessao.tsx`.

## Estrutura

```
src/
  domain/    tipos, regras puras e permissões por perfil
  data/      IndexedDB (Dexie), operações, carga inicial
  session/   usuário atual
  ui/        layout, componentes, Gantt
  pages/     telas
  styles/    identidade VMO (cores do manual, geração 2)
```
