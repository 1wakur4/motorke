"use client";
import { useState, useEffect, useRef, useTransition } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import {
  Search, User, X, Menu, ChevronDown, LogOut, Heart,
  LayoutDashboard, Compass, GitCompare, Calculator, Mail, ChevronRight, Home, Bell, Phone, Store,
  Car, Plus,
} from "lucide-react";
import { clsx } from "clsx";
import useDebouncedSearch from "@/hooks/useDebouncedSearch";
import SearchSuggestions from "@/components/SearchSuggestions";
import NotificationsBell from "@/components/NotificationsBell";
import ThemeToggle from "@/components/ThemeToggle";

import { trackUiEvent } from "@/lib/analytics";
import BrandLogo from "@/components/BrandLogo";
import { useAuthModal } from "@/components/AuthModalProvider";
import { BODY_TYPE_LABELS } from "@/lib/constants";
import { loadRecentSearches, saveRecentSearch, toRecentSuggestionItems } from "@/lib/recent-searches";

const NAV_TABS = [
  { key: "search", label: "Buy Cars", href: "/cars" },
  { key: "duty", label: "Duty Calculator", href: "/duty" },
  { key: null, label: "Compare", href: "/compare", plain: true },
  { key: "member", label: "Sell With BIDGARI", href: "/sell" },
  { key: "about", label: "About Us", href: "/mission" },
  { key: null, label: "Testimonials", href: "/testimonials", plain: true },
];

const FEATURED_MAKES = [
  "TOYOTA", "NISSAN", "SUBARU", "MAZDA", "HONDA", "MITSUBISHI",
  "BMW", "MERCEDES-BENZ", "ISUZU", "VOLKSWAGEN", "FORD",
];

const SHAPE_KEYS = ["SUV", "SEDAN", "HATCHBACK", "PICKUP", "WAGON", "MINIVAN", "TRUCK", "BUS", "COUPE", "CONVERTIBLE"];

const KENYA_LOCATIONS = [
  "Nairobi", "Mombasa", "Kisumu", "Nakuru", "Eldoret", "Thika",
  "Naivasha", "Nyeri", "Meru", "Kericho", "Kakamega", "Machakos",
];

const ABOUT_LINKS = [
  { label: "About BIDGARI", href: "/mission" },
  { label: "How To Buy", href: "/how-to-buy" },
  { label: "Import Duty & Taxes", href: "/duty" },
  { label: "Trust & Inspections", href: "/trust" },
  { label: "Testimonials", href: "/testimonials" },
  { label: "Contact Us", href: "/contact" },
  { label: "Help & FAQ", href: "/faq" },
];

const MEMBER_LINKS = [
  { label: "Sell With BIDGARI", href: "/sell" },
  { label: "Create Account", href: "/signup" },
  { label: "Login", href: "/login" },
];

export default function Navbar({ user, navCounts }) {
  const router = useRouter();
  const pathname = usePathname();
  const { openAuthModal } = useAuthModal();
  const [isPending, startTransition] = useTransition();

  const [open, setOpen] = useState(false);
  const [mobileSearch, setMobileSearch] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [search, setSearch] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showingRecent, setShowingRecent] = useState(false);
  const [activeMenu, setActiveMenu] = useState(null);

  const menuRef = useRef(null);
  const searchRef = useRef(null);
  const mobileSearchRef = useRef(null);
  const openTimer = useRef(null);
  const closeTimer = useRef(null);

  const { debouncedTerm } = useDebouncedSearch(search, 300);

  useEffect(() => () => {
    clearTimeout(openTimer.current);
    clearTimeout(closeTimer.current);
  }, []);

  useEffect(() => {
    setOpen(false);
    setMobileSearch(false);
    setUserMenu(false);
    setActiveMenu(null);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  useEffect(() => {
    if (!open && !activeMenu && !userMenu) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        setUserMenu(false);
        setActiveMenu(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, activeMenu, userMenu]);

  useEffect(() => {
    const h = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setUserMenu(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  useEffect(() => {
    const term = (debouncedTerm || "").trim();
    if (term.length < 2) {
      // Empty input on mobile → show previous searches from localStorage.
      if (mobileSearch && !term) {
        const recent = toRecentSuggestionItems(loadRecentSearches());
        setSuggestions(recent);
        setShowingRecent(recent.length > 0);
        setShowSuggestions(recent.length > 0);
      } else {
        setSuggestions([]);
        setShowingRecent(false);
        setShowSuggestions(false);
      }
      return;
    }
    setShowingRecent(false);
    const fetchSuggestions = async () => {
      try {
        setLoadingSuggestions(true);
        const res = await fetch(`/api/search/suggestions?query=${encodeURIComponent(term)}`);
        const data = await res.json();
        setSuggestions(data.suggestions || []);
        setShowSuggestions(data.suggestions?.length > 0);
      } catch { setSuggestions([]); setShowSuggestions(false); }
      finally { setLoadingSuggestions(false); }
    };
    fetchSuggestions();
  }, [debouncedTerm, mobileSearch]);

  useEffect(() => {
    const h = (e) => { if (searchRef.current && !searchRef.current.contains(e.target)) setShowSuggestions(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  function handleSearch(e) {
    e.preventDefault();
    const trimmed = search.trim();
    if (trimmed) {
      saveRecentSearch(trimmed, `search=${encodeURIComponent(trimmed)}`);
      startTransition(() => { router.push(`/cars?search=${encodeURIComponent(trimmed)}`); });
    } else {
      startTransition(() => { router.push("/cars"); });
    }
  }

  function handleSuggestionSelect(value) {
    const v = String(value || "").trim();
    setSearch(v);
    setShowSuggestions(false);
    if (v) {
      saveRecentSearch(v, `search=${encodeURIComponent(v)}`);
      startTransition(() => { router.push(`/cars?search=${encodeURIComponent(v)}`); });
    }
  }

  function showRecentSearches() {
    const recent = toRecentSuggestionItems(loadRecentSearches());
    setSuggestions(recent);
    setShowingRecent(recent.length > 0);
    setShowSuggestions(recent.length > 0);
  }

  const links = [
    { href: "/", label: "Home" },
    { href: "/cars", label: "Cars" },
    { href: "/luxury", label: "Luxury" },
    { href: "/kenya", label: "Kenya" },
    { href: "/compare", label: "Compare" },
    { href: "/duty", label: "Duty" },
  ];

  function closeMenus() {
    setOpen(false);
    setUserMenu(false);
    setMobileSearch(false);
    setShowSuggestions(false);
    setShowingRecent(false);
    setActiveMenu(null);
  }

  function navigateTo(href, e) {
    if (e?.metaKey || e?.ctrlKey || e?.shiftKey || e?.altKey || e?.button !== 0) return;
    e?.preventDefault();
    closeMenus();
    // Cars & Bids pattern: auth never leaves the page.
    if (/^\/login(\?|$)/.test(href)) {
      openAuthModal("login", { next: href.includes("next=") ? new URL(href, location.origin).searchParams.get("next") : undefined });
      return;
    }
    if (/^\/signup(\?|$)/.test(href)) {
      openAuthModal("signup");
      return;
    }
    if (href === pathname) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    startTransition(() => { router.push(href); });
  }

  function openMenu(name) {
    clearTimeout(closeTimer.current);
    clearTimeout(openTimer.current);
    // 120ms of hover delay made the dropdown feel broken; 60ms is still enough
    // to survive the pointer crossing the gap without flicker.
    openTimer.current = setTimeout(() => setActiveMenu(name), 60);
  }

  function scheduleClose() {
    clearTimeout(openTimer.current);
    clearTimeout(closeTimer.current);
    // 180ms out / 60ms in asymmetry: snappy to open, forgiving on exit so the
    // menu doesn't vanish while the pointer is still travelling to it.
    closeTimer.current = setTimeout(() => setActiveMenu(null), 220);
  }

  return (
    <>
      {/* ─── DESKTOP: utility row (logo · search · Kenya time · auth) ─── */}
      <header className="hidden md:block sticky top-0 z-[100] bg-surface">
        <div className="border-b border-border bg-surface">
          <div className="home-shell">
            <div className="flex h-[68px] items-center justify-between gap-6">
              <Link
                href="/"
                onClick={(e) => navigateTo("/", e)}
                className="flex shrink-0 items-center transition-transform active:scale-95"
              >
                <div className="flex h-7 min-w-0 shrink-0 items-center lg:h-9">
                  <BrandLogo priority />
                </div>
              </Link>

            <div ref={searchRef} className="hidden md:flex min-w-0 flex-1 max-w-[360px]">
              <form onSubmit={handleSearch} aria-busy={isPending} className="relative w-full">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-dim" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onFocus={() => debouncedTerm.length >= 2 && setShowSuggestions(true)}
                  placeholder="Search vehicles..."
                  className="h-9 w-full rounded-[4px] border border-border bg-surface pl-8 pr-3 text-sm font-medium text-text outline-none transition-colors placeholder:text-dim focus:border-[var(--accent)]"
                />
              </form>
              {showSuggestions && (
                <SearchSuggestions
                  suggestions={suggestions}
                  loading={loadingSuggestions}
                  onSelect={handleSuggestionSelect}
                  inputValue={search}
                  className="mt-2"
                />
              )}
            </div>

            <div className="flex shrink-0 items-center gap-3 lg:gap-4">
              <ThemeToggle className="hidden sm:inline-flex" />
              <Link
                href="/contact"
                onClick={(e) => navigateTo("/contact", e)}
                className="hidden lg:inline text-[12px] font-semibold text-muted transition-colors hover:text-[var(--accent)]"
              >
                Contact
              </Link>
              {user ? (
                <div className="flex items-center gap-3">
                  <NotificationsBell variant="navbar" />
                  <div className="relative" ref={menuRef}>
                    <button
                      type="button"
                      onClick={() => setUserMenu(!userMenu)}
                      className="flex h-[32px] items-center gap-2 border border-border bg-surface-hover px-2.5 transition-colors hover:bg-surface-overlay"
                    >
                      {user.avatarUrl ? (
                        <img src={user.avatarUrl} alt="" className="h-5 w-5 rounded-full object-cover ring-2 ring-border" />
                      ) : (
                        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent)] text-[9px] font-bold uppercase text-[var(--on-accent)]">
                          {user.name?.[0]}
                        </div>
                      )}
                      <span className="hidden xl:inline text-[13px] font-semibold text-secondary">{user.name}</span>
                      <ChevronDown className={clsx("h-3 w-3 text-dim transition-transform duration-300", userMenu && "rotate-180")} />
                    </button>

                    {userMenu && (
                      <div className="absolute right-0 top-full mt-2 w-64 bg-surface border border-border shadow-glass-lg overflow-hidden rounded-xl">
                        <div className="px-5 py-4 bg-surface-hover border-b border-subtle">
                          <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-dim">Signed in as</p>
                          <p className="text-sm font-bold text-text truncate">{user.name}</p>
                        </div>
                        <div className="py-1.5">
                          {user.role === "ADMIN" && <MenuDropdownItem href="/admin" label="Dashboard" icon={<LayoutDashboard size={16} />} />}
                          {user.role === "DEALER" && <MenuDropdownItem href="/business" label="Business details" icon={<Store size={16} />} />}
                          {/* Both account types sell, so both get the same two
                              entries — the difference is only where the car
                              lands: a dealer's stock on their dealership, a
                              normal account's on their private profile. */}
                          <MenuDropdownItem href="/account?tab=listings" label="My listings" icon={<Car size={16} />} />
                          <MenuDropdownItem href="/sell/new" label="List a car" icon={<Plus size={16} />} />
                          <MenuDropdownItem href="/account" label="Account" icon={<User size={16} />} />
                          <MenuDropdownItem href="/account?tab=saved" label="Watchlist" icon={<Heart size={16} />} />
                          <div className="my-1.5 border-t border-subtle" />
                          <form action="/api/auth/logout" method="POST">
                            <button type="submit" className="w-full flex items-center gap-3 px-5 py-2.5 text-sm font-bold text-red-600 hover:bg-red-50 transition-colors">
                              <LogOut size={16} /> Sign Out
                            </button>
                          </form>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2.5">
                  <Link
                    href="/login"
                    onClick={(e) => navigateTo("/login", e)}
                    className="text-[13px] font-bold uppercase tracking-wide text-secondary transition-colors hover:text-text"
                  >
                    Login
                  </Link>
                  <Link
                    href="/signup"
                    onClick={(e) => navigateTo("/signup", e)}
                    className="inline-flex h-[32px] items-center justify-center bg-[var(--accent)] px-4 text-[12px] font-bold uppercase tracking-wide text-[var(--on-accent)] transition-all duration-300 ease-in-out hover:brightness-110 hover:scale-[1.02]"
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ─── DESKTOP: light nav band with hover menus ─── */}
      <div className="hidden md:block bg-[var(--surface)]">
        <div className="home-shell">
          <div className="flex h-[38px] items-stretch text-[var(--text)]">
            {NAV_TABS.map((tab) => (
              <DesktopTab
                key={tab.label}
                label={tab.label}
                href={tab.href}
                triangle={!tab.plain}
                active={tab.key ? activeMenu === tab.key : false}
                onHover={tab.key ? () => openMenu(tab.key) : scheduleClose}
                onLeave={tab.key ? scheduleClose : undefined}
                onClick={(e) => navigateTo(tab.href, e)}
              >
                {tab.key === "search" && activeMenu === "search" && (
                  <SearchMegaMenu counts={navCounts || {}} />
                )}
                {tab.key === "about" && activeMenu === "about" && (
                  <MiniDropdown items={ABOUT_LINKS} />
                )}
                {tab.key === "member" && activeMenu === "member" && (
                  <MiniDropdown items={MEMBER_LINKS} />
                )}
              </DesktopTab>
            ))}
          </div>
        </div>
      </div>

      {/* ─── Desktop tagline — a quiet centered line, not a bar welded to
          the nav band. ─── */}
      <div className="hidden md:block py-3">
        <p className="text-center text-[11px] font-medium tracking-wide text-muted">
          Every car verified. Every sale handled. No, not actual bidding.
        </p>
      </div>
      </header>

      {/* ─── MOBILE header ─── */}
      <nav className="md:hidden sticky top-0 z-[100] flex flex-col w-full bg-surface">
        <div className="w-full px-4">
          <div className="flex items-center justify-between gap-4 min-w-0 h-16">
            <Link
              href="/"
              onClick={(e) => navigateTo("/", e)}
              className="relative z-20 flex shrink-0 items-center transition-transform active:scale-95"
            >
              <div className="flex h-6 shrink-0 items-center">
                <BrandLogo priority />
              </div>
            </Link>

            <div className="flex items-center gap-2 shrink-0">
              <ThemeToggle />
              <button
                type="button"
                onClick={() => setMobileSearch(true)}
                className="w-10 h-10 flex items-center justify-center border border-border bg-surface text-muted transition-all hover:bg-surface-overlay hover:text-text active:scale-95 rounded-xl"
                aria-label="Search vehicles"
              >
                <Search size={20} />
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextOpen = !open;
                  setOpen(nextOpen);
                  trackUiEvent(nextOpen ? "mobile_menu_open" : "mobile_menu_close", { source: "navbar" });
                }}
                className="w-10 h-10 flex items-center justify-center border border-border bg-surface text-muted transition-all hover:bg-surface-overlay hover:text-text active:scale-95 rounded-xl"
                aria-expanded={open}
                aria-label={open ? "Close menu" : "Open menu"}
              >
                {open ? <X size={20} /> : <Menu size={20} />}
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* MOBILE SEARCH OVERLAY */}
      {mobileSearch && (
        <div className="fixed inset-0 z-[200] bg-glass/95 backdrop-blur-xl animate-fade-in duration-200">
          <div className="container mx-auto px-6 pt-6">
            <div className="flex items-center justify-between mb-12">
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--accent)]">Search Inventory</span>
              <button onClick={() => setMobileSearch(false)} className="w-10 h-10 flex items-center justify-center bg-surface-hover border border-border text-dim rounded-xl">
                <X size={20} />
              </button>
            </div>

            <div ref={mobileSearchRef} className="relative">
              <form onSubmit={handleSearch} aria-busy={isPending} className="relative">
                <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--accent)]" />
                <input
                  autoFocus
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setShowingRecent(false); }}
                  onFocus={() => {
                    const term = (search || "").trim();
                    if (term.length < 2) showRecentSearches();
                    else if (suggestions.length > 0) setShowSuggestions(true);
                  }}
                  placeholder="Type car make or model..."
                  className="w-full h-14 pl-14 pr-6 text-lg font-bold outline-none bg-surface-hover border-b-2 border-border focus:border-[var(--accent)] text-text placeholder-slate-400 transition-all rounded-xl"
                />
              </form>
              {showSuggestions && (
                <SearchSuggestions
                  suggestions={suggestions}
                  loading={loadingSuggestions}
                  onSelect={(val) => {
                    handleSuggestionSelect(val);
                    setMobileSearch(false);
                  }}
                  inputValue={search}
                  header={showingRecent ? "Recent Searches" : null}
                  className="mt-4"
                />
              )}
            </div>

            <div className="mt-12">
              <p className="text-[10px] font-bold uppercase tracking-widest text-dim mb-6">Quick Links</p>
              <div className="grid grid-cols-2 gap-3">
                {links.map(({ href, label }) => (
                  <Link key={href} href={href} onClick={() => setMobileSearch(false)} className="px-6 py-4 bg-surface-hover border border-border text-sm font-bold text-secondary text-center hover:bg-surface-overlay transition-colors rounded-xl">
                    {label}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MOBILE MENU — bottom sheet */}
      {open && (
        <div
          className="md:hidden fixed inset-0 z-[200] flex flex-col justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Main menu"
        >
          <div
            className="absolute inset-0 z-0 bg-slate-900/40 backdrop-blur-sm animate-fade-in duration-200"
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <div
            className="relative z-10 flex max-h-[min(90dvh,38rem)] w-full flex-col overflow-hidden bg-surface border-t border-border shadow-glass-lg animate-slide-up duration-300"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-surface-overlay" aria-hidden />
            <div className="shrink-0 border-b border-subtle px-4 pb-3 pt-3 sm:px-5">
              <div className="flex items-center justify-between gap-3">
                <Link
                  href="/"
                  onClick={(e) => navigateTo("/", e)}
                  className="flex min-w-0 shrink-0 items-center"
                >
                  <div className="flex h-5 shrink-0 items-center">
                    <BrandLogo />
                  </div>
                </Link>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-dim transition hover:bg-surface-overlay hover:text-text"
                    aria-label="Close menu"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>
              {user ? (
                <div className="mt-3 flex items-center gap-3 rounded-xl border border-border bg-surface-hover p-3">
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt=""
                      className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-border"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-sm font-bold uppercase text-[var(--on-accent)]">
                      {user.name?.[0] ?? "?"}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-dim">Signed in</p>
                    <p className="truncate text-sm font-bold text-text">{user.name}</p>
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  Verified inventory, transparent costs, and one trusted BIDGARI team.
                </p>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-2 sm:px-5">
              <MobileMenuSection title="Explore">
                <MobileMenuRow
                  variant="primary"
                  icon={<Search className="h-[1.1rem] w-[1.1rem]" strokeWidth={2.25} />}
                  label="Search vehicles"
                  analyticsEvent="mobile_menu_search_vehicles_click"
                  onClick={() => {
                    setOpen(false);
                    setMobileSearch(true);
                  }}
                />
                <MobileMenuRow
                  href="/"
                  onClick={(e) => navigateTo("/", e)}
                  icon={<Home className="h-[1.1rem] w-[1.1rem]" strokeWidth={2} />}
                  label="Home"
                  analyticsEvent="mobile_menu_home_click"
                />
                <MobileMenuRow
                  href="/compare"
                  onClick={(e) => navigateTo("/compare", e)}
                  icon={<GitCompare className="h-[1.1rem] w-[1.1rem]" strokeWidth={2} />}
                  label="Compare"
                  analyticsEvent="mobile_menu_compare_click"
                />
                <MobileMenuRow
                  href="/kenya"
                  onClick={(e) => navigateTo("/kenya", e)}
                  icon={<Compass className="h-[1.1rem] w-[1.1rem]" strokeWidth={2} />}
                  label="Kenya"
                  analyticsEvent="mobile_menu_kenya_click"
                />
                <MobileMenuRow
                  href="/duty"
                  onClick={(e) => navigateTo("/duty", e)}
                  icon={<Calculator className="h-[1.1rem] w-[1.1rem]" strokeWidth={2} />}
                  label="Duty"
                  analyticsEvent="mobile_menu_duty_click"
                />
                <MobileMenuRow
                  href="/contact"
                  onClick={(e) => navigateTo("/contact", e)}
                  icon={<Mail className="h-[1.1rem] w-[1.1rem]" strokeWidth={2} />}
                  label="Contact"
                  analyticsEvent="mobile_menu_contact_click"
                />
                <MobileMenuRow
                  href="/testimonials"
                  onClick={(e) => navigateTo("/testimonials", e)}
                  icon={<Heart className="h-[1.1rem] w-[1.1rem]" strokeWidth={2} />}
                  label="Testimonials"
                />
              </MobileMenuSection>

              <MobileMenuSection title="Account" className="pt-1">
                {user ? (
                  <>
                    {user.role === "DEALER" && (
                      <MobileMenuRow
                        href="/business"
                        onClick={() => setOpen(false)}
                        icon={<Store className="h-[1.1rem] w-[1.1rem]" strokeWidth={2} />}
                        label="Business details"
                      />
                    )}
                    {user.role === "ADMIN" && (
                      <MobileMenuRow
                        href="/admin"
                        onClick={() => setOpen(false)}
                        icon={<LayoutDashboard className="h-[1.1rem] w-[1.1rem]" strokeWidth={2} />}
                        label="Dashboard"
                      />
                    )}
                    <div className="flex min-h-[3.15rem] items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-left">
                      <span className="flex min-w-0 flex-1 items-center gap-3">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-overlay text-muted">
                          <Bell className="h-[1.1rem] w-[1.1rem]" strokeWidth={2} />
                        </span>
                        <span className="truncate text-sm font-bold text-text">Notifications</span>
                      </span>
                      <NotificationsBell variant="navbar" />
                    </div>
                    <MobileMenuRow
                      href="/account"
                      onClick={() => setOpen(false)}
                      icon={<User className="h-[1.1rem] w-[1.1rem]" strokeWidth={2} />}
                      label="Account settings"
                    />
                    <MobileMenuRow
                      href="/account?tab=saved"
                      onClick={() => setOpen(false)}
                      icon={<Heart className="h-[1.1rem] w-[1.1rem]" strokeWidth={2} />}
                      label="Watchlist"
                    />
                  </>
                ) : (
                  <>
                    <MobileMenuRow
                      href="/login"
                      onClick={() => setOpen(false)}
                      icon={<User className="h-[1.1rem] w-[1.1rem]" strokeWidth={2} />}
                      label="Login"
                    />
                    <MobileMenuRow
                      href="/signup"
                      onClick={() => setOpen(false)}
                      icon={<Heart className="h-[1.1rem] w-[1.1rem]" strokeWidth={2} />}
                      label="Create account"
                    />
                    <MobileMenuRow
                      href="/sell"
                      onClick={() => setOpen(false)}
                      icon={<Calculator className="h-[1.1rem] w-[1.1rem]" strokeWidth={2} />}
                      label="Sell With BIDGARI"
                    />
                  </>
                )}
              </MobileMenuSection>
            </div>

            <div
              className="shrink-0 space-y-3 border-t border-border bg-surface-hover px-4 py-3 sm:px-5"
              style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
            >
              {!user ? (
                <Link
                  href="/signup"
                  onClick={(e) => {
                    e.preventDefault();
                    setOpen(false);
                    openAuthModal("signup");
                  }}
                  className="btn btn-primary btn-lg w-full"
                >
                  Create account
                </Link>
              ) : (
                <form action="/api/auth/logout" method="POST" className="w-full">
                  <button
                    type="submit"
                    className="btn btn-danger btn-lg w-full"
                  >
                    Sign out
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/* ─── Desktop red-nav tab ─── */
function DesktopTab({ label, href, triangle, active, onHover, onLeave, onClick, children }) {
  return (
    <div
      className="relative flex flex-1"
      onMouseEnter={onHover}
      onMouseLeave={onLeave}
    >
      <Link
        href={href}
        onClick={onClick}
        className={clsx(
          "relative flex w-full items-center justify-center gap-1.5 px-3 text-[13px] font-semibold uppercase tracking-[-0.01em] transition-all duration-300 ease-in-out",
          active
            ? "text-[var(--accent-text)]"
            : "hover:text-[var(--accent-text)]"
        )}
      >
        {label}
        {/* Underline bar lives on the band edge, not behind the label. */}
        <span
          aria-hidden
          className={clsx(
            "absolute inset-x-3 bottom-0 h-[2px] origin-left bg-[var(--accent)] transition-transform duration-300 ease-in-out",
            active ? "scale-x-100" : "scale-x-0",
          )}
        />
        {triangle && (
          <span
            className="mb-[2px] inline-block h-0 w-0 border-x-[4px] border-t-[5px] border-x-transparent border-t-current"
            aria-hidden
          />
        )}
      </Link>
      {children}
    </div>
  );
}


/* ─── Search Cars mega menu ─── */
function SearchMegaMenu({ counts }) {
  const makes = counts?.makes || {};
  const bodyTypes = counts?.bodyTypes || {};
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 12 }, (_, i) => currentYear - i);

  const makeList = FEATURED_MAKES.map((m) => {
    const dbKey = Object.keys(makes).find((k) => k.toLowerCase() === m.toLowerCase());
    return {
      label: m,
      href: `/cars?make=${encodeURIComponent(dbKey || m)}`,
      count: dbKey ? makes[dbKey] : 0,
    };
  });

  const shapeList = SHAPE_KEYS.map((v) => ({
    label: BODY_TYPE_LABELS[v] || v,
    href: `/cars?bodyType=${v}`,
    count: bodyTypes[v] || 0,
  }));

  return (
    <div className="absolute left-0 top-full z-[60] w-[950px] max-w-[calc(100vw-2rem)] border border-[var(--border-strong)] bg-[var(--surface-overlay)] shadow-[0_5px_12px_rgba(0,0,0,0.25)] rounded-b-[8px]">
      <div className="grid grid-cols-5 divide-x divide-[var(--border)]">
        <MegaColumn title="Inventory">
          <MegaLink href="/cars" label="All Vehicles" />
          <MegaLink href="/cars?sort=newest" label="New Arrivals" />
          <MegaLink href="/cars?featured=1" label="Featured Vehicles" />
          <MegaLink href="/cars?sort=price_asc" label="Best Deals" />
          <MegaLink href="/account?tab=saved" label="Saved Vehicles" />
        </MegaColumn>
        <MegaColumn title="Search By Make">
          {makeList.map((m) => (
            <MegaLink key={m.label} href={m.href} label={m.label} count={m.count} />
          ))}
        </MegaColumn>
        <MegaColumn title="Search By Shape">
          {shapeList.map((s) => (
            <MegaLink key={s.href} href={s.href} label={s.label} count={s.count} />
          ))}
        </MegaColumn>
        <MegaColumn title="Search By Year">
          {years.map((y) => (
            <MegaLink key={y} href={`/cars?minYOM=${y}&maxYOM=${y}`} label={String(y)} />
          ))}
        </MegaColumn>
        <MegaColumn title="Locations">
          {KENYA_LOCATIONS.map((c) => (
            <MegaLink key={c} href={`/cars?county=${encodeURIComponent(c)}`} label={c} />
          ))}
          <div className="mt-2 border-t border-[var(--border)] pt-2">
            <MegaLink href="/how-to-buy" label="How To Buy" bold />
          </div>
        </MegaColumn>
      </div>
    </div>
  );
}

function MegaColumn({ title, children }) {
  return (
    <div className="px-4 py-4">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-muted">{title}</p>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

function MegaLink({ href, label, count, bold }) {
  return (
    <Link
      href={href}
      className={clsx(
        "group flex items-center justify-between gap-2 py-[3px] text-[13px] text-secondary transition-colors hover:text-[var(--accent)]",
        bold && "font-bold"
      )}
    >
      <span className="group-hover:underline">{label}</span>
      {typeof count === "number" && (
        <span className="text-[11px] font-semibold text-dim">({count})</span>
      )}
    </Link>
  );
}

/* ─── Compact About Us / New Member dropdown ─── */
function MiniDropdown({ items }) {
  return (
    <div className="absolute left-0 top-full z-[60] w-[210px] border border-[var(--border-strong)] bg-[var(--surface-overlay)] shadow-[0_5px_12px_rgba(0,0,0,0.25)] rounded-b-[8px] py-1.5">
      {items.map((it) => (
        <Link
          key={it.href}
          href={it.href}
          className="block px-4 py-2 text-[13px] font-medium text-secondary transition-colors hover:bg-surface hover:text-[var(--accent)]"
        >
          {it.label}
        </Link>
      ))}
    </div>
  );
}

function MobileMenuSection({ title, children, className }) {
  return (
    <div className={clsx("mb-5", className)}>
      {title ? (
        <p className="mb-2 text-[9px] font-bold uppercase tracking-[0.2em] text-dim">
          {title}
        </p>
      ) : null}
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}

function MobileMenuRow({ icon, label, href, onClick, variant = "default", analyticsEvent }) {
  const { openAuthModal } = useAuthModal();
  const primary = variant === "primary";
  const rowClass = clsx(
    "flex w-full min-h-[3.15rem] items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition active:scale-[0.99]",
    primary
      ? "border-accent-dim bg-[var(--accent)]/[0.06]"
      : "border-border bg-surface hover:bg-surface-hover"
  );
  const iconWrap = clsx(
    "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
    primary
      ? "bg-[var(--accent)]/[0.1] text-[var(--accent)]"
      : "bg-surface-overlay text-muted"
  );
  const body = (
    <>
      <span className="flex min-w-0 flex-1 items-center gap-3">
        <span className={iconWrap}>{icon}</span>
        <span className="truncate text-sm font-bold text-text">{label}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-dim" aria-hidden />
    </>
  );
  if (href) {
    return (
      <Link
        href={href}
        onClick={(event) => {
          if (analyticsEvent) trackUiEvent(analyticsEvent, { location: "mobile_menu" });
          // Auth rows open the overlay (same as desktop), never a page.
          if (href === "/login" || href.startsWith("/login?")) {
            event.preventDefault();
            onClick?.(event);
            openAuthModal("login");
            return;
          }
          if (href === "/signup" || href.startsWith("/signup?")) {
            event.preventDefault();
            onClick?.(event);
            openAuthModal("signup");
            return;
          }
          onClick?.(event);
        }}
        className={rowClass}
      >
        {body}
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={(event) => {
        if (analyticsEvent) trackUiEvent(analyticsEvent, { location: "mobile_menu" });
        onClick?.(event);
      }}
      className={rowClass}
    >
      {body}
    </button>
  );
}

function MenuDropdownItem({ href, label, icon }) {
  return (
    <Link href={href} className="flex items-center gap-3 px-5 py-2.5 text-sm font-bold text-secondary hover:bg-surface-hover transition-colors rounded-lg mx-1.5">
      <span className="text-dim">{icon}</span>
      {label}
    </Link>
  );
}
