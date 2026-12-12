/** Pesquisa de satisfação (docs/ux/spec-pesquisa-satisfacao.md). */

export const DEFAULT_SURVEY_DAYS = 7;

export const DEFAULT_SURVEY_TEXT =
  'Oi, {nome}! Já faz {dias} dias do seu {tratamento} aqui na {clinica}. 💚\nConta pra gente como você está? Leva 1 minuto:\n{link}';

/** Sugestão de prazo pelo nome do tratamento: toxina e preenchimento 15, bioestimulador 30, os demais 7. */
export function suggestSurveyDays(treatmentName: string | null | undefined): number {
  const n = (treatmentName ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  if (/bioestimul|sculptra|radiesse|ellanse|colagen/.test(n)) return 30;
  if (/toxina|botox|botul|dysport|xeomin|preench|hialur|labial|rinomodel/.test(n)) return 15;
  return DEFAULT_SURVEY_DAYS;
}

export function surveyUrl(origin: string, token: string) {
  return `${origin.replace(/\/$/, '')}/pesquisa/${token}`;
}

export function buildSurveyMessage(p: {
  template?: string | null; patientName?: string | null; treatmentName?: string | null;
  clinicName?: string | null; days: number; link: string;
}) {
  const first = (p.patientName ?? '').trim().split(/\s+/)[0] || '';
  const tpl = (p.template ?? '').trim() || DEFAULT_SURVEY_TEXT;
  let msg = tpl
    .split('{nome}').join(first)
    .split('{dias}').join(String(p.days))
    .split('{tratamento}').join(p.treatmentName?.trim() || 'atendimento')
    .split('{clinica}').join(p.clinicName?.trim() || 'clínica');
  // Sem o marcador do link, o link vai no fim.
  msg = msg.includes('{link}') ? msg.split('{link}').join(p.link) : `${msg}\n${p.link}`;
  return msg.replace(/Oi, !/, 'Oi!');
}

/** Nota baixa (Q7): pergunta 1–3 com 2 ou menos, indicação 6 ou menos, ou reação. */
export function isLowAnswer(a: { feeling: number; result: number; service: number; nps: number; hadReaction: boolean }) {
  return a.feeling <= 2 || a.result <= 2 || a.service <= 2 || a.nps <= 6 || a.hadReaction;
}

export const SURVEY_QUESTIONS = [
  { key: 'feeling', label: 'Como você está se sentindo depois do procedimento?', min: 1, max: 5 },
  { key: 'result', label: 'Quanto o resultado atendeu sua expectativa?', min: 1, max: 5 },
  { key: 'service', label: 'Como foi o atendimento da equipe?', min: 1, max: 5 },
  { key: 'nps', label: 'De 0 a 10, quanto você indicaria a clínica para uma amiga?', min: 0, max: 10 },
] as const;

export function npsLabel(nps: number | null | undefined) {
  if (nps === null || nps === undefined) return '—';
  return `${nps > 0 ? '+' : ''}${nps}`;
}
