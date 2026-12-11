// KPIs em horas: guardados em horas decimais (1,5) e mostrados/lidos como 00:00 (01:30).

/** Unidade de horas: "h", "hora(s)", "hh:mm". */
export function ehHora(unidade?: string): boolean {
  return /^(h|hs|hora|horas|hh:mm)$/i.test((unidade ?? '').trim());
}

/** 1,5 → "01:30"; 125,25 → "125:15"; negativos com sinal. */
export function formatarHoras(v: number): string {
  const sinal = v < 0 ? '-' : '';
  let min = Math.round(Math.abs(v) * 60);
  const h = Math.floor(min / 60);
  min -= h * 60;
  return `${sinal}${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** Número digitado: aceita 1.234,5 e, se a unidade for horas, também 01:30. Vazio → undefined; inválido → NaN. */
export function lerValorKpi(texto: string, unidade?: string): number | undefined {
  const t = texto.trim();
  if (!t) return undefined;
  const hm = /^(-)?(\d+):([0-5]?\d)$/.exec(t);
  if (hm && ehHora(unidade)) return (hm[1] ? -1 : 1) * (Number(hm[2]) + Number(hm[3]) / 60);
  return Number(t.replace(/\./g, '').replace(',', '.'));
}

/** Texto para o campo de edição: 00:00 para horas; número pt-BR nos demais. */
export function textoValorKpi(v: number | undefined, unidade?: string): string {
  if (v === undefined || Number.isNaN(v)) return '';
  return ehHora(unidade) ? formatarHoras(v) : v.toLocaleString('pt-BR', { maximumFractionDigits: 4 });
}
