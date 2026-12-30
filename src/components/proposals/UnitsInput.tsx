import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { maskQuantity, parseQuantity, quantityToText } from '@/lib/chart/chart';

type Props = { value: number; unit: string; label: string; onChange: (value: number) => void; className?: string };

/** Quantidade por sessão (ex.: 1,5 ml), com vírgula. Vazio ou zero volta ao último valor ao sair do campo. */
export function UnitsInput({ value, unit, label, onChange, className }: Props) {
  const [text, setText] = useState(quantityToText(value));
  useEffect(() => { setText((cur) => (parseQuantity(cur) === value ? cur : quantityToText(value))); }, [value]);
  return (
    <div className={`relative ${className ?? 'w-20'}`}>
      <Input inputMode="decimal" aria-label={label} className="pr-8" value={text}
        onChange={(e) => {
          const next = maskQuantity(e.target.value);
          setText(next);
          const n = parseQuantity(next);
          if (n && n > 0 && n <= 100) onChange(n);
        }}
        onBlur={() => setText(quantityToText(value))} />
      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{unit}</span>
    </div>
  );
}
