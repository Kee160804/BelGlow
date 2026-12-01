"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import {
  BarChart3, BadgePercent, Boxes, ChevronDown,
  House, LayoutGrid, LogOut, Menu, Package, Plus, Search,
  Settings, ShoppingBag, Star, Store, Users, WalletCards, X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/components/providers/StoreProvider";
import { createClient } from "@/utils/supabase/client";
import SellerOverview from "@/components/dashboard/SellerOverview";
import DashboardSwitcher from "@/components/dashboard/DashboardSwitcher";
import NotificationBell from "@/components/dashboard/NotificationBell";

const SellerProductManager = dynamic(() => import("@/components/dashboard/SellerProductManager"));
const SellerOperations = dynamic(() => import("@/components/dashboard/SellerOperations"));
const SellerCommissionCenter = dynamic(() => import("@/components/dashboard/SellerCommissionCenter"));
const SellerBusinessTools = dynamic(() => import("@/components/dashboard/SellerBusinessTools"));

const navigation = [
  { label: "Dashboard", href: "/dashboard", icon: House },
  { label: "Products", href: "/dashboard/products", icon: Package },
  { label: "Add product", href: "/dashboard/add-product", icon: Plus },
  { label: "Orders", href: "/dashboard/orders", icon: ShoppingBag },
  { label: "Inventory", href: "/dashboard/inventory", icon: Boxes },
  { label: "Customers", href: "/dashboard/customers", icon: Users },
  { label: "Reviews", href: "/dashboard/reviews", icon: Star },
  { label: "Promotions", href: "/dashboard/promotions", icon: BadgePercent },
  { label: "Analytics", href: "/dashboard/analytics", icon: BarChart3 },
  { label: "Commission", href: "/dashboard/payouts", icon: WalletCards },
  { label: "Store profile", href: "/dashboard/store-profile", icon: Store },
  { label: "Settings", href: "/dashboard/settings", icon: Settings },
] as const;

export default function SellerDashboard({ accountRole, initialUserName }: { accountRole: "seller" | "admin"; initialUserName: string }) {
  const { userName: liveUserName, userRole: liveUserRole, openAuth, signOut } = useStore();
  const userName = liveUserName ?? initialUserName;
  const userRole = liveUserRole ?? accountRole;
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [openOrderCount, setOpenOrderCount] = useState(0);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const supabase = createClient();
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    async function connectOrderCount() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || !active) return;

      const { data: store } = await supabase
        .from("seller_stores")
        .select("id")
        .eq("owner_id", user.id)
        .maybeSingle();
      if (!store || !active) return;
      const storeId = store.id;

      async function refreshCount() {
        const { count } = await supabase
          .from("seller_orders")
          .select("id", { count: "exact", head: true })
          .eq("seller_store_id", storeId)
          .in("status", ["new", "accepted", "processing", "shipped"]);
        if (active) setOpenOrderCount(count ?? 0);
      }

      await refreshCount();
      if (!active) return;
      channel = supabase
        .channel(`seller-order-count-${storeId}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "seller_orders", filter: `seller_store_id=eq.${storeId}` },
          () => void refreshCount(),
        )
        .subscribe();
    }

    void connectOrderCount();
    return () => {
      active = false;
      if (channel) void supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    function closeAccountMenu(event: PointerEvent) {
      if (!accountMenuRef.current?.contains(event.target as Node)) setAccountMenuOpen(false);
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setAccountMenuOpen(false);
    }

    document.addEventListener("pointerdown", closeAccountMenu);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeAccountMenu);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  if (!userName || (userRole !== "seller" && userRole !== "admin")) {
    return <main className="grid min-h-screen place-items-center bg-[radial-gradient(circle_at_top,#fff7f4,#f5e8e3_48%,#ead8d2)] p-5">
      <section className="w-full max-w-lg rounded-[32px] border border-white/70 bg-white/90 p-8 text-center shadow-[0_30px_90px_rgba(87,48,42,.16)] sm:p-11">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-[#f7e3df] text-[#b85f5d]"><Store size={30} /></span>
        <p className="mt-6 text-xs font-bold uppercase tracking-[.24em] text-[#b85f5d]">Seller access</p>
        <h1 className="mt-2 font-serif text-4xl font-semibold tracking-[-.03em]">Run your beauty business on BelGlow</h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-6 text-[#74696a]">Sign in and apply to sell. Once BelGlow approves your seller store, you can upload products, manage stock, and fulfill orders here.</p>
        <button onClick={openAuth} className="mt-7 w-full rounded-xl bg-[#bf6d68] px-5 py-3.5 font-bold text-white transition hover:bg-[#a95956]">Sign in to apply to sell</button>
        <Link href="/seller-application" className="mt-3 block text-sm font-bold text-[#a95b58] underline">Apply to sell with this account</Link>
        <Link href="/" className="mt-4 inline-block text-sm font-semibold text-[#7a5a58] hover:text-[#b85f5d]">Return to marketplace</Link>
      </section>
    </main>;
  }

  return <main className="h-dvh overflow-hidden bg-[#efe4df] p-0 text-[#292527] lg:p-5">
    <div className="mx-auto grid h-dvh min-h-0 max-w-[1600px] overflow-hidden bg-[#faf7f5] shadow-[0_26px_90px_rgba(76,46,40,.16)] lg:h-[calc(100dvh-40px)] lg:grid-cols-[244px_1fr] lg:rounded-[28px]">
      <aside className={`fixed inset-y-0 left-0 z-50 flex h-full w-[270px] flex-col overflow-y-auto border-r border-[#eadeda] bg-[#fbf6f3] p-5 pb-[calc(6rem+env(safe-area-inset-bottom))] transition-transform lg:static lg:w-auto lg:translate-x-0 lg:overflow-hidden lg:pb-5 ${menuOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center justify-between px-2 py-2">
          <Link href="/" className="flex items-center gap-2" aria-label="BelGlow marketplace"><BrandMark /><div><p className="font-serif text-3xl leading-none">Bel<span className="text-[#b86160]">Glow</span></p><p className="mt-1 text-[7px] font-bold uppercase tracking-[.26em] text-[#9b6461]">Beauty beyond borders</p></div></Link>
          <button onClick={() => setMenuOpen(false)} className="rounded-full p-2 lg:hidden" aria-label="Close navigation"><X size={21} /></button>
        </div>
        <nav className="mt-7 space-y-1" aria-label="Seller navigation">
          {navigation.map((item) => { const Icon = item.icon; const active = pathname === item.href; const badge = item.href === "/dashboard/orders" && openOrderCount > 0 ? openOrderCount : null; return <Link key={item.label} href={item.href} onClick={() => setMenuOpen(false)} aria-current={active ? "page" : undefined} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${active ? "bg-[#dca9a2] text-white shadow-sm" : "text-[#393438] hover:bg-[#f3e7e3]"}`}><Icon size={19} /><span className="flex-1">{item.label}</span>{badge !== null && <span className={`rounded-md px-1.5 py-0.5 text-xs ${active ? "bg-white/25 text-white" : "bg-[#c88e85] text-white"}`}>{badge}</span>}</Link>; })}
        </nav>
        <div className="mt-auto rounded-2xl border border-[#eadbd6] bg-white/70 p-4">
          <p className="text-sm font-bold">{userRole === "admin" ? "BelGlow Official Store" : "Seller storefront"}</p>
          <p className="mt-1 text-xs leading-5 text-[#75696b]">{userRole === "admin" ? "Manage and sell BelGlow-owned products from your official store." : "Customers pay you directly; a 10% commission is owed to BelGlow on each confirmed sale."}</p>
          <button onClick={signOut} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-[#d8aaa3] py-2 text-xs font-bold text-[#a95b58]"><LogOut size={15} /> Sign out</button>
        </div>
      </aside>

      {menuOpen && <button className="fixed inset-0 z-40 bg-black/25 lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Close navigation overlay" />}

      <div className="h-full min-h-0 min-w-0 overflow-y-auto pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-0">
        <header className="sticky top-0 z-30 flex h-20 items-center gap-3 border-b border-[#ebe1dd] bg-white/90 px-4 backdrop-blur sm:px-7">
          <button onClick={() => setMenuOpen(true)} className="rounded-xl border border-[#eadeda] p-2.5 lg:hidden" aria-label="Open navigation"><Menu size={20} /></button>
          <DashboardSwitcher role={accountRole} />
          <label className="hidden max-w-xl flex-1 items-center gap-3 rounded-xl bg-[#f4f0ee] px-4 sm:flex"><Search size={19} className="text-[#666064]" /><span className="sr-only">Search dashboard</span><input placeholder="Search products, orders, customers..." className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none" /></label>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            <NotificationBell />
            <div ref={accountMenuRef} className="relative">
              <button onClick={() => setAccountMenuOpen((open) => !open)} aria-expanded={accountMenuOpen} aria-controls="seller-account-menu" className="flex items-center gap-3 rounded-xl px-1.5 py-1.5 text-left transition hover:bg-[#f7efec] sm:pr-3">
                <span className="grid h-10 w-10 place-items-center rounded-full bg-[#ead0ca] font-serif text-lg text-[#a95b58]">G</span>
                <span className="hidden sm:block"><span className="block text-sm font-bold">{userName}</span><span className="block text-[11px] text-[#7e7274]">{userRole === "admin" ? "BelGlow Official Store" : "Seller account"}</span></span>
                <ChevronDown size={16} className={`transition-transform ${accountMenuOpen ? "rotate-180" : ""}`} />
              </button>
              {accountMenuOpen && <div id="seller-account-menu" className="absolute right-0 top-[calc(100%+10px)] z-50 w-64 overflow-hidden rounded-2xl border border-[#eadeda] bg-white p-2 shadow-[0_18px_50px_rgba(73,43,39,.18)]">
                <div className="border-b border-[#eee5e1] px-3 py-3 sm:hidden"><p className="text-sm font-bold">{userName}</p><p className="text-xs text-[#7e7274]">{userRole === "admin" ? "BelGlow Official Store" : "Seller account"}</p></div>
                <button onClick={() => { setAccountMenuOpen(false); signOut(); }} className="flex w-full items-center gap-3 px-3 py-3 text-left text-sm font-bold text-[#b24f4b] hover:bg-[#fff2f1]"><LogOut size={18} /> Sign out</button>
              </div>}
            </div>
          </div>
        </header>

        {pathname === "/dashboard" ? <SellerOverview userName={userName} /> : <SectionWorkspace section={pathname.split("/").filter(Boolean).at(-1) ?? "dashboard"} />}
      </div>
      <nav aria-label="Seller app navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#091323] pb-[env(safe-area-inset-bottom)] text-slate-300 shadow-[0_-8px_28px_rgba(9,19,35,.22)] lg:hidden">
        <div className="grid h-[68px] grid-cols-5 items-center px-2">
          <MobileNavLink href="/dashboard" label="Home" icon={House} active={pathname === "/dashboard"} />
          <MobileNavLink href="/dashboard/products" label="Products" icon={Package} active={pathname.startsWith("/dashboard/products")} />
          <MobileNavLink href="/dashboard/add-product" label="Add" icon={Plus} active={pathname === "/dashboard/add-product"} prominent />
          <MobileNavLink href="/dashboard/orders" label="Orders" icon={ShoppingBag} active={pathname === "/dashboard/orders"} badge={openOrderCount} />
          <button type="button" onClick={() => setMenuOpen(true)} aria-label="Open more seller tools" aria-expanded={menuOpen} className={`flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${menuOpen || (!pathname.match(/^\/dashboard(?:\/products|\/add-product|\/orders)?$/)) ? "text-[#ff7093]" : "text-slate-400 hover:text-white"}`}>
            <LayoutGrid size={22} strokeWidth={2.2} />
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  </main>;
}

function MobileNavLink({ href, label, icon: Icon, active, prominent = false, badge = 0 }: {
  href: string;
  label: string;
  icon: typeof House;
  active: boolean;
  prominent?: boolean;
  badge?: number;
}) {
  return <Link href={href} aria-label={label} aria-current={active ? "page" : undefined} className={`relative flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${prominent ? "-translate-y-3 text-white" : active ? "text-[#ff7093]" : "text-slate-400 hover:text-white"}`}>
    <span className={prominent ? "grid h-[58px] w-[58px] place-items-center rounded-full bg-gradient-to-br from-[#ff6b91] to-[#db2862] text-white shadow-[0_0_0_7px_#091323,0_8px_24px_rgba(239,75,116,.4)]" : "relative grid h-7 place-items-center"}>
      <Icon size={prominent ? 29 : 22} strokeWidth={prominent ? 2.5 : 2.2} />
      {!prominent && badge > 0 && <span className="absolute -right-3 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#ff6b91] px-1 text-[9px] font-bold text-white">{badge > 99 ? "99+" : badge}</span>}
    </span>
    <span>{label}</span>
  </Link>;
}

const sectionCopy: Record<string, { eyebrow: string; title: string; description: string }> = {
  products: { eyebrow: "Catalog", title: "Products", description: "Manage every item customers can discover in your BelGlow store." },
  "add-product": { eyebrow: "Catalog", title: "Add a new product", description: "Create a polished product listing and publish it to the marketplace." },
  orders: { eyebrow: "Sales", title: "Orders", description: "Track payment, fulfillment, and delivery from one place." },
  inventory: { eyebrow: "Operations", title: "Inventory", description: "Stay ahead of low stock and keep your bestsellers available." },
  customers: { eyebrow: "Community", title: "Customers", description: "Understand the shoppers who support your beauty business." },
  reviews: { eyebrow: "Reputation", title: "Reviews", description: "Read feedback and respond to your customers thoughtfully." },
  promotions: { eyebrow: "Marketing", title: "Promotions", description: "Create offers that help new customers discover your products." },
  analytics: { eyebrow: "Performance", title: "Analytics", description: "See where your sales come from and what is driving growth." },
  payouts: { eyebrow: "Finances", title: "Commission", description: "Track your BelGlow commission, monthly invoices, included sales, and payments." },
  "store-profile": { eyebrow: "Storefront", title: "Store profile", description: "Keep your public business details and brand story up to date." },
  settings: { eyebrow: "Account", title: "Settings", description: "Control notifications, fulfillment preferences, and account security." },
};

function SectionWorkspace({ section }: { section: string }) {
  const copy = sectionCopy[section] ?? sectionCopy.products;
  return <div className="p-4 sm:p-7 lg:p-8">
    <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div><p className="text-xs font-bold uppercase tracking-[.2em] text-[#b35f5b]">{copy.eyebrow}</p><h1 className="mt-2 font-serif text-4xl font-semibold tracking-[-.025em]">{copy.title}</h1><p className="mt-2 max-w-2xl text-sm text-[#716669]">{copy.description}</p></div>
      {section !== "add-product" && section !== "payouts" && <Link href="/dashboard/add-product" className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#bf6d68] px-5 py-3 text-sm font-bold text-white"><Plus size={18} /> Add product</Link>}
    </div>
    <div className="mt-7">{renderSection(section)}</div>
  </div>;
}

function renderSection(section: string) {
  if (section === "products") return <SellerProductManager mode="list" />;
  if (section === "add-product") return <SellerProductManager mode="create" />;
  if (section === "orders") return <SellerOperations workspace="orders" />;
  if (section === "inventory") return <SellerOperations workspace="inventory" />;
  if (section === "customers" || section === "reviews" || section === "promotions" || section === "analytics" || section === "store-profile" || section === "settings") return <SellerBusinessTools section={section} />;
  if (section === "payouts") return <SellerCommissionCenter />;
  return <SellerProductManager mode="list" />;
}

function BrandMark() {
  return <span aria-hidden className="grid h-11 w-11 place-items-center rounded-full bg-[#ead1cb] text-[#a95c59]"><Store size={22} /></span>;
}
