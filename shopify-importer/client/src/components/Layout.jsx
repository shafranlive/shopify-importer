import { useState, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Home, Download, History, BarChart3,
  Sun, Moon, ScrollText, MonitorSmartphone, Menu, X, Settings2,
  ScanSearch, Globe,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { useTheme } from '../lib/theme';

const navItems = [
  { to: '/',         icon: LayoutDashboard,   label: 'Dashboard'       },
  { to: '/stores',   icon: Home,              label: 'Stores'          },
  { to: '/import',   icon: Download,          label: 'Import'          },
  { to: '/scan',     icon: ScanSearch,        label: 'Bulk Scan'       },
  { to: '/publish',  icon: Globe,             label: 'Publish'         },
  { to: '/history',  icon: History,           label: 'History'         },
  { to: '/reports',  icon: BarChart3,         label: 'Reports'         },
  { to: '/devices',  icon: MonitorSmartphone, label: 'Devices'         },
  { to: '/logs',     icon: ScrollText,        label: 'Logs'            },
  { to: '/settings', icon: Settings2,         label: 'Settings'        },
];

// Items shown in the mobile bottom bar (most used 5)
const bottomNavItems = navItems.slice(0, 5);

function NavItem({ to, icon: Icon, label, onClick }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      onClick={onClick}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all duration-150 group',
          isActive
            ? 'bg-accent text-accent-fg font-medium'
            : 'text-foreground-3 hover:text-foreground hover:bg-surface-2'
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon className={cn(
            'w-4 h-4 shrink-0 transition-colors',
            isActive ? 'text-accent-fg' : 'text-foreground-3 group-hover:text-foreground'
          )} />
          <span>{label}</span>
        </>
      )}
    </NavLink>
  );
}

function ThemeToggle() {
  const { theme, toggle } = useTheme();
  return (
    <button
      onClick={toggle}
      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg bg-surface-2 border border-border hover:border-border-light text-foreground-2 hover:text-foreground transition-all text-sm"
      title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
    >
      {theme === 'dark'
        ? <Sun className="w-4 h-4 shrink-0" />
        : <Moon className="w-4 h-4 shrink-0" />
      }
      <span className="text-xs font-medium">
        {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
      </span>
      <span className="ml-auto">
        <span className={cn(
          'inline-block w-8 h-4 rounded-full transition-colors relative border',
          theme === 'dark' ? 'bg-surface-3 border-border-light' : 'bg-accent/20 border-border'
        )}>
          <span className={cn(
            'absolute top-0.5 w-3 h-3 rounded-full transition-all',
            theme === 'dark' ? 'left-0.5 bg-foreground-2' : 'left-4 bg-accent'
          )} />
        </span>
      </span>
    </button>
  );
}

export function Layout({ children }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();

  // Close drawer on route change
  useEffect(() => { setDrawerOpen(false); }, [location.pathname]);

  // Prevent body scroll when drawer open
  useEffect(() => {
    document.body.style.overflow = drawerOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [drawerOpen]);

  const sidebarContent = (
    <>
      {/* Logo */}
      <div className="px-4 py-4 border-b border-border flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <img src="/systo-logo.png" alt="SYSTO" className="w-8 h-8 rounded-lg object-contain shrink-0" />
          <div>
            <p className="text-sm font-bold text-foreground leading-none tracking-wide">Shopify</p>
            <p className="text-xs text-foreground-3 leading-none mt-0.5">Importer</p>
          </div>
        </div>
        {/* Close btn — mobile only */}
        <button
          className="md:hidden p-1.5 rounded-lg hover:bg-surface-2 text-foreground-3"
          onClick={() => setDrawerOpen(false)}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Nav */}
      <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
        {navItems.map((item) => (
          <NavItem key={item.to} {...item} onClick={() => setDrawerOpen(false)} />
        ))}
      </nav>

      {/* Footer */}
      <div className="p-4 border-t border-border space-y-3">
        <ThemeToggle />
        <div>
          <p className="text-xs text-foreground-3">v1.0.0 · Local · SQLite</p>
          <p className="text-xs text-foreground-3 mt-1">
            Developed by{' '}
            <span className="font-semibold text-foreground-2 tracking-wide">SYSTO</span>
          </p>
        </div>
      </div>
    </>
  );

  return (
    <div className="flex h-screen bg-background overflow-hidden">

      {/* ── Desktop sidebar (hidden on mobile) ── */}
      <aside className="hidden md:flex w-56 shrink-0 flex-col bg-surface border-r border-border">
        {sidebarContent}
      </aside>

      {/* ── Mobile drawer backdrop ── */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      {/* ── Mobile drawer panel ── */}
      <aside className={cn(
        'fixed inset-y-0 left-0 z-50 w-64 flex flex-col bg-surface border-r border-border',
        'transform transition-transform duration-250 ease-out md:hidden',
        drawerOpen ? 'translate-x-0' : '-translate-x-full'
      )}>
        {sidebarContent}
      </aside>

      {/* ── Main content area ── */}
      <div className="flex-1 flex flex-col overflow-hidden">

        {/* Mobile topbar */}
        <header className="md:hidden flex items-center justify-between px-4 py-3 bg-surface border-b border-border shrink-0">
          <button
            onClick={() => setDrawerOpen(true)}
            className="p-2 rounded-lg hover:bg-surface-2 text-foreground-2 -ml-1"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <img src="/systo-logo.png" alt="SYSTO" className="w-6 h-6 rounded-md object-contain" />
            <span className="text-sm font-bold text-foreground">Shopify Importer</span>
          </div>
          {/* Right side theme toggle icon */}
          <ThemeToggleIcon />
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto bg-background pb-16 md:pb-0">
          {children}
        </main>

        {/* ── Mobile bottom nav bar ── */}
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-border flex items-center">
          {bottomNavItems.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex-1 flex flex-col items-center gap-1 py-2.5 text-xs transition-colors',
                  isActive ? 'text-foreground font-medium' : 'text-foreground-3'
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className={cn('w-5 h-5', isActive ? 'text-foreground' : 'text-foreground-3')} />
                  <span className="text-[10px] leading-none">{label}</span>
                </>
              )}
            </NavLink>
          ))}
          {/* "More" button — opens drawer for Devices + Logs */}
          <button
            className="flex-1 flex flex-col items-center gap-1 py-2.5 text-xs text-foreground-3"
            onClick={() => setDrawerOpen(true)}
          >
            <Menu className="w-5 h-5" />
            <span className="text-[10px] leading-none">More</span>
          </button>
        </nav>

      </div>
    </div>
  );
}

// Tiny icon-only theme toggle for the mobile topbar
function ThemeToggleIcon() {
  const { theme, toggle } = useTheme();
  return (
    <button
      onClick={toggle}
      className="p-2 rounded-lg hover:bg-surface-2 text-foreground-2 -mr-1"
      aria-label="Toggle theme"
    >
      {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
    </button>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="flex flex-col gap-3 mb-6 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="text-lg font-bold text-foreground">{title}</h1>
        {subtitle && <p className="text-sm text-foreground-3 mt-0.5">{subtitle}</p>}
      </div>
      {actions && (
        <div className="flex items-center gap-2 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}

export function Page({ children, className }) {
  return (
    <div className={cn('p-4 sm:p-6 animate-fade-in', className)}>
      {children}
    </div>
  );
}
