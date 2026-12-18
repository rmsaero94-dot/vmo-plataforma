import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { autenticar, definirSenha, sha256, sugerirLogin, validarSenha } from './senha.ts';
import type { Pessoa } from './types.ts';

test('sha256 igual ao do Node', () => {
  for (const s of ['', 'abc', 'x'.repeat(55), 'y'.repeat(64), 'ção'.repeat(40)]) {
    const meu = Buffer.from(sha256(new TextEncoder().encode(s))).toString('hex');
    assert.equal(meu, createHash('sha256').update(s).digest('hex'));
  }
});

test('autentica com usuário e senha certos; recusa errados, inativos e sem senha', () => {
  const p: Pessoa = { id: 'a', nome: 'Ana', perfil: 'lider', equipeVmo: true, placeholder: false, ativo: true, login: 'ana.souza', ...definirSenha('senha123', false) };
  assert.equal(autenticar([p], ' Ana.Souza ', 'senha123')?.id, 'a');
  assert.equal(autenticar([p], 'ana.souza', 'senha124'), undefined);
  assert.equal(autenticar([{ ...p, ativo: false }], 'ana.souza', 'senha123'), undefined);
  assert.equal(autenticar([{ ...p, senhaHash: undefined }], 'ana.souza', 'senha123'), undefined);
});

test('regras de senha e sugestão de usuário', () => {
  assert.ok(validarSenha('curta1'));
  assert.ok(validarSenha('semnumeros'));
  assert.equal(validarSenha('boa12345'), undefined);
  assert.equal(sugerirLogin({ nome: 'Flávio de Araújo Lima' }), 'flavio.lima');
  assert.equal(sugerirLogin({ nome: 'X', email: 'A@B.com' }), 'a@b.com');
});
