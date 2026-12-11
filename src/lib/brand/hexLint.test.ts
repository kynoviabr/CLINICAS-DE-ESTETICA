import { describe, expect, it } from 'vitest';
import { ESLint } from 'eslint';

const lint = async (code: string, file = 'src/pages/Teste.tsx') => {
  const eslint = new ESLint({ cwd: process.cwd() });
  const [r] = await eslint.lintText(code, { filePath: file });
  return r.messages.filter((m) => m.ruleId === 'no-restricted-syntax').length;
};

describe('regra de cor hex', () => {
  it('barra hex em classe, estilo e template nas telas', async () => {
    expect(await lint(`export const A = () => <div className="bg-[#abcdef]" style={{ color: '#fff' }} />;\nexport const B = \`#123456\`;`)).toBe(3);
  }, 30_000);
  it('aceita token do tema e o arquivo central de cores', async () => {
    expect(await lint('export const A = () => <div className="bg-primary text-warning" />;')).toBe(0);
    expect(await lint("export const C = '#1a7a6d';", 'src/lib/brand/colors.ts')).toBe(0);
  }, 30_000);
});
