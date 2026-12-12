import { useClinicRealtime } from '@/hooks/useClinicRealtime';
import { cn } from '@/lib/utils';
import { useSidebarCollapsed } from '@/hooks/useSidebarCollapsed';
import { Suspense } from 'react';
import { PageLoader } from '@/components/PageLoader';
import { Outlet } from 'react-router-dom';
import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ClinicSidebar from './ClinicSidebar';
import QueryErrorNotice from '@/components/QueryErrorNotice';
import { PATH_PERMISSION_MAP } from '@/lib/accessPermissions';
import { useAccessControl } from '@/hooks/useAccessControl';

/**
 * Stripe-style clinic shell.
 * - Menu: 220px, ou 64px recolhido (computador); 64px no tablet. Barra do topo a partir do tablet.
 * - Mobile: 60px sticky top header
 * - Content area uses bg-page
 */
export default function ClinicLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { has, loading } = useAccessControl();
  const [collapsed] = useSidebarCollapsed();
  useClinicRealtime();

  useEffect(() => {
    if (loading) return;
    const matched = PATH_PERMISSION_MAP.find((item) => location.pathname.startsWith(item.prefix));
    if (!matched) return;
    if (!has(matched.key)) {
      navigate(location.pathname === '/clinic' ? '/login' : '/clinic', { replace: true });
    }
  }, [location.pathname, has, loading, navigate]);

  return (
    <div className="min-h-screen bg-bg-page">
      <ClinicSidebar />
      <main className={cn('min-h-screen pt-[calc(56px+env(safe-area-inset-top))] pb-[calc(64px+env(safe-area-inset-bottom))] md:pb-0 md:pt-14 md:ml-[76px] transition-[margin] duration-200 ease-stripe motion-reduce:transition-none', !collapsed && 'lg:ml-[232px]')}>
        <div className="mx-auto max-w-[1600px] px-4 py-4 sm:px-6 sm:py-8 lg:px-8 lg:py-8 2xl:px-10">
          <QueryErrorNotice />
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
