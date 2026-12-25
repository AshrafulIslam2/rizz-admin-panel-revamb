"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { type History, type Match, type useSave, dayText, timeText, tk } from "@/lib/expenses";

export const field = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-50 disabled:text-slate-400";
export const small = "rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-100 disabled:bg-slate-50";
export const btn = "inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";
export const primary = "inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-600 disabled:cursor-not-allowed disabled:opacity-50";
export const danger = "inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50";
export const mini = "whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50";

// ── Page frame ──────────────────────────────────────────────────────────────

export function Page({ title, sub, actions, back, wide, children }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; back?: { href: string; label: string }; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`min-h-screen bg-slate-50 px-4 py-6 sm:px-6 ${wide ? "lg:px-5" : "lg:px-8"} print:bg-white print:p-0`}>
      <div className={`mx-auto space-y-5 ${wide ? "max-w-[1500px]" : "max-w-7xl"} print:max-w-none print:space-y-0`}>
        <header className="rounded-2xl bg-slate-950 px-6 py-5 text-white print:hidden">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              {back ? <Link href={back.href} className="text-xs font-semibold text-teal-400 hover:underline">← {back.label}</Link>
                : <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-teal-400">Expense Management</p>}
              <h1 className="mt-1 text-2xl font-semibold">{title}</h1>
              {sub && <div className="mt-1 text-sm text-slate-400">{sub}</div>}
            </div>
            {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
export const headBtn = "inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-white/20 disabled:opacity-50";
export const headPrimary = "inline-flex items-center gap-1.5 rounded-xl bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-teal-400 disabled:opacity-50";

export function Card({ title, sub, right, children, className = "", flush }: { title?: ReactNode; sub?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={`rounded-2xl border border-slate-200 bg-white ${flush ? "overflow-hidden" : "p-5"} ${className}`}>
      {(title || right) && (
        <div className={`flex flex-wrap items-start justify-between gap-3 ${flush ? "border-b border-slate-100 px-5 py-4" : "mb-4"}`}>
          <div>{title && <h2 className="text-sm font-bold text-slate-900">{title}</h2>}{sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}</div>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export type Tone = "plain" | "good" | "bad" | "warn" | "dark";
export function Stat({ label, value, sub, tone = "plain", href }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Tone; href?: string }) {
  const cls = { plain: "border-slate-200 bg-white text-slate-900", good: "border-teal-200 bg-teal-50 text-teal-900", bad: "border-rose-200 bg-rose-50 text-rose-800", warn: "border-amber-200 bg-amber-50 text-amber-900", dark: "border-slate-900 bg-slate-900 text-white" }[tone];
  const body = (
    <>
      <p className={`text-[11px] font-semibold ${tone === "dark" ? "text-slate-400" : "text-slate-500"}`}>{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums">{value}</p>
      {sub && <p className={`mt-0.5 text-[11px] ${tone === "dark" ? "text-slate-400" : "text-slate-500"}`}>{sub}</p>}
    </>
  );
  const box = `block rounded-2xl border px-4 py-3 ${cls}`;
  return href ? <Link href={href} className={`${box} transition hover:border-slate-400`}>{body}</Link> : <div className={box}>{body}</div>;
}

// ── Small pieces ────────────────────────────────────────────────────────────

const PILL: Record<string, string> = {
  green: "border-emerald-200 bg-emerald-50 text-emerald-700", amber: "border-amber-200 bg-amber-50 text-amber-800", red: "border-rose-200 bg-rose-50 text-rose-700",
  gray: "border-slate-200 bg-slate-100 text-slate-500", blue: "border-sky-200 bg-sky-50 text-sky-700",
};
export const Pill = ({ tone = "gray", children, title }: { tone?: keyof typeof PILL; children: ReactNode; title?: string }) => (
  <span title={title} className={`inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${PILL[tone]}`}>{children}</span>
);
export function StatusPill({ e }: { e: { status?: string; approval?: string; pay_status: string; void_reason?: string | null } }) {
  if (e.status === "void") return <Pill tone="gray" title={e.void_reason ?? undefined}>Cancelled</Pill>;
  if (e.approval === "pending") return <Pill tone="blue">Needs approval</Pill>;
  return e.pay_status === "paid" ? <Pill tone="green">Paid</Pill> : e.pay_status === "partial" ? <Pill tone="amber">Partial Paid</Pill> : <Pill tone="red">Due</Pill>;
}
export const PlaceTag = ({ type, name }: { type: string; name?: string | null }) => (
  <span className="whitespace-nowrap text-xs text-slate-600"><span className={`mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle ${type === "factory" ? "bg-amber-600" : type === "showroom" ? "bg-teal-600" : "bg-slate-400"}`} />{name ?? (type === "factory" ? "Factory" : type === "showroom" ? "Showroom" : "Other")}</span>
);

export function Field({ label, hint, required, children, className = "" }: { label: string; hint?: ReactNode; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-semibold text-slate-600">{label}{required && <span className="text-rose-500"> *</span>}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-slate-500">{hint}</span>}
    </label>
  );
}

/** Like Field, for things made of several buttons (a label around them would press the first one). */
export function Group({ label, hint, required, children, className = "" }: { label: string; hint?: ReactNode; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <div className={className} role="group" aria-label={label}>
      <span className="mb-1 block text-xs font-semibold text-slate-600">{label}{required && <span className="text-rose-500"> *</span>}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-slate-500">{hint}</span>}
    </div>
  );
}

/** Digits and one dot only; keeps what is typed as text so "12." does not jump. */
export function NumInput({ value, onChange, placeholder, className = field, disabled, autoFocus, label }: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string; disabled?: boolean; autoFocus?: boolean; label?: string }) {
  return (
    <input className={`${className} tabular-nums`} inputMode="decimal" value={value} placeholder={placeholder} disabled={disabled} autoFocus={autoFocus} aria-label={label}
      onChange={(e) => { const t = e.target.value.replace(/[^\d.]/g, ""); const i = t.indexOf("."); onChange(i < 0 ? t : t.slice(0, i + 1) + t.slice(i + 1).replace(/\./g, "")); }}
      onWheel={(e) => (e.target as HTMLElement).blur()} />
  );
}

export function Check({ checked, onChange, children, disabled }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; disabled?: boolean }) {
  return (
    <label className={`inline-flex items-center gap-2 text-sm text-slate-700 ${disabled ? "opacity-50" : "cursor-pointer"}`}>
      <input type="checkbox" className="h-4 w-4 accent-teal-700" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />{children}
    </label>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { key: T; label: ReactNode }[] }) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white p-1" role="tablist">
      {items.map((t) => (
        <button key={t.key} type="button" role="tab" aria-selected={value === t.key} onClick={() => onChange(t.key)}
          className={`whitespace-nowrap rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${value === t.key ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}>{t.label}</button>
      ))}
    </div>
  );
}

export const Skeleton = ({ rows = 5 }: { rows?: number }) => (
  <div className="space-y-2" aria-busy>{Array.from({ length: rows }, (_, i) => <div key={i} className="h-11 animate-pulse rounded-xl bg-slate-200/60" />)}</div>
);
export const Empty = ({ children, action }: { children: ReactNode; action?: ReactNode }) => (
  <div className="px-5 py-10 text-center text-sm text-slate-500"><p>{children}</p>{action && <div className="mt-3">{action}</div>}</div>
);
export const ErrorBox = ({ children }: { children: ReactNode }) => <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{children}</p>;
export const OkBox = ({ children }: { children: ReactNode }) => <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{children}</p>;

/** Errors of a save, and the "already entered" question with its matches. */
export function SaveNotice({ save }: { save: ReturnType<typeof useSave> }) {
  if (save.error) return <ErrorBox>{save.error}</ErrorBox>;
  if (!save.dup) return null;
  const { message, matches, again } = save.dup;
  const href = (m: Match) => (m.type === "entry" ? `/expenses/entry/${m.id}` : m.type === "supplier" ? `/expenses/suppliers/${m.id}` : m.type === "employee" ? `/expenses/employees/${m.id}` : m.type === "material" ? `/expenses/materials/${m.id}` : null);
  return (
    <div role="alert" className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      <p className="font-semibold">Is this the same one? <span className="font-normal">{message}</span></p>
      {matches.some((m) => href(m)) && (
        <ul className="space-y-1">{matches.map((m) => { const h = href(m); return h ? <li key={m.id}><Link target="_blank" href={h} className="font-semibold underline">{m.no ?? m.name}</Link>{m.no && m.name ? ` ${m.name}` : ""}{m.amount !== undefined ? ` · ${tk(m.amount)}` : ""}{m.date ? ` · ${dayText(m.date)}` : ""}</li> : null; })}</ul>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={save.busy} onClick={again} className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500">No, it is different — save it</button>
        <button type="button" onClick={save.clear} className={mini}>Do not save</button>
      </div>
    </div>
  );
}

export function Pager({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (p: number) => void }) {
  if (pages <= 1) return <p className="px-5 py-3 text-xs text-slate-500">{total} {total === 1 ? "row" : "rows"}</p>;
  return (
    <div className="flex items-center justify-between gap-3 px-5 py-3 text-xs text-slate-500">
      <span>{total} rows · page {page} of {pages}</span>
      <span className="flex gap-2">
        <button type="button" className={mini} disabled={page <= 1} onClick={() => onPage(page - 1)}>← Newer</button>
        <button type="button" className={mini} disabled={page >= pages} onClick={() => onPage(page + 1)}>Older →</button>
      </span>
    </div>
  );
}

export function HistoryList({ rows }: { rows: History[] }) {
  if (!rows.length) return <p className="text-sm text-slate-400">Nothing yet.</p>;
  return (
    <ol className="space-y-3">
      {rows.map((h) => (
        <li key={h.id} className="border-l-2 border-slate-200 pl-3 text-sm">
          <p className="text-slate-800">{h.summary}</p>
          <p className="text-[11px] text-slate-500">{h.action.replace(/_/g, " ")} · {h.by} · {timeText(h.created_at)}</p>
        </li>
      ))}
    </ol>
  );
}

export function Thumb({ src, alt = "", size = 40 }: { src: string | null | undefined; alt?: string; size?: number }) {
  const style = { width: size, height: size };
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt={alt} style={style} loading="lazy" className="shrink-0 rounded-lg border border-slate-200 bg-white object-cover" />
    : <span style={style} aria-hidden className="grid shrink-0 place-items-center rounded-lg border border-dashed border-slate-300 bg-slate-50 text-[10px] text-slate-400">—</span>;
}

// ── Window over the page ────────────────────────────────────────────────────

/** Open windows, the last one on top: Escape closes only that one. */
const stack: object[] = [];

export function Modal({ title, sub, onClose, children, width = "max-w-xl" }: { title: ReactNode; sub?: ReactNode; onClose: () => void; children: ReactNode; width?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
    const me = {};
    stack.push(me);
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && stack[stack.length - 1] === me) close.current(); };
    document.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", esc); stack.splice(stack.indexOf(me), 1); if (!stack.length) document.body.style.overflow = ""; };
  }, []);
  useEffect(() => { if (mounted) box.current?.focus(); }, [mounted]);
  if (!mounted) return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] overflow-y-auto bg-slate-950/50 p-3 sm:p-6 print:hidden" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" className={`mx-auto w-full ${width} rounded-2xl bg-white shadow-2xl outline-none`}>
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div><h2 className="text-base font-bold text-slate-900">{title}</h2>{sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}</div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg px-2 py-1 text-lg leading-none text-slate-400 hover:bg-slate-100 hover:text-slate-700">✕</button>
        </div>
        <div className="space-y-4 p-5">{children}</div>
      </div>
    </div>, document.body);
}

/** "More" menu. Drawn on top of the page, so a scrolling table cannot cut it off. */
export function Menu({ items, label = "More" }: { items: ({ label: string; onClick?: () => void; href?: string; target?: string; danger?: boolean } | null | false)[]; label?: string }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!at) return;
    const off = (e: Event) => { if (!panel.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setAt(null); };
    const opened = Date.now();
    const gone = () => { if (Date.now() - opened > 250) setAt(null); };
    document.addEventListener("mousedown", off); window.addEventListener("scroll", gone, true); window.addEventListener("resize", gone);
    return () => { document.removeEventListener("mousedown", off); window.removeEventListener("scroll", gone, true); window.removeEventListener("resize", gone); };
  }, [at]);
  useLayoutEffect(() => {
    const p = panel.current; if (!at || !p) return;
    const r = p.getBoundingClientRect();
    if (r.bottom > window.innerHeight - 8) p.style.top = `${Math.max(8, at.y - r.height - 34)}px`;
    if (r.left < 8) p.style.left = "8px";
  }, [at]);
  const list = items.filter(Boolean) as { label: string; onClick?: () => void; href?: string; target?: string; danger?: boolean }[];
  if (!list.length) return null;
  const cls = (d?: boolean) => `block w-full whitespace-nowrap px-4 py-2 text-left text-sm hover:bg-slate-100 ${d ? "text-rose-700" : "text-slate-700"}`;
  return (
    <>
      <button ref={button} type="button" className={mini} aria-haspopup="menu" aria-expanded={!!at}
        onClick={() => { const r = button.current!.getBoundingClientRect(); setAt(at ? null : { x: r.right, y: r.bottom + 4 }); }}>{label} ▾</button>
      {at && createPortal(
        <div ref={panel} role="menu" style={{ position: "fixed", top: at.y, left: Math.max(8, at.x - 190), width: 190 }} className="z-[70] rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
          {list.map((i) => (i.href ? <Link key={i.label} role="menuitem" href={i.href} target={i.target} onClick={() => setAt(null)} className={cls(i.danger)}>{i.label}</Link>
            : <button key={i.label} role="menuitem" type="button" onClick={() => { setAt(null); i.onClick?.(); }} className={cls(i.danger)}>{i.label}</button>))}
        </div>, document.body)}
    </>
  );
}

// ── Table ───────────────────────────────────────────────────────────────────

/** The last column (buttons) stays in sight while a wide table is scrolled sideways. */
const PIN = "sm:[&_tr>*:last-child]:sticky sm:[&_tr>*:last-child]:right-0 [&_tbody_tr>*:last-child]:bg-white [&_tbody_tr:hover>*:last-child]:bg-slate-50 [&_thead_tr>*:last-child]:bg-slate-50 sm:[&_tbody_tr>*:last-child]:shadow-[-8px_0_8px_-8px_rgba(15,23,42,.18)]";

export function Table({ heads, children, empty, tight }: { heads: (string | { label: string; right?: boolean })[]; children: ReactNode; empty?: ReactNode; tight?: boolean }) {
  const last = heads[heads.length - 1];
  return (
    <div className="overflow-x-auto">
      <table className={`w-full ${tight ? "text-[13px] [&_td]:px-2 [&_th]:px-2" : "text-sm"} ${last === "" ? PIN : ""}`}>
        <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
          <tr>{heads.map((h, i) => { const c = typeof h === "string" ? { label: h, right: false } : h; return <th key={i} className={`whitespace-nowrap px-4 py-2.5 ${c.right ? "text-right" : "text-left"}`}>{c.label}</th>; })}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
      {empty}
    </div>
  );
}
export const td = "px-4 py-2.5 align-top";
export const tdn = "whitespace-nowrap px-4 py-2.5 text-right align-top tabular-nums";
