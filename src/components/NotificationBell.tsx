import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { alertText, alertsTotal, sortAlerts, type ClinicAlert } from '@/lib/ux/alerts';
import { Bell } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useUserRole } from '@/hooks/useUserRole';
import {
  Popover, PopoverContent, PopoverTrigger
} from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface Notification {
  id: string;
  title: string;
  message: string | null;
  read_at: string | null;
  created_at: string;
}

export default function NotificationBell() {
  const { user } = useAuth();
  const { clinicId, role } = useUserRole();
  const navigate = useNavigate();
  const isStaff = !!role && role !== 'patient';
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [open, setOpen] = useState(false);

  const unreadCount = notifications.filter(n => !n.read_at).length;

  // Avisos calculados na hora pelo banco (somem quando a pendência é resolvida).
  const { data: alerts = [] } = useQuery({
    queryKey: ['clinic-alerts', clinicId],
    enabled: !!user && !!clinicId && isStaff,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('clinic_alerts');
      if (error) throw error;
      return sortAlerts((data ?? []) as ClinicAlert[]);
    },
  });
  const badgeCount = alertsTotal(alerts) + unreadCount;

  useEffect(() => {
    if (!user || !clinicId) return;

    const fetchNotifications = async () => {
      const { data } = await supabase
        .from('notifications')
        .select('id, title, message, read_at, created_at')
        .eq('clinic_id', clinicId)
        .or(`user_id.eq.${user.id}`)
        .order('created_at', { ascending: false })
        .limit(20);

      if (data) setNotifications(data);
    };

    fetchNotifications();

    const channel = supabase
      .channel(`notifications-realtime-${clinicId}-${crypto.randomUUID()}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `clinic_id=eq.${clinicId}`,
        },
        (payload) => {
          const n = payload.new as Notification;
          setNotifications(prev => [n, ...prev].slice(0, 30));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, clinicId]);

  const markAsRead = async (id: string) => {
    await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString(), status: 'read' })
      .eq('id', id);

    setNotifications(prev =>
      prev.map(n => n.id === id ? { ...n, read_at: new Date().toISOString() } : n)
    );
  };

  const markAllAsRead = async () => {
    const unreadIds = notifications.filter(n => !n.read_at).map(n => n.id);
    if (!unreadIds.length) return;

    await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString(), status: 'read' })
      .in('id', unreadIds);

    setNotifications(prev =>
      prev.map(n => ({ ...n, read_at: n.read_at || new Date().toISOString() }))
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={badgeCount > 0 ? `Avisos: ${badgeCount} pendentes` : 'Avisos'}
          className="relative p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
        >
          <Bell className="w-5 h-5" />
          {badgeCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 w-4.5 h-4.5 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center">
              {badgeCount > 9 ? '9+' : badgeCount}
            </span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="end">
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <h3 className="font-semibold text-sm text-foreground">Avisos</h3>
          {unreadCount > 0 && (
            <button
              onClick={markAllAsRead}
              className="text-xs text-primary hover:underline"
            >
              Marcar todas como lidas
            </button>
          )}
        </div>
        <ScrollArea className="max-h-96">
          {isStaff && alerts.length > 0 && (
            <ul className="border-b">
              {alerts.map((a) => (
                <li key={a.code}>
                  <button
                    type="button"
                    onClick={() => { setOpen(false); navigate(a.url); }}
                    className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm text-foreground hover:bg-secondary/50"
                  >
                    <span className="h-2 w-2 shrink-0 rounded-full bg-destructive" aria-hidden="true" />
                    <span className="flex-1">{alertText(a)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {isStaff && notifications.length > 0 && (
            <p className="px-4 pt-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Mensagens</p>
          )}
          {notifications.length === 0 ? (
            alerts.length === 0 ? (
              <div className="p-6 text-center text-muted-foreground text-sm">
                Tudo em dia. Nenhum aviso agora.
              </div>
            ) : null
          ) : (
            notifications.map(n => (
              <button
                key={n.id}
                onClick={() => !n.read_at && markAsRead(n.id)}
                className={cn(
                  "w-full text-left px-4 py-3 border-b last:border-0 transition-colors hover:bg-secondary/50",
                  !n.read_at && "bg-primary/5"
                )}
              >
                <div className="flex items-start gap-2">
                  {!n.read_at && (
                    <span className="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0" />
                  )}
                  <div className={cn("flex-1 min-w-0", n.read_at && "pl-4")}>
                    <p className="text-sm font-medium text-foreground truncate">{n.title}</p>
                    {n.message && (
                      <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{n.message}</p>
                    )}
                    <p className="text-[10px] text-muted-foreground mt-1">
                      {formatDistanceToNow(new Date(n.created_at), { addSuffix: true, locale: ptBR })}
                    </p>
                  </div>
                </div>
              </button>
            ))
          )}
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
