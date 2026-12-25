"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { type Kit, WithSetup } from "@/components/expenses/frame";
import { MaterialForm } from "@/components/expenses/pickers";
import { Card, ErrorBox, HistoryList, Page, Pill, SaveNotice, Skeleton, Stat, Table, Thumb, headBtn, small, td, tdn } from "@/components/expenses/ui";
import { ATTR, type Material, api, dayText, num, tk, useLoad, useSave, variantText } from "@/lib/expenses";

type Price = { id: string; expense_id: string; expense_no: string; date: string; supplier: string | null; color: string | null; thickness: string | null; size: string | null; qty: number; unit: string; unit_price: number; total: number };
type Full = Material & { prices: Price[]; last_prices: Price[]; bought: { unit: string; qty: number; total: number }[]; history: any[] };

export default function MaterialPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <WithSetup title="Material">{(kit) => <Detail id={id} {...kit} />}</WithSetup>;
}

function Detail({ id, setup, reload: refresh, can }: Kit & { id: string }) {
  const { data: m, error, reload } = useLoad<Full>(`/materials/${id}`);
  const [edit, setEdit] = useState(false);
  const [variant, setVariant] = useState("");
  const save = useSave();
  const router = useRouter();
  const back = { href: "/expenses/materials", label: "Material Master List" };
  if (error) return <Page title="Material" back={back}><ErrorBox>{error}</ErrorBox></Page>;
  if (!m) return <Page title="Material" back={back}><Skeleton rows={6} /></Page>;
  const variants = [...new Set(m.prices.map((p) => variantText(p) || "All"))];
  const shown = m.prices.filter((p) => !variant || (variantText(p) || "All") === variant);
  const unit = shown[0]?.unit;
  const line = [...shown].filter((p) => p.unit === unit).reverse().map((p) => ({ date: dayText(p.date), price: p.unit_price }));
  return (
    <Page title={<span className="flex items-center gap-3">{m.name}{!m.active && <Pill>Inactive</Pill>}</span>} sub={<span className="font-mono">{m.code}</span>} back={back}
      actions={can("edit") && <>
        <button type="button" className={headBtn} onClick={() => setEdit(true)}>Edit</button>
        <button type="button" className={headBtn} disabled={save.busy} onClick={() => save.run(async () => { await api(`/materials/${id}/active`, "PATCH", { active: !m.active }); await reload(); })}>{m.active ? "Make inactive" : "Make active"}</button>
        {m.used === 0 && <button type="button" className={headBtn} disabled={save.busy} onClick={() => save.run(async () => { await api(`/materials/${id}`, "DELETE"); router.push("/expenses/materials"); })}>Delete (never bought)</button>}
      </>}>
      <SaveNotice save={save} />
      <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
        <Card>
          <Thumb src={m.image} alt={m.name} size={256} />
          <dl className="mt-4 space-y-2 text-sm">
            {([["Type", `${m.group_name} › ${m.type_name}`], ["Unit", m.unit], ["Brand", m.brand], ...Object.entries(m.attributes ?? {}).map(([k, v]) => [ATTR[k] ?? k, v]), ["Colors", m.colors.join(", ")], ["Thickness", m.thicknesses.join(", ")], ["Sizes", m.sizes.join(", ")], ["Usual supplier", m.default_supplier?.name], ["Note", m.note]] as [string, string | null | undefined][]).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className="font-medium">{v}</dd></div>)}
          </dl>
        </Card>
        <div className="min-w-0 space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label="Last price" value={m.last_price !== null ? tk(m.last_price) : "—"} sub={m.last_price !== null ? `per ${m.last_unit}, ${dayText(m.last_purchase_on)}` : "Never bought"} />
            <Stat label="Times bought" value={m.used} />
            {m.bought.map((b) => <Stat key={b.unit} label="Bought in total" value={`${num(b.qty)} ${b.unit}`} sub={tk(b.total)} />)}
          </div>
          {line.length > 1 && (
            <Card title="Price over time" sub={`Per ${unit}`} right={variants.length > 1 && <select className={small} aria-label="Variant" value={variant} onChange={(e) => setVariant(e.target.value)}><option value="">All variants</option>{variants.map((v) => <option key={v}>{v}</option>)}</select>}>
              <div className="h-52"><ResponsiveContainer width="100%" height="100%"><LineChart data={line} margin={{ top: 6, right: 12, left: -10, bottom: 0 }}><CartesianGrid vertical={false} stroke="#e2e8f0" /><XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748b" }} tickLine={false} /><YAxis tick={{ fontSize: 11, fill: "#64748b" }} tickLine={false} axisLine={false} domain={["auto", "auto"]} width={52} /><Tooltip formatter={(v: any) => [tk(Number(v)), "Price"]} contentStyle={{ borderRadius: 12, fontSize: 12 }} /><Line dataKey="price" stroke="#b45309" strokeWidth={2} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></div>
            </Card>
          )}
          <Card title="Purchase price history" flush>
            {m.prices.length === 0 ? <p className="px-5 py-5 text-sm text-slate-500">Not bought yet. Its price appears here after the first purchase.</p> : (
              <Table heads={["Date", "Purchase", "Supplier", "Color / thickness", { label: "Quantity", right: true }, { label: "Unit price", right: true }, { label: "Total", right: true }]}>
                {shown.map((p) => <tr key={p.id}><td className={`${td} whitespace-nowrap text-xs`}>{dayText(p.date)}</td><td className={td}><Link className="font-mono text-xs font-semibold text-teal-800 hover:underline" href={`/expenses/entry/${p.expense_id}`}>{p.expense_no}</Link></td><td className={`${td} text-xs`}>{p.supplier ?? "—"}</td><td className={`${td} text-xs`}>{variantText(p) || "—"}</td><td className={tdn}>{num(p.qty)} {p.unit}</td><td className={`${tdn} font-semibold`}>{tk(p.unit_price)}</td><td className={tdn}>{tk(p.total)}</td></tr>)}
              </Table>
            )}
          </Card>
          <Card title="Change history"><HistoryList rows={m.history} /></Card>
        </div>
      </div>
      {edit && <MaterialForm setup={setup} reload={refresh} initial={m} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); void reload(); }} />}
    </Page>
  );
}
