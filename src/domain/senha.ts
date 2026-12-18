import type { Pessoa } from './types.ts';

// Senha local (fase de testes, sem servidor). Guarda só hash SHA-256 iterado com sal, nunca a senha.
// SHA-256 em JS puro: crypto.subtle não existe fora de contexto seguro (http na rede, celular).
// Na fase servidor o login passa a ser a conta Microsoft (Entra ID) e estes campos deixam de ser usados.

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256(dados: Uint8Array): Uint8Array {
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const tam = ((dados.length + 9 + 63) >> 6) << 6;
  const m = new Uint8Array(tam);
  m.set(dados);
  m[dados.length] = 0x80;
  const bits = dados.length * 8;
  const dv = new DataView(m.buffer);
  dv.setUint32(tam - 8, Math.floor(bits / 2 ** 32));
  dv.setUint32(tam - 4, bits >>> 0);
  const w = new Uint32Array(64);
  const rot = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let i = 0; i < tam; i += 64) {
    for (let t = 0; t < 16; t++) w[t] = dv.getUint32(i + t * 4);
    for (let t = 16; t < 64; t++) {
      const s0 = rot(w[t - 15], 7) ^ rot(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rot(w[t - 2], 17) ^ rot(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const t1 = (h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[t] + w[t]) >>> 0;
      const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 8; i++) new DataView(out.buffer).setUint32(i * 4, H[i]);
  return out;
}

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const ITERACOES = 5000;

export function hashSenha(senha: string, sal: string): string {
  const enc = new TextEncoder();
  let h = sha256(enc.encode(`${sal}:${senha}`));
  const salB = enc.encode(sal);
  for (let i = 1; i < ITERACOES; i++) {
    const m = new Uint8Array(h.length + salB.length);
    m.set(h);
    m.set(salB, h.length);
    h = sha256(m);
  }
  return hex(h);
}

export function novoSal(): string {
  const b = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(b);
  else for (let i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256);
  return hex(b);
}

export const MIN_SENHA = 8;

export function validarSenha(senha: string): string | undefined {
  if (senha.length < MIN_SENHA) return `Use pelo menos ${MIN_SENHA} caracteres.`;
  if (!/[a-zA-Z]/.test(senha) || !/\d/.test(senha)) return 'Misture letras e números.';
}

/** Campos de acesso a gravar na pessoa. */
export function definirSenha(senha: string, provisoria: boolean): Pick<Pessoa, 'senhaHash' | 'senhaSal' | 'trocarSenha'> {
  const senhaSal = novoSal();
  return { senhaSal, senhaHash: hashSenha(senha, senhaSal), trocarSenha: provisoria };
}

export const normalizarLogin = (s?: string) => (s ?? '').trim().toLowerCase();

/** Sugestão de usuário: e-mail, ou nome.sobrenome sem acento. */
export function sugerirLogin(p: Pick<Pessoa, 'nome' | 'email'>): string {
  if (p.email) return normalizarLogin(p.email);
  const partes = p.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z\s]/g, '').split(/\s+/).filter(Boolean);
  return partes.length > 1 ? `${partes[0]}.${partes[partes.length - 1]}` : (partes[0] ?? '');
}

export const temAcesso = (p: Pessoa) => p.ativo && !p.placeholder && !!p.senhaHash && !!p.login;

/** Confere usuário e senha. Devolve a pessoa ou undefined (mensagem única, sem dizer o que errou). */
export function autenticar(pessoas: Pessoa[], login: string, senha: string): Pessoa | undefined {
  const alvo = normalizarLogin(login);
  const p = pessoas.find((x) => temAcesso(x) && normalizarLogin(x.login) === alvo);
  if (!p || hashSenha(senha, p.senhaSal ?? '') !== p.senhaHash) return undefined;
  return p;
}

export function credenciais(p: Pessoa): Partial<Pessoa> {
  const { login, senhaHash, senhaSal, trocarSenha, ultimoAcesso, perfil } = p;
  return Object.fromEntries(Object.entries({ login, senhaHash, senhaSal, trocarSenha, ultimoAcesso, perfil }).filter(([, v]) => v !== undefined));
}
