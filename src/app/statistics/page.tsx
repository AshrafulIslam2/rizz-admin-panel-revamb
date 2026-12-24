"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  LineChart, Line, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import { CLIENT_API_BASE } from "@/lib/api-base";

const API = CLIENT_API_BASE;

// ── Types (mirror src/stats/sales-stats.ts) ─────────────────────────────────

type Money = { revenue: number; cost: number; profit: number; revenue_without_cost: number; units: number; margin: number };
type Product = {
  id: string; name: string; slug: string; sku: string | null; image: string | null;
  units: number; online_units: number; shop_units: number; revenue: number; profit: number; revenue_without_cost: number;
};
type Period = Money & { orders_placed: number; online_revenue?: number; shop_revenue?: number };
type Person = { name: string; phone: string; channel: string; purchases: number; total_spend: number; cancelled: number; fake: number; last_purchase: string | null };
type Stats = {
  channel: "all" | "online" | "shop";
  summary: Money & {
    sales_count: number;
    online: Money & { delivered: number; delivery_fees: number; refunds: number };
    shop: Money & { sales: number; refunds: number };
    orders: { placed: number; open: number; cancelled: number; fake: number; returned: number };
  };
  products: Product[];
  monthly: (Period & { month: string })[];
  yearly: (Period & { year: string })[];
  customers: { top_spend: Person[]; top_purchases: Person[]; most_cancelled: Person[] };
  stock: { units: number; available: number; selling_value: number; production_value: number; missing_cost_units: number; out_of_stock_variants: number; low_stock_variants: number; products: number };
};

// ── Helpers ─────────────────────────────────────────────────────────────────

const fmt = (n: number) => `৳${Math.round(n || 0).toLocaleString("en-US")}`;
const fmtN = (n: number) => (n || 0).toLocaleString("en-US");
const pct = (n: number) => `${(n || 0).toFixed(1)}%`;

/** Today in Dhaka as YYYY-MM-DD, shifted by `days`. */
function dhakaDate(days = 0): string {
  return new Date(Date.now() + 6 * 3600_000 + days * 86_400_000).toISOString().slice(0, 10);
}
const PRESETS: { label: string; range: () => [string, string] }[] = [
  { label: "Today", range: () => [dhakaDate(), dhakaDate()] },
  { label: "Yesterday", range: () => [dhakaDate(-1), dhakaDate(-1)] },
  { label: "Last 7 days", range: () => [dhakaDate(-6), dhakaDate()] },
  { label: "This month", range: () => [`${dhakaDate().slice(0, 8)}01`, dhakaDate()] },
  { label: "Last 30 days", range: () => [dhakaDate(-29), dhakaDate()] },
  { label: "This year", range: () => [`${dhakaDate().slice(0, 4)}-01-01`, dhakaDate()] },
  { label: "All time", range: () => ["", ""] },
];

function Card({ label, value, sub, tone = "plain" }: { label: string; value: string; sub?: string; tone?: "plain" | "good" | "bad" | "warn" }) {
  const cls = { plain: "border-slate-200 bg-white text-slate-900", good: "border-teal-200 bg-teal-50 text-teal-800", bad: "border-rose-200 bg-rose-50 text-rose-700", warn: "border-amber-200 bg-amber-50 text-amber-800" }[tone];
  return (
    <div className={`rounded-2xl border p-4 ${cls}`}>
      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">{label}</p>
      <p className="mt-1.5 text-2xl font-bold">{value}</p>
      {sub && <p className="mt-1 text-[11px] text-slate-500">{sub}</p>}
    </div>
  );
}

function Head({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-base font-bold text-slate-900">{title}</h2>
        {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
      </div>
      {right}
    </div>
  );
}

function Tip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-slate-700">{label}</p>
      {payload.map((p: any) => (
        <p key={p.name} style={{ color: p.color }} className="flex justify-between gap-4">
          <span>{p.name}</span><span className="font-semibold">{p.name === "Pairs" || p.name === "Orders placed" ? fmtN(p.value) : fmt(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

function Img({ src, alt, size = "h-10 w-10" }: { src: string | null; alt: string; size?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt={alt} loading="lazy" className={`${size} shrink-0 rounded-lg border border-slate-200 object-cover`} />
    : <div className={`${size} flex shrink-0 items-center justify-center rounded-lg border border-dashed border-rose-300 text-[8px] text-rose-500`}>no photo</div>;
}

// ── Page ────────────────────────────────────────────────────────────────────

/**
 * Sales and profit for the website, the shop, or both.
 * Sales are dated when they were earned (delivery / POS sale), in Dhaka time.
 */
export default function StatisticsPage() {
  const [data, setData] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preset, setPreset] = useState("This month");
  const [[from, to], setRange] = useState<[string, string]>(PRESETS[3].range());
  const [channel, setChannel] = useState<"all" | "online" | "shop">("all");
  const [view, setView] = useState<"monthly" | "yearly">("monthly");
  const [productSort, setProductSort] = useState<"units" | "revenue" | "profit">("units");
  const [peopleTab, setPeopleTab] = useState<"top_spend" | "top_purchases" | "most_cancelled">("top_spend");

  useEffect(() => {
    let live = true;
    setLoading(true); setError(null);
    const p = new URLSearchParams({ channel });
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    fetch(`${API}/stats?${p}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Server returned ${r.status}`))))
      .then((d) => { if (live) setData(d); })
      .catch((e) => { if (live) setError(e.message); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [from, to, channel]);

  const products = useMemo(
    () => (data ? [...data.products].sort((a, b) => (b[productSort] as number) - (a[productSort] as number)) : []),
    [data, productSort],
  );
  const chart: (Period & { name: string })[] =
    (view === "monthly"
      ? data?.monthly.map(({ month, ...m }) => ({ ...m, name: month }))
      : data?.yearly.map(({ year, ...y }) => ({ ...y, name: year }))) ?? [];

  const s = data?.summary;
  const chip = (on: boolean) => `rounded-full border px-4 py-1.5 text-xs font-semibold transition ${on ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-400"}`;
  const rangeText = from ? (from === to ? from : `${from} → ${to}`) : "All time";

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1400px] space-y-7">
        <header className="rounded-2xl bg-slate-950 px-6 py-5 text-white">
          <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-teal-400">RIZZ Leather</p>
          <h1 className="mt-1 text-2xl font-semibold">Statistics</h1>
          <p className="mt-1 text-sm text-slate-400">Sales and profit for the website and the shop. Delivery charges and refunds are not counted as sales.</p>
        </header>

        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap gap-2">
            {([["all", "Online + Shop"], ["online", "Website only"], ["shop", "Shop (POS) only"]] as const).map(([k, t]) => (
              <button key={k} onClick={() => setChannel(k)} className={chip(channel === k)}>{t}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button key={p.label} onClick={() => { setPreset(p.label); setRange(p.range()); }} className={chip(preset === p.label)}>{p.label}</button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Custom</span>
            <input type="date" value={from} onChange={(e) => { setRange([e.target.value, to || e.target.value]); setPreset("Custom"); }} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <span className="text-slate-400">→</span>
            <input type="date" value={to} onChange={(e) => { setRange([from || e.target.value, e.target.value]); setPreset("Custom"); }} className="rounded-xl border border-slate-200 px-3 py-2 text-sm" />
            <span className="text-xs text-slate-400">Bangladesh time</span>
          </div>
        </div>

        {error && <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}
        {loading && !data && <div className="h-96 animate-pulse rounded-2xl bg-slate-100" />}

        {s && data && (
          <div className={loading ? "opacity-60 transition" : "transition"}>
            {/* ── Money ── */}
            <section className="space-y-3">
              <Head title="Sales & profit" sub={`${rangeText} · dated by delivery (website) and sale (shop)`} />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Card label="Sales" value={fmt(s.revenue)} sub={`${fmtN(s.sales_count)} sales · ${fmtN(s.units)} pairs`} tone="good" />
                <Card label="Profit" value={fmt(s.profit)} sub={`Margin ${pct(s.margin)} on sales with a known cost`} tone={s.profit >= 0 ? "good" : "bad"} />
                <Card label="Production cost" value={fmt(s.cost)} sub="Of what was sold" />
                <Card label="Sales without a cost" value={fmt(s.revenue_without_cost)} tone={s.revenue_without_cost > 0 ? "warn" : "plain"}
                  sub={s.revenue_without_cost > 0 ? "Not in profit — set production prices" : "Every sale has a cost"} />
              </div>
              {channel === "all" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm">
                    <p className="font-semibold text-slate-900">Website</p>
                    <p className="mt-1 text-slate-600">{fmt(s.online.revenue)} sales · {fmt(s.online.profit)} profit · {fmtN(s.online.delivered)} delivered orders</p>
                    <p className="text-xs text-slate-400">Delivery charges collected {fmt(s.online.delivery_fees)} (not counted) · refunds {fmt(s.online.refunds)}</p>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm">
                    <p className="font-semibold text-slate-900">Shop (POS)</p>
                    <p className="mt-1 text-slate-600">{fmt(s.shop.revenue)} sales · {fmt(s.shop.profit)} profit · {fmtN(s.shop.sales)} sales</p>
                    <p className="text-xs text-slate-400">Refunds {fmt(s.shop.refunds)} taken off</p>
                  </div>
                </div>
              )}
              {channel === "online" && (
                <p className="text-xs text-slate-500">Delivery charges collected {fmt(s.online.delivery_fees)} are not counted as sales · refunds {fmt(s.online.refunds)} taken off.</p>
              )}
            </section>

            {/* ── Website orders ── */}
            {channel !== "shop" && (
              <section className="mt-7 space-y-3">
                <Head title="Website orders placed" sub={`${rangeText} · by the day the customer ordered`} right={<Link href="/orders" className="text-xs font-semibold text-teal-700 hover:underline">Open orders →</Link>} />
                <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  <Card label="Placed" value={fmtN(s.orders.placed)} sub="Real orders" />
                  <Card label="Still open" value={fmtN(s.orders.open)} sub="Not delivered yet" tone={s.orders.open ? "warn" : "plain"} />
                  <Card label="Cancelled" value={fmtN(s.orders.cancelled)} tone={s.orders.cancelled ? "bad" : "plain"} />
                  <Card label="Returned / refunded" value={fmtN(s.orders.returned)} />
                  <Card label="Fake / duplicate" value={fmtN(s.orders.fake)} tone={s.orders.fake ? "bad" : "plain"} sub="Not counted as orders" />
                </div>
              </section>
            )}

            {/* ── Best sellers with photos ── */}
            <section className="mt-7">
              <Head title="Best-selling products" sub={`${rangeText} · ${channel === "all" ? "website + shop" : channel === "online" ? "website" : "shop"}`}
                right={
                  <div className="flex gap-2">
                    {([["units", "Most pairs"], ["revenue", "Most sales"], ["profit", "Most profit"]] as const).map(([k, t]) => (
                      <button key={k} onClick={() => setProductSort(k)} className={chip(productSort === k)}>{t}</button>
                    ))}
                  </div>
                } />
              {products.length === 0 ? (
                <p className="rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-400">No sales in this period.</p>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    {products.slice(0, 5).map((p, i) => (
                      <Link key={p.id} href={`/products/${p.id}`} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:shadow-md">
                        <div className="relative aspect-square bg-slate-100">
                          {p.image
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img src={p.image} alt={p.name} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />
                            : <div className="flex h-full items-center justify-center text-xs text-rose-500">No photo</div>}
                          <span className="absolute left-2 top-2 rounded-full bg-slate-900/85 px-2 py-0.5 text-xs font-bold text-white">#{i + 1}</span>
                        </div>
                        <div className="p-3">
                          <p className="truncate text-sm font-semibold text-slate-900">{p.name}</p>
                          <p className="text-xs text-slate-500">{fmtN(p.units)} pairs · {fmt(p.revenue)}</p>
                          <p className={`text-xs font-semibold ${p.profit >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
                            Profit {fmt(p.profit)}{p.revenue_without_cost > 0 && <span className="font-normal text-amber-700"> · some cost missing</span>}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                  <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                    <table className="w-full text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                        <tr>{["#", "Product", "Pairs", "Website / Shop", "Sales", "Profit", "No cost"].map((h) => <th key={h} className="px-4 py-3 text-left">{h}</th>)}</tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {products.slice(0, 30).map((p, i) => (
                          <tr key={p.id} className="hover:bg-slate-50">
                            <td className="px-4 py-2 text-xs text-slate-400">{i + 1}</td>
                            <td className="px-4 py-2">
                              <Link href={`/products/${p.id}`} className="flex items-center gap-3 hover:underline">
                                <Img src={p.image} alt={p.name} />
                                <span><span className="block font-medium text-slate-900">{p.name}</span><span className="text-[11px] text-slate-400">{p.sku}</span></span>
                              </Link>
                            </td>
                            <td className="px-4 py-2 font-semibold tabular-nums">{fmtN(p.units)}</td>
                            <td className="px-4 py-2 text-xs tabular-nums text-slate-500">{p.online_units} / {p.shop_units}</td>
                            <td className="px-4 py-2 tabular-nums text-teal-700">{fmt(p.revenue)}</td>
                            <td className={`px-4 py-2 font-semibold tabular-nums ${p.profit >= 0 ? "text-emerald-700" : "text-rose-600"}`}>{fmt(p.profit)}</td>
                            <td className="px-4 py-2 text-xs tabular-nums text-amber-700">{p.revenue_without_cost > 0 ? fmt(p.revenue_without_cost) : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>

            {/* ── Trend ── */}
            <section className="mt-7">
              <Head title="Trend" sub={`${rangeText} · Bangladesh time`} right={
                <div className="flex gap-2">
                  {(["monthly", "yearly"] as const).map((v) => <button key={v} onClick={() => setView(v)} className={chip(view === v)}>{v === "monthly" ? "Monthly" : "Yearly"}</button>)}
                </div>
              } />
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="mb-3 text-sm font-semibold text-slate-700">Sales vs profit</p>
                  <ResponsiveContainer width="100%" height={260}>
                    <LineChart data={chart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `৳${(v / 1000).toFixed(0)}k`} />
                      <Tooltip content={<Tip />} /><Legend />
                      <Line type="monotone" name="Sales" dataKey="revenue" stroke="#0d9488" strokeWidth={2} dot={false} />
                      <Line type="monotone" name="Profit" dataKey="profit" stroke="#f59e0b" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <p className="mb-3 text-sm font-semibold text-slate-700">{channel === "all" ? "Website vs shop sales" : "Pairs sold"}</p>
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={chart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip content={<Tip />} /><Legend />
                      {channel === "all" && view === "monthly" ? (
                        <>
                          <Bar name="Website" dataKey="online_revenue" stackId="a" fill="#0d9488" />
                          <Bar name="Shop" dataKey="shop_revenue" stackId="a" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                        </>
                      ) : (
                        <Bar name="Pairs" dataKey="units" fill="#0d9488" radius={[4, 4, 0, 0]} />
                      )}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                    <tr>{[view === "monthly" ? "Month" : "Year", "Orders placed", "Pairs", "Sales", "Cost", "Profit", "Margin", "No cost"].map((h) => <th key={h} className="px-4 py-3 text-left">{h}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {chart.length === 0 && <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-400">No data.</td></tr>}
                    {[...chart].reverse().map((r) => (
                      <tr key={r.name}>
                        <td className="px-4 py-2 font-medium">{r.name}</td>
                        <td className="px-4 py-2 tabular-nums">{fmtN(r.orders_placed)}</td>
                        <td className="px-4 py-2 tabular-nums">{fmtN(r.units)}</td>
                        <td className="px-4 py-2 font-semibold tabular-nums text-teal-700">{fmt(r.revenue)}</td>
                        <td className="px-4 py-2 tabular-nums text-slate-600">{fmt(r.cost)}</td>
                        <td className={`px-4 py-2 font-semibold tabular-nums ${r.profit >= 0 ? "text-emerald-700" : "text-rose-600"}`}>{fmt(r.profit)}</td>
                        <td className="px-4 py-2 tabular-nums text-slate-500">{pct(r.margin)}</td>
                        <td className="px-4 py-2 tabular-nums text-amber-700">{r.revenue_without_cost > 0 ? fmt(r.revenue_without_cost) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* ── Customers & stock (same rules as their own pages) ── */}
            <section className="mt-7 grid gap-4 lg:grid-cols-[1fr_380px]">
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <Head title="Customers" sub="All time · website + shop, matched by phone" right={<Link href="/customers-crm" className="text-xs font-semibold text-teal-700 hover:underline">Customers CRM →</Link>} />
                <div className="mb-3 flex flex-wrap gap-2">
                  {([["top_spend", "Highest spend"], ["top_purchases", "Most purchases"], ["most_cancelled", "Most cancelled / fake"]] as const).map(([k, t]) => (
                    <button key={k} onClick={() => setPeopleTab(k)} className={chip(peopleTab === k)}>{t}</button>
                  ))}
                </div>
                <table className="w-full text-sm">
                  <tbody className="divide-y divide-slate-100">
                    {data.customers[peopleTab].length === 0 && <tr><td className="py-6 text-center text-slate-400">No customers yet.</td></tr>}
                    {data.customers[peopleTab].map((c, i) => (
                      <tr key={c.phone}>
                        <td className="w-6 py-2 text-xs text-slate-400">{i + 1}</td>
                        <td className="py-2"><p className="font-medium text-slate-900">{c.name}</p><p className="text-[11px] text-slate-500">{c.phone} · {c.channel}</p></td>
                        <td className="py-2 text-right text-xs text-slate-500">{c.purchases} purchase{c.purchases === 1 ? "" : "s"}</td>
                        <td className="py-2 text-right font-semibold tabular-nums">
                          {peopleTab === "most_cancelled" ? <span className="text-rose-600">{c.cancelled} cancelled · {c.fake} fake</span> : fmt(c.total_spend)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <Head title="Stock right now" sub="Not affected by the dates" right={<Link href="/inventory" className="text-xs font-semibold text-teal-700 hover:underline">Inventory →</Link>} />
                <dl className="space-y-2 text-sm">
                  {[
                    ["Pairs on the shelf", fmtN(data.stock.units)],
                    ["Available to sell", fmtN(data.stock.available)],
                    ["Selling value", fmt(data.stock.selling_value)],
                    ["Production value", fmt(data.stock.production_value)],
                    ["Pairs with no cost set", fmtN(data.stock.missing_cost_units)],
                    ["Variants below 5 pairs", fmtN(data.stock.low_stock_variants)],
                    ["Variants out of stock", fmtN(data.stock.out_of_stock_variants)],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between border-b border-slate-50 pb-1.5"><dt className="text-slate-500">{k}</dt><dd className="font-semibold tabular-nums text-slate-900">{v}</dd></div>
                  ))}
                </dl>
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
