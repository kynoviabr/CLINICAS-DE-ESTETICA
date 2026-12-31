import { useEffect, useSyncExternalStore } from 'react';

// Menu lateral recolhido (só ícones). Preferência de tela, guardada no navegador; sem dado de paciente.
const KEY = 'klinova.menu.recolhido';
const listeners = new Set<() => void>();

function read(): boolean {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}
let collapsed = read();

export function setSidebarCollapsed(next: boolean) {
  collapsed = next;
  try { localStorage.setItem(KEY, next ? '1' : '0'); } catch { /* sem armazenamento: vale só nesta tela */ }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; }

export function useSidebarCollapsed(): [boolean, (v: boolean) => void] {
  const value = useSyncExternalStore(subscribe, () => collapsed, () => false);
  return [value, setSidebarCollapsed];
}

/** Ctrl+B ou ⌘B recolhe e abre o menu. */
export function useSidebarHotkey(onToggle: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        onToggle();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onToggle]);
}
