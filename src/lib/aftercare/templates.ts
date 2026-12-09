// Pós-sessão: modelos de cuidados e montagem da mensagem (docs/ux/spec-pos-sessao.md).
// Orientação geral da clínica; a Dra revisa e edita antes do 1º envio.
import { format } from 'date-fns';

export type AftercareTemplate = { key: string; label: string; text: string };

export const AFTERCARE_TEMPLATES: AftercareTemplate[] = [
  { key: 'toxina', label: 'Toxina botulínica', text: [
    'Fique em pé ou sentada nas próximas 4 horas (não deite).',
    'Não massageie nem aperte a região por 24 horas.',
    'Evite academia, sauna e calor forte por 24 horas.',
    'Faça caretas leves (franzir e relaxar) nas primeiras horas.',
    'O efeito começa em 3 a 7 dias; o resultado final aparece em até 15 dias.',
  ].join('\n') },
  { key: 'preenchimento', label: 'Preenchimento', text: [
    'Inchaço e roxinhos leves são normais nos primeiros dias.',
    'Use compressa fria (gelo envolto em pano) por 10 minutos, algumas vezes ao dia, nas primeiras 48 horas.',
    'Não massageie a região, a não ser que a Dra tenha orientado.',
    'Evite academia, sauna, sol forte e bebida alcoólica por 48 horas.',
    'Dor forte, pele muito branca ou arroxeada na região: fale com a gente na hora.',
  ].join('\n') },
  { key: 'peeling', label: 'Peeling', text: [
    'A pele pode ficar vermelha, sensível e descascar. Não arranque as pelinhas.',
    'Lave o rosto só com água e sabonete suave; seque sem esfregar.',
    'Use protetor solar e reaplique a cada 3 horas, mesmo em casa.',
    'Não use ácidos, esfoliantes nem maquiagem por 5 dias (ou como a Dra orientar).',
    'Evite sol, piscina e sauna por 7 dias.',
  ].join('\n') },
  { key: 'laser', label: 'Laser e luz pulsada', text: [
    'Vermelhidão e calor na pele são normais nas primeiras horas.',
    'Use compressa fria se sentir ardor.',
    'Use protetor solar todos os dias e evite sol por 15 dias.',
    'Não use ácidos nem esfoliantes por 7 dias.',
    'Bolhas ou casquinhas: não mexa e fale com a gente.',
  ].join('\n') },
  { key: 'bioestimulador', label: 'Bioestimulador', text: [
    'Faça a massagem na região como a Dra ensinou (regra 5-5-5: 5 minutos, 5 vezes ao dia, por 5 dias), se indicado.',
    'Inchaço e roxinhos leves são normais nos primeiros dias.',
    'Evite academia, sauna e sol forte por 48 horas.',
    'O resultado aparece aos poucos, ao longo de semanas.',
  ].join('\n') },
  { key: 'limpeza', label: 'Limpeza de pele', text: [
    'A pele pode ficar avermelhada por algumas horas.',
    'Não use maquiagem nas próximas 12 horas.',
    'Use protetor solar e evite sol forte por 48 horas.',
    'Não esprema espinhas nem use esfoliantes por 7 dias.',
  ].join('\n') },
  { key: 'depilacao', label: 'Depilação a laser', text: [
    'Vermelhidão e pontinhos na pele são normais nas primeiras horas.',
    'Evite sol na região por 15 dias e use protetor solar.',
    'Não use cera nem pinça entre as sessões (pode usar lâmina).',
    'Evite desodorante, perfume e cremes na região por 24 horas.',
  ].join('\n') },
  { key: 'corporal', label: 'Corporal', text: [
    'Beba bastante água nos próximos dias.',
    'Evite bebida alcoólica e alimentos muito salgados por 48 horas.',
    'Faça caminhada leve para ajudar a circulação, se não houver orientação contrária.',
    'Use a cinta ou malha só se a Dra tiver indicado.',
  ].join('\n') },
];

export const DEFAULT_FOLLOWUP_TEXT = 'Oi, {nome}! Passando para saber como você está depois do procedimento. 💚 Qualquer dúvida, é só responder por aqui.';

export const AFTERCARE_DISCLAIMER = 'Orientação geral da clínica. A responsabilidade pelo conteúdo é do profissional responsável.';

export function firstName(fullName: string | null | undefined): string {
  return (fullName || '').trim().split(/\s+/)[0] || '';
}

/** Uma linha por cuidado → lista com "•". */
export function bulletList(text: string | null | undefined): string {
  return (text || '')
    .split('\n')
    .map((l) => l.trim().replace(/^[•\-*]\s*/, ''))
    .filter(Boolean)
    .map((l) => `• ${l}`)
    .join('\n');
}

export type AftercareInput = {
  patientName: string | null;
  treatmentName: string | null;
  aftercareText: string | null;
  evaluation: boolean;
  nextSessionAt: string | null;
};

/** Mensagem pronta (a Dra pode editar antes de enviar). */
export function buildAftercareMessage(i: AftercareInput): string {
  const name = firstName(i.patientName);
  const lines = [`Obrigada pela visita hoje${name ? `, ${name}` : ''}! 💚`];
  const care = i.evaluation ? '' : bulletList(i.aftercareText);
  if (care) {
    lines.push('', `Cuidados para os próximos dias${i.treatmentName ? ` após ${i.treatmentName}` : ''}:`, care);
  }
  lines.push('', 'Qualquer reação diferente, fale com a gente por aqui.');
  if (i.nextSessionAt) {
    lines.push('', `Sua próxima sessão: ${format(new Date(i.nextSessionAt), "dd/MM/yyyy 'às' HH:mm")}.`);
  }
  return lines.join('\n');
}

export function followupMessage(template: string | null | undefined, patientName: string | null): string {
  return (template?.trim() || DEFAULT_FOLLOWUP_TEXT).replace(/\{nome\}/g, firstName(patientName));
}
