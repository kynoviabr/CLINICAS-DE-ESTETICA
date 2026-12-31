import { useCallback, useState } from 'react';
import { useSidebarCollapsed, useSidebarHotkey } from '@/hooks/useSidebarCollapsed';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { groupNav, isNavActive } from '@/lib/ux/navGroups';
import GlobalSearch from '@/components/GlobalSearch';
import { NavLink, useLocation } from 'react-router-dom';
import { useWhatsNew } from '@/hooks/useWhatsNew';
import { WHATS_NEW_ROUTES } from '@/lib/ux/whatsNew';
import {
  LayoutDashboard, Users, FileText, ClipboardList,
  CalendarDays, Activity, Camera, MessageSquare, Settings, LogOut,
  Menu, X, Stethoscope, FileSignature, BarChart3, TrendingUp, Star, KanbanSquare, Landmark, Goal, Package, MessageCircle, Bot, HeartHandshake, Sun, ChevronDown, Search, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useBranding } from '@/contexts/BrandingContext';
import { useUserRole, type AppRole } from '@/hooks/useUserRole';
import { useAccessControl } from '@/hooks/useAccessControl';
import { useClinicPlan } from '@/hooks/useClinicPlan';
import { isLeanPlan } from '@/lib/plans';
import { useClinicFeatures } from '@/hooks/useClinicFeatures';
import type { MenuPermissionKey } from '@/lib/accessPermissions';
import { BiometricToggle } from '@/components/BiometricLock';
import { clinicMonogram } from '@/lib/ux/monogram';
import { cn } from '@/lib/utils';
import NotificationBell from '@/components/NotificationBell';
import { roleLabelMap } from '@/hooks/useStaffDirectory';

interface NavItem {
  to: string;
  icon: LucideIcon;
  label: string;
  roles: AppRole[];
  permissionKey: MenuPermissionKey;
}

const navItems: NavItem[] = [
  { to: '/clinic/meu-dia', icon: Sun, label: 'Meu dia', roles: ['admin', 'receptionist', 'professional', 'sales'], permissionKey: 'dashboard.view' },
  { to: '/clinic', icon: LayoutDashboard, label: 'Dashboard', roles: ['admin', 'receptionist', 'professional', 'sales'], permissionKey: 'dashboard.view' },
  { to: '/clinic/appointments', icon: CalendarDays, label: 'Agenda', roles: ['admin', 'receptionist', 'professional'], permissionKey: 'appointments.view' },
  { to: '/clinic/crm', icon: KanbanSquare, label: 'CRM', roles: ['admin', 'receptionist', 'sales'], permissionKey: 'crm.view' },
  { to: '/clinic/retorno', icon: HeartHandshake, label: 'Retorno', roles: ['admin', 'receptionist', 'sales'], permissionKey: 'crm.view' },
  { to: '/clinic/conversas', icon: MessageCircle, label: 'Conversas', roles: ['admin', 'receptionist', 'sales'], permissionKey: 'crm.view' },
  { to: '/clinic/patients', icon: Users, label: 'Pacientes', roles: ['admin', 'receptionist', 'professional', 'sales'], permissionKey: 'patients.view' },
  { to: '/clinic/proposals', icon: FileText, label: 'Propostas', roles: ['admin', 'receptionist', 'sales'], permissionKey: 'proposals.view' },
  { to: '/clinic/contracts', icon: FileSignature, label: 'Contratos', roles: ['admin', 'receptionist', 'sales'], permissionKey: 'contracts.view' },
  { to: '/clinic/financeiro', icon: Landmark, label: 'Financeiro', roles: ['admin', 'receptionist', 'sales'], permissionKey: 'finance_contracts.view' },
  { to: '/clinic/estoque', icon: Package, label: 'Estoque', roles: ['admin', 'receptionist', 'professional'], permissionKey: 'stock.view' },
  { to: '/clinic/metas/acompanhamento', icon: Goal, label: 'Metas', roles: ['admin', 'receptionist', 'sales', 'professional'], permissionKey: 'goals.view' },
  { to: '/clinic/treatments', icon: Stethoscope, label: 'Tratamentos', roles: ['admin', 'receptionist', 'professional', 'sales'], permissionKey: 'treatments.view' },
  { to: '/clinic/sessions', icon: ClipboardList, label: 'Sessões', roles: ['admin', 'professional'], permissionKey: 'sessions.view' },
  { to: '/clinic/evolution', icon: Activity, label: 'Evolução', roles: ['admin', 'professional'], permissionKey: 'evolution.view' },
  { to: '/clinic/photos', icon: Camera, label: 'Fotos', roles: ['admin', 'professional'], permissionKey: 'photos.view' },
  { to: '/clinic/feedback', icon: Star, label: 'Avaliações', roles: ['admin', 'receptionist', 'professional'], permissionKey: 'feedback.view' },
  { to: '/clinic/reports', icon: MessageSquare, label: 'Relatórios', roles: ['admin', 'sales'], permissionKey: 'reports.view' },
  { to: '/clinic/automacoes', icon: Bot, label: 'Automações', roles: ['admin'], permissionKey: 'settings.view' },
  { to: '/clinic/settings', icon: Settings, label: 'Configurações', roles: ['admin'], permissionKey: 'settings.view' },
];

/**
 * Stripe-style sidebar.
 * - 220px width, navy bg
 * - Active item: bg purple .22 + 2px purple border-right
 * - Mobile: slide-in drawer with navy overlay
 */
export default function ClinicSidebar() {
  const [open, setOpen] = useState(false);
  const { signOut, user } = useAuth();
  const [collapsed, setCollapsed] = useSidebarCollapsed();
  const isTablet = useMediaQuery('(min-width: 768px) and (max-width: 1023px)');
  // Estreito (só ícones): no computador, quando a pessoa recolhe. No tablet é o padrão; aberto, o menu
  // fica por cima da tela (não há largura para empurrar o conteúdo) e fecha ao escolher um item ou tocar fora.
  const narrow = isTablet ? !open : collapsed;
  const toggleMenu = useCallback(() => {
    if (isTablet) setOpen((v) => !v);
    else setCollapsed(!collapsed);
  }, [isTablet, collapsed, setCollapsed]);
  useSidebarHotkey(toggleMenu);
  const userName = (user?.user_metadata?.full_name as string | undefined) || user?.email || 'Minha conta';
  const initials = userName.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || '?';
  const { clinicName } = useBranding();
  const monogram = clinicMonogram(clinicName);
  const { role } = useUserRole();
  const { has, loading: accessLoading } = useAccessControl();
  const { planName, modules } = useClinicPlan();
  const lean = isLeanPlan(modules);
  const location = useLocation();

  const { isEnabled } = useClinicFeatures();
  const filteredNav = navItems.filter((item) => {
    if (!role || !item.roles.includes(role as AppRole)) return false;
    // No plano enxuto o início (/clinic) já é o Meu dia.
    if (item.to === '/clinic/meu-dia' && lean) return false;
    // Funcionalidades que a clínica pode desligar em Configurações.
    if (item.to === '/clinic/financeiro' && !isEnabled('finance')) return false;
    if (item.to === '/clinic/estoque' && !isEnabled('stock')) return false;
    if (item.to === '/clinic/automacoes' && !isEnabled('automations')) return false;
    if (accessLoading) return false;
    return has(item.permissionKey);
  });

  const { top, sections } = groupNav(filteredNav);
  // Título da tela atual na barra do topo (o item do menu mais específico que combina).
  const pageItem = [...filteredNav].sort((a, b) => b.to.length - a.to.length).find((i) => isNavActive(location.pathname, i.to));
  const pageTitle = pageItem ? (pageItem.to === '/clinic' && lean ? 'Meu dia' : pageItem.label) : '';
  const [closed, setClosed] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('klinova.menu.fechadas') || '[]'); } catch { return []; }
  });
  const toggleSection = (id: string) => {
    const next = closed.includes(id) ? closed.filter((c) => c !== id) : [...closed, id];
    setClosed(next);
    try { localStorage.setItem('klinova.menu.fechadas', JSON.stringify(next)); } catch { /* sem armazenamento: só nesta tela */ }
  };
  const searchPages = filteredNav.map(({ to, icon, label }) => ({ to, icon, label: to === '/clinic' && lean ? 'Meu dia' : label }));
  const canCreate = {
    appointment: filteredNav.some((i) => i.to === '/clinic/appointments') && role !== 'professional',
    patient: filteredNav.some((i) => i.to === '/clinic/patients') && role !== 'professional',
    proposal: filteredNav.some((i) => i.to === '/clinic/proposals'),
    lead: filteredNav.some((i) => i.to === '/clinic/crm'),
  };

  const { data: news } = useWhatsNew();
  const hasNews = (to: string) => {
    const area = WHATS_NEW_ROUTES[to];
    return !!area && (news?.[area]?.total ?? 0) > 0 && !location.pathname.startsWith(to);
  };

  const renderLink = ({ to, icon: Icon, label: rawLabel }: NavItem) => {
    const label = to === '/clinic' && lean ? 'Meu dia' : rawLabel;
    const isActive = isNavActive(location.pathname, to);
    return (
      <NavLink
        key={to}
        to={to}
        onClick={() => setOpen(false)}
        title={narrow ? label : undefined}
        aria-label={narrow ? label : undefined}
        className={cn(
          'group relative flex items-center gap-3 px-3 py-2 mx-1 rounded-btn text-[13px] font-medium transition-all duration-150 ease-stripe',
          narrow && 'md:justify-center md:px-0',
          // Item ativo: pílula cheia na cor da marca da clínica.
          isActive
            ? 'rounded-full bg-primary text-primary-foreground shadow-md shadow-black/20'
            : 'text-white/70 hover:bg-white/5 hover:text-white'
        )}
      >
        <Icon className={cn('w-4 h-4 shrink-0', isActive && 'text-primary-foreground')} />
        <span className={cn('truncate', narrow && 'md:hidden')}>{label}</span>
        {hasNews(to) && <span className={cn('ml-auto h-2 w-2 shrink-0 rounded-full bg-primary', narrow && 'md:absolute md:right-2 md:top-1.5')} aria-label="Há novidades" />}
      </NavLink>
    );
  };

  // Abas do celular: as 4 telas mais usadas que a pessoa pode ver; o resto fica em "Mais".
  const TAB_ORDER = ['/clinic', '/clinic/appointments', '/clinic/patients', '/clinic/conversas', '/clinic/crm', '/clinic/proposals'];
  const tabItems = TAB_ORDER.map((to) => filteredNav.find((i) => i.to === to)).filter((i): i is NavItem => !!i).slice(0, 4);

  return (
    <>
      {/* Celular: topo com a clínica e o sino (respeita a barra de status) */}
      <div
        className="md:hidden fixed top-0 left-0 right-0 z-50 glass-navy border-b border-[hsl(var(--sidebar-border))]"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="flex h-14 items-center justify-between px-4">
          <div className="flex min-w-0 items-center gap-3">
            <div aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary font-heading text-[13px] font-semibold italic tracking-tight text-primary-foreground ring-2 ring-white/15 shadow-md shadow-black/20">{monogram}</div>
            <div className="min-w-0 leading-tight">
              <p className="truncate font-heading text-[15px] font-semibold text-white">{clinicName}</p>
              {planName && <p className="text-[10px] font-medium uppercase tracking-wider text-white/50">Plano {planName}</p>}
            </div>
          </div>
          <div className="flex items-center">
            <GlobalSearch
              pages={searchPages}
              canCreate={canCreate}
              trigger={(openSearch) => (
                <button type="button" onClick={openSearch} aria-label="Buscar" className="rounded-lg p-2 text-white/80 hover:bg-white/10">
                  <Search className="h-5 w-5" />
                </button>
              )}
            />
            <NotificationBell />
          </div>
        </div>
      </div>

      {/* Celular: barra de abas embaixo, ao alcance do polegar */}
      <nav
        aria-label="Navegação principal"
        className="md:hidden fixed bottom-0 left-0 right-0 z-50 border-t bg-background/95 backdrop-blur"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="grid h-16" style={{ gridTemplateColumns: `repeat(${tabItems.length + 1}, minmax(0, 1fr))` }}>
          {tabItems.map(({ to, icon: Icon, label: rawLabel }) => {
            const label = to === '/clinic' ? (lean ? 'Meu dia' : 'Início') : rawLabel;
            const active = !open && (location.pathname === to || (to !== '/clinic' && location.pathname.startsWith(to)));
            return (
              <NavLink key={to} to={to} onClick={() => setOpen(false)} className="flex flex-col items-center justify-center gap-1">
                <span className={cn('relative flex h-8 w-14 items-center justify-center rounded-full transition-colors', active ? 'bg-primary/12 text-primary' : 'text-muted-foreground')}>
                  <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.4 : 2} />
                  {hasNews(to) && <span className="absolute right-3 top-1 h-2 w-2 rounded-full bg-primary" aria-label="Há novidades" />}
                </span>
                <span className={cn('text-[11px] leading-none', active ? 'font-semibold text-primary' : 'text-muted-foreground')}>{label}</span>
              </NavLink>
            );
          })}
          <button type="button" onClick={() => setOpen(!open)} className="flex flex-col items-center justify-center gap-1" aria-expanded={open}>
            <span className={cn('flex h-8 w-14 items-center justify-center rounded-full transition-colors', open ? 'bg-primary/12 text-primary' : 'text-muted-foreground')}>
              {open ? <X className="h-[22px] w-[22px]" /> : <Menu className="h-[22px] w-[22px]" />}
            </span>
            <span className={cn('text-[11px] leading-none', open ? 'font-semibold text-primary' : 'text-muted-foreground')}>Mais</span>
          </button>
        </div>
      </nav>

      {/* Overlay */}
      {open && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-[hsl(var(--bg-navy)/0.52)] backdrop-blur-[2px] animate-in fade-in-0"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed top-0 left-0 z-40 h-full md:top-3 md:left-3 md:bottom-3 md:h-auto md:rounded-2xl md:shadow-xl md:shadow-black/15 md:overflow-hidden w-[260px] flex flex-col transition-[transform,width] duration-200 ease-stripe motion-reduce:transition-none',
          narrow ? 'md:w-16' : 'md:w-[220px]',
          'pt-[calc(56px+env(safe-area-inset-top))] pb-[calc(64px+env(safe-area-inset-bottom))] md:pt-0 md:pb-0',
          'bg-sidebar text-sidebar-foreground border-r border-[hsl(var(--sidebar-border))] md:border-0',
          'md:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Logo e o botão de recolher, no topo do menu */}
        <div className={cn('hidden md:flex shrink-0', narrow ? 'flex-col items-center gap-2 px-2 pb-1 pt-4' : 'h-16 items-center gap-2 pl-4 pr-2 pt-1')}>
          <div className={cn('flex min-w-0 items-center gap-2.5', !narrow && 'flex-1')}>
            <div aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary font-heading text-[13px] font-semibold italic tracking-tight text-primary-foreground ring-2 ring-white/15 shadow-md shadow-black/20">{monogram}</div>
            <div className={cn('min-w-0', narrow && 'md:hidden')}>
              <h1 className="font-heading font-semibold text-white text-[14px] leading-tight tracking-tight line-clamp-2" title={clinicName}>
                {clinicName}
              </h1>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleMenu}
            title={narrow ? 'Abrir menu (Ctrl+B)' : 'Recolher menu (Ctrl+B)'}
            aria-label={narrow ? 'Abrir menu' : 'Recolher menu'}
            aria-expanded={!narrow}
            className={cn('shrink-0 rounded-btn text-white/60 transition-colors hover:bg-white/10 hover:text-white', isTablet ? 'p-3' : 'p-2')}
          >
            {narrow ? <PanelLeftOpen className={isTablet ? 'h-5 w-5' : 'h-4 w-4'} /> : <PanelLeftClose className={isTablet ? 'h-5 w-5' : 'h-4 w-4'} />}
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5" aria-label="Menu">
          {top.map(renderLink)}
          {sections.map((sec) => {
            const hasActive = sec.items.some((i) => isNavActive(location.pathname, i.to));
            const isOpen = hasActive || !closed.includes(sec.id);
            return (
              <div key={sec.id} className="pt-2">
                {narrow && <div aria-hidden="true" className="mx-3 mb-1 hidden border-t border-white/10 md:block" />}
                <button
                  type="button"
                  onClick={() => toggleSection(sec.id)}
                  aria-expanded={isOpen}
                  className={cn('flex w-full items-center justify-between px-4 py-1 text-[11px] font-semibold uppercase tracking-wider text-white/45 hover:text-white/80', narrow && 'md:hidden')}
                >
                  {sec.label}
                  <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', !isOpen && '-rotate-90')} aria-hidden="true" />
                </button>
                {(isOpen || narrow) && <div className="space-y-0.5">{sec.items.map(renderLink)}</div>}
              </div>
            );
          })}
        </nav>

        {/* Footer */}
        <div className="p-2 border-t border-[hsl(var(--sidebar-border))] shrink-0 md:hidden">
          <div className="md:hidden">
            <BiometricToggle className="flex items-center gap-3 px-3 py-2 mx-1 rounded-btn text-[13px] font-medium text-white/70 hover:bg-white/10 hover:text-white transition-all w-[calc(100%-0.5rem)] ease-stripe" />
          </div>
          <button
            onClick={signOut}
            className="md:hidden flex items-center gap-3 px-3 py-2 mx-1 rounded-btn text-[13px] font-medium text-white/70 hover:bg-[hsl(var(--destructive)/0.18)] hover:text-white transition-all w-[calc(100%-0.5rem)] ease-stripe"
          >
            <LogOut className="w-4 h-4" />
            Sair
          </button>
        </div>
      </aside>

      {/* Computador e tablet: barra fina no topo com busca, avisos e a conta */}
      <header
        className={cn(
          'hidden md:flex fixed top-0 right-0 z-30 h-14 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur transition-[left] duration-200 ease-stripe motion-reduce:transition-none lg:px-8',
          isTablet || collapsed ? 'left-[76px]' : 'left-[232px]',
        )}
      >
        <h2 className="min-w-0 truncate text-sm font-semibold text-foreground">{pageTitle}</h2>
        <div className="ml-auto flex items-center gap-2">
        <GlobalSearch
          hotkey
          pages={searchPages}
          canCreate={canCreate}
          trigger={(openSearch) => (
            <button
              type="button"
              onClick={openSearch}
              className="flex h-9 w-44 items-center gap-2 rounded-full border bg-card px-3.5 text-sm lg:w-64 text-muted-foreground shadow-sm transition-colors hover:border-primary/40 hover:text-foreground"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span className="flex-1 truncate text-left">Buscar…</span>
              <kbd className="rounded border bg-muted px-1.5 text-[10px] font-medium">Ctrl K</kbd>
            </button>
          )}
        />
          <NotificationBell />
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger className="flex items-center gap-2 rounded-full py-1 pl-2 pr-1 text-sm hover:bg-secondary" aria-label="Minha conta">
              <span className="hidden min-w-0 text-right leading-tight lg:block">
                <span className="block max-w-[160px] truncate text-sm font-medium text-foreground">{userName}</span>
                {role && <span className="block text-[11px] text-muted-foreground">{roleLabelMap[role] ?? 'Equipe'}</span>}
              </span>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">{initials}</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="truncate font-normal text-muted-foreground">{user?.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {filteredNav.some((i) => i.to === '/clinic/settings') && (
                <DropdownMenuItem asChild><NavLink to="/clinic/settings"><Settings className="mr-2 h-4 w-4" /> Configurações</NavLink></DropdownMenuItem>
              )}
              <BiometricToggle className="relative flex w-full cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none hover:bg-accent" />
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={signOut} className="text-destructive focus:text-destructive"><LogOut className="mr-2 h-4 w-4" /> Sair</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
    </>
  );
}
