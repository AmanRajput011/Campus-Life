import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Bookmark,
  BookOpen,
  CalendarCheck,
  GraduationCap,
  Home,
  LayoutDashboard,
  Library,
  LogOut,
  Search,
  Settings,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { BrandLogo, CAMPUS_LOGO_URL } from '../ui/BrandLogo.tsx';
import { MascotImage } from '../ui/MascotImage.tsx';
import { useAuth } from '../../contexts/AuthContext.tsx';
import { CAMPUS_ASSETS } from '../../lib/assets.ts';
import { apiRequest } from '../../lib/api.ts';
import { useNoIndexMeta } from '../../lib/seo.ts';
import { getProfileScopeKey } from '../../lib/types.ts';

interface SearchResults {
  subjects: { id: number; name: string; code: string }[];
  materials: { id: number; title: string; materialType: string; subjectName: string | null }[];
  questions: { id: number; questionText: string; marks: number; subjectName: string | null }[];
  pyqs: { id: number; title: string; examYear: number; subjectName: string | null }[];
}

const SIDEBAR_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/syllabus', label: 'Syllabus', icon: GraduationCap },
  { to: '/materials', label: 'Unit-wise Notes', icon: BookOpen },
  { to: '/subjects', label: 'Subjects', icon: Library },
  { to: '/saved', label: 'Saved Materials', icon: Bookmark },
  { to: '/exams', label: 'Examinations', icon: CalendarCheck },
  { to: '/notifications', label: 'Alerts', icon: Bell },
  { to: '/profile', label: 'Profile', icon: User },
];

const MOBILE_TABS = [
  { to: '/dashboard', label: 'Home', icon: Home },
  { to: '/materials', label: 'Study', icon: BookOpen },
  { to: '/exams', label: 'Exams', icon: CalendarCheck },
  { to: '/notifications', label: 'Alerts', icon: Bell },
  { to: '/profile', label: 'Profile', icon: User },
];

function getActiveMobileTab(pathname: string): string {
  if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) {
    return '/dashboard';
  }
  if (
    pathname.startsWith('/materials') ||
    pathname.startsWith('/syllabus') ||
    pathname.startsWith('/subjects') ||
    pathname.startsWith('/saved')
  ) {
    return '/materials';
  }
  if (
    pathname.startsWith('/exams') ||
    pathname.startsWith('/questions') ||
    pathname.startsWith('/pyqs')
  ) {
    return '/exams';
  }
  if (pathname.startsWith('/notifications') || pathname.startsWith('/announcements')) {
    return '/notifications';
  }
  if (pathname.startsWith('/profile')) {
    return '/profile';
  }
  return '';
}

export const CampusShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useNoIndexMeta();
  const { profile, isAdmin, unreadCount, logout, verificationTokenHint } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const badgeText = unreadCount > 99 ? '99+' : String(unreadCount);

  const profileScopeKey = getProfileScopeKey(profile);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const settingsRef = useRef<HTMLDivElement>(null);

  const collegeSubtitle =
    profile?.collegeName || profile?.universityName || '';

  useEffect(() => {
    setQuery('');
    setResults(null);
    setSearchOpen(false);
    setSettingsOpen(false);
    setMobileSearchOpen(false);
  }, [profileScopeKey]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (settingsRef.current && !settingsRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await apiRequest<SearchResults>(
          `/api/search?q=${encodeURIComponent(trimmed)}`,
        );
        setResults(res);
        setSearchOpen(true);
      } catch {
        setResults(null);
      } finally {
        setSearching(false);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [query, profileScopeKey]);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const hasResults =
    results &&
    (results.subjects.length > 0 ||
      results.materials.length > 0 ||
      results.questions.length > 0 ||
      results.pyqs.length > 0);

  const activeMobileTab = getActiveMobileTab(location.pathname);

  return (
    <div className="flex min-h-dvh w-full overflow-x-clip bg-[#F8FAFF] text-[#102A66]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[252px] xl:w-[264px] lg:shrink-0 lg:flex-col lg:border-r lg:border-[#102A66]/8 lg:bg-white lg:sticky lg:top-0 lg:h-dvh">
        <div className="flex h-16 items-center px-5 border-b border-[#102A66]/6">
          <Link to="/dashboard" className="focus-visible:outline-none">
            <BrandLogo size="sm" />
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {SIDEBAR_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => {
                const active =
                  isActive ||
                  (to === '/notifications' && location.pathname.startsWith('/announcements'));
                return `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#EAF2FF] text-[#1454E8]'
                    : 'text-[#4A608A] hover:bg-[#F3F7FF] hover:text-[#102A66]'
                }`;
              }}
            >
              <Icon className="h-4.5 w-4.5 shrink-0" />
              <span className="flex-1 truncate">{label}</span>
              {to === '/notifications' && unreadCount > 0 && (
                <span
                  aria-label={`${unreadCount} unread notifications`}
                  className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DC2626] px-1.5 text-[10px] font-bold text-white tabular-nums"
                >
                  {badgeText}
                </span>
              )}
            </NavLink>
          ))}

          {isAdmin && (
            <div className="pt-3 mt-3 border-t border-[#102A66]/8">
              <NavLink
                to="/admin"
                className="flex items-center gap-2.5 rounded-xl bg-[#1454E8] px-3.5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0E3EB5] whitespace-nowrap"
              >
                <ShieldCheck className="h-4.5 w-4.5 shrink-0 text-white" />
                <span>Open Admin Panel</span>
              </NavLink>
            </div>
          )}
        </nav>

        <div className="border-t border-[#102A66]/8 p-3">
          <div className="flex items-center gap-3 rounded-2xl bg-[#F8FAFF] p-2.5">
            <MascotImage
              src={profile?.avatarUrl || CAMPUS_ASSETS.studentAvatar}
              alt={profile?.fullName || 'Student'}
              className="h-10 w-10 rounded-xl object-cover shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-bold text-[#102A66]">
                {profile?.fullName || 'Student'}
              </div>
              <div className="truncate text-xs text-[#4A608A]">
                {profile?.courseShortName || 'Course'}
                {profile?.semesterLabel ? ` · ${profile.semesterLabel}` : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Log out"
              aria-label="Log out"
              className="rounded-lg p-1.5 text-[#4A608A] hover:bg-white hover:text-[#C93B2B] cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-[#1454E8] focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-white focus:shadow-lg"
        >
          Skip to main content
        </a>
        {/* Clean Single Top Bar (compact single row on mobile; expands search cleanly when tapped) */}
        <header className="safe-pt sticky top-0 z-30 border-b border-[#102A66]/8 bg-white/95 backdrop-blur-md">
          <div className="flex h-14 items-center justify-between gap-2 px-3 sm:h-16 sm:gap-4 sm:px-6">
            {/* Left: Brand Logo + App Name + College Name (mobile & tablet) */}
            <Link
              to="/dashboard"
              className="flex min-w-0 items-center gap-2 lg:hidden focus-visible:outline-none"
            >
              <img
                src={CAMPUS_LOGO_URL}
                alt="Campus Life logo"
                className="h-9 w-9 shrink-0 rounded-xl object-contain shadow-xs"
              />
              <div className="min-w-0 leading-tight">
                <div className="truncate font-display text-[16.5px] font-bold tracking-tight text-[#1454E8]">
                  Campus Life
                </div>
                {collegeSubtitle && (
                  <div className="truncate text-[11px] font-medium text-[#5A6E94]">
                    {collegeSubtitle}
                  </div>
                )}
              </div>
            </Link>

            {/* Desktop subtle college context */}
            {collegeSubtitle && (
              <div className="hidden min-w-0 max-w-[240px] lg:block">
                <div className="truncate text-xs font-semibold text-[#102A66]">
                  {collegeSubtitle}
                </div>
              </div>
            )}

            {/* Desktop inline search */}
            <div ref={searchRef} className="relative hidden sm:block sm:flex-1 sm:max-w-lg">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#5A6E94]" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onFocus={() => results && setSearchOpen(true)}
                  placeholder="Search notes, PYQs, subjects..."
                  aria-label="Global academic search"
                  className="h-10 w-full rounded-full border border-[#DCE5F5] bg-[#F8FAFF] pl-10 pr-9 text-sm text-[#102A66] placeholder-[#5A6E94] focus:border-[#1454E8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1454E8]/15"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setResults(null);
                      setSearchOpen(false);
                    }}
                    aria-label="Clear search"
                    className="absolute right-3 text-[#5A6E94] hover:text-[#102A66] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {searchOpen && query.trim().length >= 2 && (
                <div className="absolute left-0 right-0 top-12 z-40 max-h-96 overflow-y-auto rounded-2xl border border-[#DCE5F5] bg-white p-3 shadow-xl">
                  {searching && (
                    <p className="px-2 py-3 text-xs text-[#4A608A]">Searching academic library...</p>
                  )}
                  {!searching && !hasResults && (
                    <p className="px-2 py-4 text-center text-xs text-[#4A608A]">
                      No verified results found for &ldquo;{query}&rdquo;.
                    </p>
                  )}
                  {!searching && results && hasResults && (
                    <div className="space-y-3">
                      {results.subjects.length > 0 && (
                        <div>
                          <div className="px-2 pb-1 text-xs font-semibold text-[#4A608A]">Subjects</div>
                          {results.subjects.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                navigate(`/subjects?selected=${s.id}`);
                              }}
                              className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-sm hover:bg-[#EAF2FF] cursor-pointer"
                            >
                              <span className="font-semibold text-[#102A66]">{s.name}</span>
                              <span className="font-mono text-xs text-[#4A608A]">{s.code}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {results.materials.length > 0 && (
                        <div>
                          <div className="px-2 pb-1 text-xs font-semibold text-[#4A608A]">Unit-wise Notes</div>
                          {results.materials.map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                navigate(`/materials?q=${encodeURIComponent(m.title)}`);
                              }}
                              className="block w-full rounded-xl px-2.5 py-2 text-left text-sm hover:bg-[#EAF2FF] cursor-pointer"
                            >
                              <div className="font-semibold text-[#102A66]">{m.title}</div>
                              <div className="text-xs text-[#4A608A]">{m.subjectName || 'Study Material'}</div>
                            </button>
                          ))}
                        </div>
                      )}
                      {results.pyqs.length > 0 && (
                        <div>
                          <div className="px-2 pb-1 text-xs font-semibold text-[#4A608A]">Previous-Year Papers</div>
                          {results.pyqs.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                navigate(`/exams?tab=pyqs&q=${encodeURIComponent(p.title)}`);
                              }}
                              className="block w-full rounded-xl px-2.5 py-2 text-left text-sm hover:bg-[#EAF2FF] cursor-pointer"
                            >
                              <div className="font-semibold text-[#102A66]">{p.title}</div>
                              <div className="text-xs text-[#4A608A] tabular-nums">
                                {p.subjectName} · {p.examYear}
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                      {results.questions.length > 0 && (
                        <div>
                          <div className="px-2 pb-1 text-xs font-semibold text-[#4A608A]">Important Questions</div>
                          {results.questions.map((q) => (
                            <button
                              key={q.id}
                              type="button"
                              onClick={() => {
                                setSearchOpen(false);
                                navigate(`/exams?tab=questions&q=${encodeURIComponent(q.questionText.slice(0, 30))}`);
                              }}
                              className="block w-full rounded-xl px-2.5 py-2 text-left text-sm hover:bg-[#EAF2FF] cursor-pointer"
                            >
                              <div className="line-clamp-1 font-medium text-[#102A66]">{q.questionText}</div>
                              <div className="text-xs text-[#4A608A] tabular-nums">
                                {q.subjectName} · {q.marks} Marks
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right Quick Actions */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setMobileSearchOpen((prev) => !prev)}
                aria-label={mobileSearchOpen ? 'Close search' : 'Open search'}
                aria-expanded={mobileSearchOpen}
                className={`flex h-9.5 w-9.5 items-center justify-center rounded-full border transition sm:hidden cursor-pointer ${
                  mobileSearchOpen
                    ? 'border-[#1454E8] bg-[#EAF2FF] text-[#1454E8]'
                    : 'border-[#DCE5F5] bg-white text-[#102A66] hover:bg-[#EAF2FF]'
                }`}
              >
                {mobileSearchOpen ? <X className="h-[18px] w-[18px]" /> : <Search className="h-[18px] w-[18px]" />}
              </button>

              {isAdmin && (
                <Link
                  to="/admin"
                  title="Open Admin Panel"
                  aria-label="Open Admin Panel"
                  className="flex h-9.5 w-9.5 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-[#1454E8]/25 bg-[#EAF2FF] text-[#1454E8] transition hover:bg-[#1454E8] hover:text-white"
                >
                  <ShieldCheck className="h-[18px] w-[18px]" />
                </Link>
              )}

              <Link
                to="/notifications"
                aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
                className="relative flex h-9.5 w-9.5 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-[#DCE5F5] bg-white text-[#102A66] transition hover:bg-[#EAF2FF] hover:text-[#1454E8]"
              >
                <Bell className="h-[18px] w-[18px]" />
                {unreadCount > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full border-2 border-white bg-[#DC2626] px-1 text-[9px] font-bold leading-none text-white tabular-nums">
                    {badgeText}
                  </span>
                )}
              </Link>

            {/* Settings Menu Dropdown */}
            <div ref={settingsRef} className="relative">
              <button
                type="button"
                onClick={() => setSettingsOpen((prev) => !prev)}
                aria-label="Settings menu"
                aria-expanded={settingsOpen}
                aria-haspopup="menu"
                title="Settings"
                className={`flex h-9.5 w-9.5 sm:h-10 sm:w-10 items-center justify-center rounded-full border transition cursor-pointer ${
                  settingsOpen
                    ? 'border-[#1454E8] bg-[#EAF2FF] text-[#1454E8]'
                    : 'border-[#DCE5F5] bg-white text-[#102A66] hover:bg-[#EAF2FF] hover:text-[#1454E8]'
                }`}
              >
                <Settings className="h-[18px] w-[18px]" />
              </button>

              {settingsOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-12 z-50 w-60 max-w-[calc(100vw-1.5rem)] rounded-2xl border border-[#DCE5F5] bg-white p-2 shadow-xl"
                >
                  <div className="border-b border-[#102A66]/8 px-3 py-2">
                    <div className="truncate text-xs font-bold text-[#102A66]">
                      {profile?.fullName || 'Account'}
                    </div>
                    <div className="truncate text-[11px] text-[#4A608A]">
                      {profile?.email}
                    </div>
                  </div>
                  <div className="py-1 space-y-0.5">
                    <Link
                      to="/profile"
                      role="menuitem"
                      onClick={() => setSettingsOpen(false)}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#102A66] hover:bg-[#EAF2FF] hover:text-[#1454E8]"
                    >
                      <User className="h-4 w-4 shrink-0" />
                      <span>Profile & Account Settings</span>
                    </Link>
                    <Link
                      to="/notifications?settings=1"
                      role="menuitem"
                      onClick={() => setSettingsOpen(false)}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#102A66] hover:bg-[#EAF2FF] hover:text-[#1454E8]"
                    >
                      <Bell className="h-4 w-4 shrink-0" />
                      <span>Notification Settings</span>
                    </Link>
                  </div>

                  {isAdmin && (
                    <div className="border-t border-[#102A66]/8 py-2 px-1">
                      <Link
                        to="/admin"
                        role="menuitem"
                        onClick={() => setSettingsOpen(false)}
                        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#1454E8] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#0E3EB5]"
                      >
                        <ShieldCheck className="h-4 w-4 shrink-0" />
                        <span>Open Admin Panel</span>
                      </Link>
                    </div>
                  )}

                  <div className="border-t border-[#102A66]/8 pt-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setSettingsOpen(false);
                        void handleLogout();
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#C93B2B] hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      <LogOut className="h-4 w-4 shrink-0" />
                      <span>Log Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <Link
              to="/profile"
              aria-label="Student Profile"
              className="hidden sm:flex h-10 w-10 overflow-hidden rounded-full border border-[#DCE5F5] bg-[#EAF2FF]"
            >
              <MascotImage
                src={profile?.avatarUrl || CAMPUS_ASSETS.studentAvatar}
                alt={profile?.fullName || 'Student'}
                className="h-full w-full object-cover"
              />
            </Link>
          </div>
          </div>

          {/* Expandable Mobile Search Bar (keeps mobile top header compact by default) */}
          {mobileSearchOpen && (
            <div className="border-t border-[#102A66]/6 px-3 py-2.5 sm:hidden">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#5A6E94]" />
                <input
                  type="search"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onFocus={() => results && setSearchOpen(true)}
                  placeholder="Search notes, PYQs, subjects..."
                  aria-label="Global academic search"
                  className="h-10 w-full rounded-full border border-[#DCE5F5] bg-[#F8FAFF] pl-10 pr-9 text-sm text-[#102A66] placeholder-[#5A6E94] focus:border-[#1454E8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1454E8]/15"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setResults(null);
                      setSearchOpen(false);
                    }}
                    aria-label="Clear search"
                    className="absolute right-3 text-[#5A6E94] hover:text-[#102A66]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              {searchOpen && query.trim().length >= 2 && (
                <div className="mt-2 max-h-[55dvh] overflow-y-auto rounded-2xl border border-[#DCE5F5] bg-white p-3 shadow-lg">
                  {searching && (
                    <p className="px-2 py-2 text-xs text-[#4A608A]">Searching academic library...</p>
                  )}
                  {!searching && !hasResults && (
                    <p className="px-2 py-3 text-center text-xs text-[#4A608A]">
                      No verified results found for &ldquo;{query}&rdquo;.
                    </p>
                  )}
                  {!searching && results && hasResults && (
                    <div className="space-y-2.5">
                      {results.subjects.map((s) => (
                        <button
                          key={`m-s-${s.id}`}
                          type="button"
                          onClick={() => {
                            setMobileSearchOpen(false);
                            setSearchOpen(false);
                            navigate(`/subjects?selected=${s.id}`);
                          }}
                          className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-sm hover:bg-[#EAF2FF]"
                        >
                          <span className="font-semibold text-[#102A66]">{s.name}</span>
                          <span className="font-mono text-xs text-[#4A608A]">{s.code}</span>
                        </button>
                      ))}
                      {results.materials.map((m) => (
                        <button
                          key={`m-m-${m.id}`}
                          type="button"
                          onClick={() => {
                            setMobileSearchOpen(false);
                            setSearchOpen(false);
                            navigate(`/materials?q=${encodeURIComponent(m.title)}`);
                          }}
                          className="block w-full rounded-xl px-2.5 py-2 text-left text-sm hover:bg-[#EAF2FF]"
                        >
                          <div className="font-semibold text-[#102A66]">{m.title}</div>
                          <div className="text-xs text-[#4A608A]">{m.subjectName || 'Study Material'}</div>
                        </button>
                      ))}
                      {results.pyqs.map((p) => (
                        <button
                          key={`m-p-${p.id}`}
                          type="button"
                          onClick={() => {
                            setMobileSearchOpen(false);
                            setSearchOpen(false);
                            navigate(`/pyqs?q=${encodeURIComponent(p.title)}`);
                          }}
                          className="block w-full rounded-xl px-2.5 py-2 text-left text-sm hover:bg-[#EAF2FF]"
                        >
                          <div className="font-semibold text-[#102A66]">{p.title}</div>
                          <div className="text-xs text-[#4A608A] tabular-nums">
                            {p.subjectName} · {p.examYear}
                          </div>
                        </button>
                      ))}
                      {results.questions.map((q) => (
                        <button
                          key={`m-q-${q.id}`}
                          type="button"
                          onClick={() => {
                            setMobileSearchOpen(false);
                            setSearchOpen(false);
                            navigate(`/questions?q=${encodeURIComponent(q.questionText.slice(0, 30))}`);
                          }}
                          className="block w-full rounded-xl px-2.5 py-2 text-left text-sm hover:bg-[#EAF2FF]"
                        >
                          <div className="line-clamp-1 font-medium text-[#102A66]">{q.questionText}</div>
                          <div className="text-xs text-[#4A608A] tabular-nums">
                            {q.subjectName} · {q.marks} Marks
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </header>

        {/* Optional Email Verification Notice */}
        {profile && !profile.emailVerified && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FFF8E1] px-4 py-2.5 text-xs font-medium text-[#7C4D00] border-b border-[#FFC83D]/35 sm:px-6">
            <span>
              Please verify your email address ({profile.email}) to keep your account secure.
            </span>
            <Link
              to={
                verificationTokenHint
                  ? `/verify-email?token=${encodeURIComponent(verificationTokenHint)}`
                  : '/verify-email'
              }
              className="font-bold text-[#1454E8] underline whitespace-nowrap"
            >
              Verify Email
            </Link>
          </div>
        )}

        {/* Main View */}
        <main id="main-content" tabIndex={-1} className="pb-mobile-nav mx-auto w-full max-w-[1440px] flex-1 px-3 pt-3.5 sm:px-6 sm:pt-5 xl:px-8 focus:outline-none">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="safe-pb fixed bottom-0 left-0 right-0 z-40 border-t border-[#102A66]/10 bg-white/95 shadow-[0_-6px_24px_-10px_rgba(16,42,102,0.14)] backdrop-blur-md lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5 items-stretch px-1 py-1">
          {MOBILE_TABS.map(({ to, label, icon: Icon }) => {
            const active = activeMobileTab === to;
            return (
              <Link
                key={to}
                to={to}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-[54px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-1 text-[10px] font-semibold transition-all duration-150 sm:text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1454E8]/40 ${
                  active
                    ? 'text-[#1454E8]'
                    : 'text-[#5A6E94] hover:text-[#102A66]'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 h-[3px] w-8 -translate-x-1/2 rounded-b-full bg-[#1454E8]"
                  />
                )}
                <span className="relative flex items-center justify-center">
                  <Icon
                    className="h-[21px] w-[21px] shrink-0 transition-transform duration-150"
                    strokeWidth={active ? 2.25 : 1.75}
                  />
                  {to === '/notifications' && unreadCount > 0 && (
                    <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full border border-white bg-[#DC2626] px-1 text-[9px] font-bold leading-none text-white tabular-nums">
                      {badgeText}
                    </span>
                  )}
                </span>
                <span className="max-w-full truncate leading-none">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
