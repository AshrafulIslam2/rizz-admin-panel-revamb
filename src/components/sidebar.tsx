"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { CLIENT_API_BASE } from "@/lib/api-base";

const VERIFY_HREF = "/payments/verification";

/** How many bKash payments are waiting to be checked. Polled once a minute. */
function PaymentBadge() {
  const [n, setN] = useState(0);
  useEffect(() => {
    let live = true;
    const load = () =>
      fetch(`${CLIENT_API_BASE}/order-payments/counts`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { if (live && d) setN(Number(d.verifying) || 0); })
        .catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => { live = false; clearInterval(t); };
  }, []);
  if (!n) return null;
  return (
    <span className="ml-auto rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-slate-950">{n}</span>
  );
}

type NavItem = { label: string; href: string; icon: string; need?: string };
type NavEntry = NavItem | { section: string; collapsible?: boolean; items: NavItem[] };

const EXPENSES: NavItem[] = [
  { label: "Expense Dashboard", href: "/expenses", icon: "⊞" },
  { label: "Add Expense", href: "/expenses/new", icon: "+", need: "add" },
  { label: "All Expenses", href: "/expenses/all", icon: "☰" },
  { label: "Expense Categories", href: "/expenses/categories", icon: "◈" },
  { label: "Raw Material Purchase", href: "/expenses/purchases", icon: "◪" },
  { label: "Material Master List", href: "/expenses/materials", icon: "▤" },
  { label: "Supplier Management", href: "/expenses/suppliers", icon: "◩" },
  { label: "Supplier Payment & Due", href: "/expenses/supplier-payments", icon: "৳" },
  { label: "Employee Management", href: "/expenses/employees", icon: "◎", need: "payroll" },
  { label: "Salary Management", href: "/expenses/salary", icon: "▦", need: "payroll" },
  { label: "Employee Advance", href: "/expenses/advances", icon: "↗", need: "payroll" },
  { label: "Overtime Management", href: "/expenses/overtime", icon: "◷", need: "payroll" },
  { label: "Eid Bonus Management", href: "/expenses/bonus", icon: "☾", need: "payroll" },
  { label: "Factory Expenses", href: "/expenses/factory", icon: "⌂" },
  { label: "Showroom Expenses", href: "/expenses/showroom", icon: "◱" },
  { label: "Machine & Asset Management", href: "/expenses/machines", icon: "⚒" },
  { label: "Transport Expenses", href: "/expenses/transport", icon: "⇄" },
  { label: "Expense Reports", href: "/expenses/reports", icon: "▲" },
  { label: "Settings", href: "/expenses/settings", icon: "⚙", need: "settings" },
];

const NAV: NavEntry[] = [
  { label: "Dashboard", href: "/", icon: "⊞" },
  {
    section: "Analytics",
    items: [{ label: "Statistics", href: "/statistics", icon: "▲" }],
  },
  { section: "Expense Management", collapsible: true, items: EXPENSES },
  {
    section: "Commerce",
    items: [
      { label: "Orders", href: "/orders", icon: "◫" },
      { label: "Payment Verification", href: VERIFY_HREF, icon: "✓" },
      { label: "Payment Settings", href: "/payments/settings", icon: "৳" },
      { label: "Fake Order History", href: "/orders/fraud", icon: "⚠" },
      { label: "Checkout Leads", href: "/checkout-leads", icon: "☏" },
      { label: "Delivery", href: "/delivery", icon: "▣" },
      { label: "Products", href: "/products", icon: "◻" },
      { label: "Categories", href: "/categories", icon: "◈" },
      { label: "Variant Settings", href: "/variant-settings", icon: "⋮⋮" },
      { label: "Reviews", href: "/reviews", icon: "◇" },
      { label: "Campaigns", href: "/campaigns", icon: "◆" },
    ],
  },
  {
    section: "Wholesale Invoice",
    items: [
      { label: "Invoices & Dashboard", href: "/wholesale/invoices", icon: "▤" },
      { label: "Generate Invoice", href: "/wholesale/invoices/new", icon: "+" },
      { label: "Wholesale Clients", href: "/wholesale/clients", icon: "◎" },
      { label: "Payment History", href: "/wholesale/payments", icon: "৳" },
      { label: "Due Invoices", href: "/wholesale/invoices/due", icon: "!" },
      { label: "Cleared Invoices", href: "/wholesale/invoices/cleared", icon: "✓" },
    ],
  },
  {
    section: "Wholesale",
    items: [
      { label: "Production", href: "/wholesale/production", icon: "⚒" },
      { label: "Factory Cost Settings", href: "/wholesale/factory-settings", icon: "⌂" },
      { label: "Retail Cost Settings", href: "/wholesale/retail-settings", icon: "◱" },
      { label: "Cost Fields", href: "/wholesale/cost-fields", icon: "☰" },
    ],
  },
  {
    section: "Retail & POS",
    items: [
      { label: "POS Terminal", href: "/pos", icon: "⊟" },
      { label: "Shop Statistics", href: "/shop-statistics", icon: "▦" },
      { label: "Inventory", href: "/inventory", icon: "⊞" },
      { label: "Stock Reconciliation", href: "/inventory/reconcile", icon: "⇄" },
      { label: "Suppliers", href: "/suppliers", icon: "◩" },
      { label: "Purchase Orders", href: "/purchases", icon: "◪" },
      { label: "Returns & Exchange", href: "/returns", icon: "↩" },
      { label: "Customers CRM", href: "/customers-crm", icon: "◎" },
      { label: "Barcodes & Price Tags", href: "/barcodes", icon: "🏷" },
    ],
  },
  {
    section: "Content",
    items: [
      { label: "Blog Posts", href: "/posts", icon: "✎" },
      { label: "Homepage", href: "/homepage", icon: "⬡" },
      { label: "About", href: "/about", icon: "◎" },
      { label: "Policies", href: "/policies", icon: "◉" },
      { label: "FAQ", href: "/faq", icon: "◌" },
      { label: "SEO", href: "/seo", icon: "◑" },
    ],
  },
  {
    section: "Settings",
    items: [{ label: "Branding & Contact", href: "/branding", icon: "◐" }],
  },
];

/**
 * A staff login sees only Expense Management, and there only what it may open.
 * The cookie only shapes the menu; the server checks every page and call.
 */
function useNav(): NavEntry[] {
  const [nav, setNav] = useState(NAV);
  useEffect(() => {
    const role = decodeURIComponent(document.cookie.match(/(?:^|; )admin_role=([^;]*)/)?.[1] ?? "");
    if (!role.startsWith("staff:")) return;
    const rights = role.slice(6).split(".");
    setNav([{ section: "Expense Management", items: EXPENSES.filter((i) => !i.need || rights.includes(i.need)) }]);
  }, []);
  return nav;
}

const linkClass = (on: boolean) =>
  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
    on ? "bg-white/15 text-white" : "text-white/70 hover:bg-white/8 hover:text-white"
  }`;

/** One group of the menu. A long one can be folded; it opens by itself on its own pages. */
function NavSection({ item, first, onNavigate, isActive }: { item: Extract<NavEntry, { section: string }>; first: boolean; onNavigate: () => void; isActive: (href: string) => boolean }) {
  const here = item.items.some((i) => isActive(i.href));
  const [open, setOpen] = useState(!item.collapsible || here);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (here) setOpen(true); }, [here]);
  // The page that is open is scrolled into view in a long menu.
  useEffect(() => { if (open && here) box.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" }); }, [open, here]);
  return (
    <div ref={box} className={first ? "" : "mt-4"}>
      {item.collapsible ? (
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open}
          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${here ? "text-white" : "text-white/80 hover:bg-white/8 hover:text-white"}`}>
          <span className="text-base text-teal-400">৳</span>
          {item.section}
          <span className={`ml-auto text-xs text-slate-500 transition ${open ? "rotate-90" : ""}`}>▶</span>
        </button>
      ) : (
        <p className="mb-1 px-3 text-[10px] font-semibold uppercase tracking-[0.3em] text-slate-500">
          {item.section}
        </p>
      )}
      {open && (
        <div className={item.collapsible ? "ml-3 border-l border-white/10 pl-1" : ""}>
          {item.items.map((sub) => (
            <Link key={sub.href} href={sub.href} onClick={onNavigate} aria-current={isActive(sub.href) ? "page" : undefined} className={linkClass(isActive(sub.href))}>
              <span className="text-base">{sub.icon}</span>
              {sub.label}
              {sub.href === VERIFY_HREF && <PaymentBadge />}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function NavContent({
  onNavigate,
  handleLogout,
  isActive,
}: {
  onNavigate: () => void;
  handleLogout: () => void;
  isActive: (href: string) => boolean;
}) {
  const nav = useNav();
  return (
    <>
      <div className="border-b border-white/10 px-5 py-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-teal-400">
          RIZZ Admin
        </p>
        <h1 className="mt-1 text-lg font-semibold text-white">Control Panel</h1>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {nav.map((item, i) => {
          if ("href" in item) {
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive(item.href)
                    ? "bg-white/15 text-white"
                    : "text-white/70 hover:bg-white/8 hover:text-white"
                }`}
              >
                <span className="text-base">{item.icon}</span>
                {item.label}
              </Link>
            );
          }

          return <NavSection key={item.section} item={item} first={i === 0} onNavigate={onNavigate} isActive={isActive} />;
        })}
      </nav>

      <div className="border-t border-white/10 px-5 py-4">
        <p className="text-xs text-slate-500">RIZZ Leather · Chittagong</p>
        <a
          href="http://localhost:3000"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 block text-xs text-teal-400 hover:text-teal-300 transition"
        >
          View storefront →
        </a>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-3 text-xs text-slate-500 hover:text-rose-400 transition"
        >
          Log out
        </button>
      </div>
    </>
  );
}

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const nav = useNav();

  // Close drawer on route change
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Close on Escape key
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  function isActive(href: string) {
    if (href === "/") return pathname === "/";
    // Wholesale invoice sub-pages each light up on their own.
    if (href === "/wholesale/invoices") return pathname === href || /^\/wholesale\/invoices\/(?!new|due|cleared)[^/]+/.test(pathname);
    // Expense pages: the dashboard and "Add" only on themselves; one entry belongs to All Expenses.
    if (href === "/expenses" || href === "/expenses/new") return pathname === href;
    if (href === "/expenses/all" && pathname.startsWith("/expenses/entry/")) return true;
    return pathname.startsWith(href);
  }

  return (
    <>
      {/* ── Mobile top bar ── */}
      <header className="lg:hidden fixed top-0 left-0 right-0 z-40 flex items-center gap-3 bg-slate-950 border-b border-white/10 px-4 py-3">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          className="flex flex-col gap-[5px] p-1"
        >
          <span className="block h-0.5 w-5 bg-white rounded" />
          <span className="block h-0.5 w-5 bg-white rounded" />
          <span className="block h-0.5 w-5 bg-white rounded" />
        </button>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-teal-400 leading-none">
            RIZZ Admin
          </p>
          <p className="text-sm font-semibold text-white leading-tight">Control Panel</p>
        </div>
      </header>

      {/* ── Mobile drawer backdrop ── */}
      {open && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        />
      )}

      {/* ── Mobile slide-over drawer ── */}
      <aside
        className={`lg:hidden fixed top-0 left-0 z-50 h-full w-72 flex flex-col bg-slate-950 shadow-2xl transition-transform duration-300 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-teal-400">RIZZ Admin</p>
            <h1 className="mt-0.5 text-base font-semibold text-white">Control Panel</h1>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
            className="text-white/60 hover:text-white text-xl leading-none"
          >
            ✕
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {nav.map((item, i) => {
            if ("href" in item) {
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    isActive(item.href)
                      ? "bg-white/15 text-white"
                      : "text-white/70 hover:bg-white/8 hover:text-white"
                  }`}
                >
                  <span className="text-base">{item.icon}</span>
                  {item.label}
                </Link>
              );
            }
            return <NavSection key={item.section} item={item} first={i === 0} onNavigate={() => setOpen(false)} isActive={isActive} />;
          })}
        </nav>

        <div className="border-t border-white/10 px-5 py-4">
          <p className="text-xs text-slate-500">RIZZ Leather · Chittagong</p>
          <a
            href="http://localhost:3000"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 block text-xs text-teal-400 hover:text-teal-300 transition"
          >
            View storefront →
          </a>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 text-xs text-slate-500 hover:text-rose-400 transition"
          >
            Log out
          </button>
        </div>
      </aside>

      {/* ── Desktop sidebar ── */}
      <aside className="hidden w-64 shrink-0 flex-col bg-slate-950 lg:sticky lg:top-0 lg:flex lg:h-screen">
        <NavContent
          onNavigate={() => {}}
          handleLogout={handleLogout}
          isActive={isActive}
        />
      </aside>
    </>
  );
}
