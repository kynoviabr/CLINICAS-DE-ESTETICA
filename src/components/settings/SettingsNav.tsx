import { useState } from 'react';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SETTINGS_TAB_LABELS, visibleSettingsGroups } from '@/lib/ux/settingsGroups';
import { cn } from '@/lib/utils';

interface Props {
  value: string;
  onChange: (tab: string) => void;
  isVisible: (tab: string) => boolean;
}

/** Navegação das Configurações: lista lateral no computador, seletor no celular. */
export default function SettingsNav({ value, onChange, isVisible }: Props) {
  const [filter, setFilter] = useState('');
  const groups = visibleSettingsGroups(isVisible, filter);
  const allGroups = visibleSettingsGroups(isVisible);

  return (
    <>
      <div className="lg:hidden">
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger aria-label="Seção das configurações"><SelectValue /></SelectTrigger>
          <SelectContent>
            {allGroups.map((g) => (
              <SelectGroup key={g.label}>
                <SelectLabel>{g.label}</SelectLabel>
                {g.tabs.map((t) => <SelectItem key={t} value={t}>{SETTINGS_TAB_LABELS[t]}</SelectItem>)}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      </div>
      <nav aria-label="Seções das configurações" className="hidden lg:block lg:sticky lg:top-20 lg:self-start space-y-4">
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
          <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Procurar ajuste" className="pl-8" aria-label="Procurar ajuste" />
        </div>
        {groups.length === 0 && <p className="px-2 text-sm text-muted-foreground">Nenhuma seção com esse nome.</p>}
        {groups.map((g) => (
          <div key={g.label}>
            <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{g.label}</p>
            <ul className="space-y-0.5">
              {g.tabs.map((t) => (
                <li key={t}>
                  <button
                    type="button"
                    onClick={() => onChange(t)}
                    aria-current={value === t ? 'page' : undefined}
                    className={cn('w-full rounded-btn px-2 py-1.5 text-left text-sm transition-colors',
                      value === t ? 'bg-primary/10 font-semibold text-primary' : 'text-foreground hover:bg-secondary')}
                  >
                    {SETTINGS_TAB_LABELS[t]}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </>
  );
}
