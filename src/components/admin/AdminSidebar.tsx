import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  LogOut,
  X,
} from 'lucide-react';
import { CAMPUS_LOGO_URL } from '../ui/BrandLogo.tsx';

export interface AdminNavItem {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export interface AdminNavGroup {
  title: string;
  items: AdminNavItem[];
}

interface AdminSidebarProps {
  groups: AdminNavGroup[];
  activeKey: string;
  onSelect: (key: string) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  userName?: string;
  userEmail?: string;
  roleLabel: string;
  onLogout: () => void;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  groups,
  activeKey,
  onSelect,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  userName,
  userEmail,
  roleLabel,
  onLogout,
}) => {
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const renderNavGroups = (isCollapsed: boolean, isMobile = false) => (
    <nav
      className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5"
      aria-label="Admin navigation"
    >
      {groups.map((group) => (
        <div key={group.title} className="space-y-1">
          {!isCollapsed && (
            <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-[0.09em] text-white/45">
              {group.title}
            </div>
          )}
          {group.items.map(({ key, label, icon: Icon, badge }) => {
            const active = activeKey === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelect(key)}
                title={isCollapsed ? label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`group flex w-full items-center rounded-xl text-left font-medium transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
                  isCollapsed
                    ? 'justify-center px-2 py-2.5'
                    : isMobile
                      ? 'justify-between gap-3 px-3 py-2.5 text-sm min-h-[44px]'
                      : 'justify-between gap-2.5 px-3 py-2 text-[13px] min-h-[38px]'
                } ${
                  active
                    ? 'bg-[#1955DC] text-white shadow-[0_6px_16px_-6px_rgba(25,85,220,0.65)]'
                    : 'text-white/75 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className={`flex min-w-0 items-center ${isCollapsed ? '' : 'gap-2.5'}`}>
                  <Icon className="h-4 w-4 shrink-0" />
                  {!isCollapsed && <span className="truncate">{label}</span>}
                </span>
                {!isCollapsed && typeof badge === 'number' && badge > 0 && (
                  <span
                    className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ${
                      active ? 'bg-white/25 text-white' : 'bg-amber-400/20 text-amber-300'
                    }`}
                  >
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <>
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex lg:shrink-0 lg:flex-col lg:bg-[#10234B] lg:text-white lg:sticky lg:top-0 lg:h-dvh lg:border-r lg:border-white/5 transition-[width] duration-200 ease-out ${
          collapsed ? 'lg:w-[74px]' : 'lg:w-[260px]'
        }`}
      >
        <div
          className={`flex h-16 shrink-0 items-center border-b border-white/10 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <img
              src={CAMPUS_LOGO_URL}
              alt="Campus Life logo"
              className="h-8 w-8 shrink-0 rounded-lg bg-white/10 object-contain p-0.5"
            />
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate font-heading text-sm font-bold leading-tight text-white">
                  Campus Life
                </div>
                <div className="truncate text-[11px] font-medium text-white/60">
                  Admin Console
                </div>
              </div>
            )}
          </div>
          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/60 transition hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {collapsed && (
          <div className="flex justify-center pt-3">
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 text-white/70 transition hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        {renderNavGroups(collapsed, false)}

        {/* Admin Identity Footer */}
        <div className={`border-t border-white/10 ${collapsed ? 'p-2.5' : 'p-3.5'} space-y-2`}>
          {!collapsed && (
            <div className="rounded-xl bg-white/[0.06] px-3 py-2.5 min-w-0">
              <div className="truncate text-xs font-semibold text-white">
                {userName || 'Administrator'}
              </div>
              <div className="truncate text-[11px] text-white/55">{userEmail}</div>
              <div className="mt-1 text-[10px] font-bold uppercase tracking-wide text-[#FFC83D]">
                {roleLabel}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Link
              to="/dashboard"
              title={collapsed ? 'Student View' : undefined}
              className={`flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-white/10 text-xs font-semibold text-white transition hover:bg-white/18 whitespace-nowrap ${
                collapsed ? 'px-0' : 'px-3'
              }`}
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              {!collapsed && <span>Student View</span>}
            </Link>
            <button
              type="button"
              onClick={onLogout}
              title={collapsed ? 'Log Out' : undefined}
              className={`flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 text-xs font-semibold text-white/85 transition hover:border-rose-500 hover:bg-rose-600/80 hover:text-white cursor-pointer whitespace-nowrap ${
                collapsed ? 'px-0' : 'px-3'
              }`}
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              {!collapsed && <span>Log Out</span>}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Admin navigation menu">
          <button
            type="button"
            aria-label="Close navigation backdrop"
            className="fixed inset-0 bg-[#10234B]/55 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <aside className="safe-pt safe-pb relative z-10 flex h-dvh w-[290px] max-w-[85vw] flex-col bg-[#10234B] text-white shadow-2xl">
            <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={CAMPUS_LOGO_URL}
                  alt="Campus Life logo"
                  className="h-8 w-8 shrink-0 rounded-lg bg-white/10 object-contain p-0.5"
                />
                <div className="min-w-0">
                  <div className="truncate font-heading text-sm font-bold leading-tight text-white">
                    Campus Life
                  </div>
                  <div className="truncate text-[11px] text-white/60">Admin Console</div>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white/75 transition hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {renderNavGroups(false, true)}

            <div className="border-t border-white/10 p-4 space-y-2.5">
              <div className="rounded-xl bg-white/[0.06] px-3 py-2.5 min-w-0">
                <div className="truncate text-xs font-semibold text-white">
                  {userName || 'Administrator'}
                </div>
                <div className="truncate text-[11px] text-white/55">{userEmail}</div>
                <div className="mt-1 text-[10px] font-bold uppercase tracking-wide text-[#FFC83D]">
                  {roleLabel}
                </div>
              </div>
              <Link
                to="/dashboard"
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-white/10 text-xs font-semibold text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Return to Student View
              </Link>
              <button
                type="button"
                onClick={onLogout}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/15 text-xs font-semibold text-white cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" /> Log Out
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
