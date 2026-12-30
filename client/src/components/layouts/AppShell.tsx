import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { BrandLogo } from '@/components/BrandLogo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';

export interface NavItemConfig {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  badgeCount?: number;
  badgeTone?: 'teal' | 'danger' | 'neutral';
  /** Optional custom active check (e.g., query-string links like ?status=RESOLVED) */
  matchActive?: (pathname: string, search: string) => boolean;
}

export interface NavGroupConfig {
  label: string;
  items: NavItemConfig[];
}

export interface AppShellProps {
  roleLabel: string;
  navGroups: NavGroupConfig[];
  searchPlaceholder: string;
  onSearchSubmit: (query: string) => void;
  primaryAction?: {
    label: string;
    to: string;
    icon: LucideIcon;
  };
  notificationsPath: string;
  storageKey?: string;
}

function getInitials(name: string | undefined): string {
  if (!name) return 'U';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AppShell({
  roleLabel,
  navGroups,
  searchPlaceholder,
  onSearchSubmit,
  primaryAction,
  notificationsPath,
  storageKey = 'civicfix_sidebar_collapsed',
}: AppShellProps) {
  const { user, logout } = useAuth();
  const { unreadCount, connected } = useSocket();
  const navigate = useNavigate();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(storageKey) === 'true';
    } catch {
      return false;
    }
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchValue, setSearchValue] = useState('');
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, String(collapsed));
    } catch {
      // ignore storage quota errors
    }
  }, [collapsed, storageKey]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
        setProfileOpen(false);
      }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
  }, []);

  const handleLogout = async () => {
    setProfileOpen(false);
    await logout();
    toast({ title: 'Signed out', description: 'You have been logged out safely.' });
    navigate('/login');
  };

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    onSearchSubmit(searchValue.trim());
  };

  const renderBadge = (count: number | undefined, tone: NavItemConfig['badgeTone'] = 'teal', compact = false) => {
    if (!count || count <= 0) return null;
    const toneClass =
      tone === 'danger'
        ? 'bg-red-600 text-white'
        : tone === 'neutral'
          ? 'bg-white/15 text-white'
          : 'bg-teal text-white';

    return (
      <span
        className={cn(
          'inline-flex items-center justify-center rounded-full font-semibold tabular-nums',
          compact
            ? 'absolute right-1.5 top-1 h-4 min-w-4 px-1 text-[10px]'
            : 'h-5 min-w-5 px-1.5 text-[11px]',
          toneClass
        )}
      >
        {count > 99 ? '99+' : count}
      </span>
    );
  };

  const renderSidebarBody = (isCollapsed: boolean, closeDrawer?: () => void) => (
    <>
      {/* Brand + Collapse Toggle */}
      <div
        className={cn(
          'flex h-16 shrink-0 items-center border-b border-white/10',
          isCollapsed ? 'justify-center px-2' : 'justify-between px-5'
        )}
      >
        {!isCollapsed && <BrandLogo inverted />}
        {isCollapsed && (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="flex h-9 w-9 items-center justify-center rounded-md bg-teal text-white transition-colors hover:bg-teal-hover"
          >
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        {!isCollapsed && !closeDrawer && (
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="hidden rounded-md p-1.5 text-white/70 transition-colors hover:bg-navy-muted hover:text-white lg:inline-flex"
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        {closeDrawer && (
          <button
            type="button"
            onClick={closeDrawer}
            aria-label="Close navigation menu"
            className="rounded-md p-1.5 text-white/80 hover:bg-navy-muted hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Grouped Navigation */}
      <nav
        aria-label={`${roleLabel} navigation`}
        className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
      >
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            {!isCollapsed ? (
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-white/45">
                {group.label}
              </p>
            ) : (
              <div className="mx-2 mb-2 border-t border-white/10 first:hidden" aria-hidden="true" />
            )}

            {group.items.map(({ to, label, icon: Icon, end, badgeCount, badgeTone, matchActive }) => (
              <NavLink
                key={`${group.label}-${to}-${label}`}
                to={to}
                end={end}
                title={isCollapsed ? label : undefined}
                onClick={closeDrawer}
                className={({ isActive }) => {
                  const active = matchActive
                    ? matchActive(location.pathname, location.search)
                    : isActive;
                  return cn(
                    'group relative flex items-center rounded-lg text-sm font-medium transition-colors',
                    isCollapsed ? 'h-10 w-10 justify-center mx-auto' : 'justify-between px-3 py-2.5',
                    active
                      ? 'bg-teal text-white shadow-sm'
                      : 'text-white/75 hover:bg-navy-muted hover:text-white'
                  );
                }}
              >
                {({ isActive }) => {
                  const active = matchActive
                    ? matchActive(location.pathname, location.search)
                    : isActive;
                  return (
                    <>
                      <span className={cn('flex items-center', !isCollapsed && 'gap-3 min-w-0')}>
                        <Icon
                          className={cn(
                            'h-[18px] w-[18px] shrink-0',
                            active ? 'text-white' : 'text-white/75 group-hover:text-white'
                          )}
                          aria-hidden="true"
                        />
                        {!isCollapsed && <span className="truncate">{label}</span>}
                      </span>
                      {isCollapsed
                        ? renderBadge(badgeCount, badgeTone, true)
                        : renderBadge(badgeCount, active ? 'neutral' : badgeTone, false)}
                    </>
                  );
                }}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      {/* Bottom User Card */}
      <div className="shrink-0 border-t border-white/10 p-3">
        <div
          className={cn(
            'flex items-center rounded-lg bg-white/5 p-2.5',
            isCollapsed ? 'justify-center' : 'justify-between gap-2.5'
          )}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal text-xs font-bold text-white">
              {getInitials(user?.name)}
              <span
                title={connected ? 'Live updates connected' : 'Reconnecting'}
                className={cn(
                  'absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-navy',
                  connected ? 'bg-emerald-400' : 'bg-amber-400'
                )}
              />
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold leading-tight text-white">
                  {user?.name}
                </p>
                <p className="truncate text-[11px] text-white/60">
                  {user?.department ?? roleLabel}
                </p>
              </div>
            )}
          </div>
          {!isCollapsed && (
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="shrink-0 rounded-md p-1.5 text-white/65 transition-colors hover:bg-white/10 hover:text-white"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </>
  );

  const PrimaryIcon = primaryAction?.icon;

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop collapsible navy sidebar */}
      <aside
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 flex-col bg-navy text-white transition-[width] duration-200 lg:flex',
          collapsed ? 'w-[72px]' : 'w-64'
        )}
      >
        {renderSidebarBody(collapsed)}
      </aside>

      {/* Mobile slide-over drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-navy-dark/60"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-72 max-w-[82vw] flex-col bg-navy text-white shadow-xl">
            {renderSidebarBody(false, () => setDrawerOpen(false))}
          </aside>
        </div>
      )}

      {/* Right Workspace Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar: Mobile Menu, Search, Main Action, Notifications, Profile Menu */}
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-card px-4 lg:px-7">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border text-foreground hover:bg-muted lg:hidden"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          {/* Search */}
          <form onSubmit={handleSearch} className="relative min-w-0 flex-1 max-w-md" role="search">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-9 bg-background pl-9 pr-3 text-sm"
            />
          </form>

          {/* Right Controls */}
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-2.5">
            {primaryAction && PrimaryIcon && (
              <Button asChild size="sm" className="h-9 gap-1.5 px-3">
                <Link to={primaryAction.to}>
                  <PrimaryIcon className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">{primaryAction.label}</span>
                </Link>
              </Button>
            )}

            <Link
              to={notificationsPath}
              aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-md border border-border bg-card text-foreground transition-colors hover:bg-muted"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-teal px-1 text-[10px] font-bold text-white tabular-nums">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>

            {/* Profile Dropdown */}
            <div className="relative" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((open) => !open)}
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-card pl-1.5 pr-2 text-sm text-foreground transition-colors hover:bg-muted"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-navy text-[10px] font-bold text-white">
                  {getInitials(user?.name)}
                </span>
                <span className="hidden max-w-[130px] truncate text-xs font-medium md:inline">
                  {user?.name}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
              </button>

              {profileOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 rounded-lg border border-border bg-card p-1.5 shadow-lg"
                >
                  <div className="border-b border-border px-2.5 py-2">
                    <p className="truncate text-sm font-semibold text-foreground">{user?.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
                    <p className="mt-1 text-[11px] font-medium text-teal">{roleLabel}</p>
                  </div>
                  <div className="pt-1">
                    <Link
                      to={notificationsPath}
                      role="menuitem"
                      onClick={() => setProfileOpen(false)}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm text-foreground hover:bg-muted"
                    >
                      <Bell className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                      Alerts &amp; Notifications
                      {unreadCount > 0 && (
                        <span className="ml-auto rounded-full bg-teal-light px-2 py-0.5 text-[11px] font-semibold text-teal-hover">
                          {unreadCount}
                        </span>
                      )}
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm text-red-700 hover:bg-red-50"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content Workspace */}
        <main className="flex-1 p-4 sm:p-5 lg:p-7">
          <div className="mx-auto w-full max-w-[1400px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
