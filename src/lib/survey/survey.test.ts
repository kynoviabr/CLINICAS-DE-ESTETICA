import { describe, it, expect } from 'vitest';
import { buildSurveyMessage, isLowAnswer, suggestSurveyDays, surveyUrl, npsLabel } from './survey';

describe('suggestSurveyDays', () => {
  it('sugere pelo tipo do tratamento', () => {
    expect(suggestSurveyDays('Toxina botulínica')).toBe(15);
    expect(suggestSurveyDays('Preenchimento labial')).toBe(15);
    expect(suggestSurveyDays('Bioestimulador de colágeno')).toBe(30);
    expect(suggestSurveyDays('Limpeza de pele')).toBe(7);
    expect(suggestSurveyDays(null)).toBe(7);
  });
});

describe('buildSurveyMessage', () => {
  const link = surveyUrl('https://app.x/', 'abc');
  it('usa o texto padrão com primeiro nome, dias, tratamento e link', () => {
    const m = buildSurveyMessage({ patientName: 'Karine Souza', treatmentName: 'Toxina', clinicName: 'Clínica X', days: 15, link });
    expect(m).toContain('Oi, Karine!');
    expect(m).toContain('15 dias do seu Toxina aqui na Clínica X');
    expect(m).toContain('https://app.x/pesquisa/abc');
  });
  it('põe o link no fim quando o texto da clínica não tem {link}', () => {
    const m = buildSurveyMessage({ template: 'Olá {nome}', patientName: 'Ana', days: 7, link });
    expect(m).toBe('Olá Ana\nhttps://app.x/pesquisa/abc');
  });
});

describe('isLowAnswer', () => {
  it('segue a regra Q7', () => {
    const ok = { feeling: 5, result: 5, service: 5, nps: 9, hadReaction: false };
    expect(isLowAnswer(ok)).toBe(false);
    expect(isLowAnswer({ ...ok, result: 2 })).toBe(true);
    expect(isLowAnswer({ ...ok, nps: 6 })).toBe(true);
    expect(isLowAnswer({ ...ok, nps: 7 })).toBe(false);
    expect(isLowAnswer({ ...ok, hadReaction: true })).toBe(true);
  });
  it('formata o índice de indicação', () => {
    expect(npsLabel(50)).toBe('+50');
    expect(npsLabel(-20)).toBe('-20');
    expect(npsLabel(null)).toBe('—');
  });
});
