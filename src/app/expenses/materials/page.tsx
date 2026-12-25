"use client";

import Link from "next/link";
import { useState } from "react";
import { type Kit, WithSetup } from "@/components/expenses/frame";
import { MaterialForm } from "@/components/expenses/pickers";
import { Card, Empty, ErrorBox, Page, Pill, Skeleton, Table, Thumb, headPrimary, mini, small, td, tdn } from "@/components/expenses/ui";
import { ATTR, type Material, dayText, query, tk, useDebounced, useLoad } from "@/lib/expenses";

export default function MaterialsPage() {
  return <WithSetup title="Material Master List">{(kit) => <Materials {...kit} />}</WithSetup>;
}

function Materials({ setup, reload, can }: Kit) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [active, setActive] = useState("true");
  const { data, error, busy, reload: again } = useLoad<Material[]>(`/materials${query({ search: useDebounced(search), category_id: category, active: active === "all" ? "" : active })}`);
  const [form, setForm] = useState<Partial<Material> | null>(null);
  return (
    <Page wide title="Material Master List" sub="Each material once, with its code and picture. Purchases pick it from here."
      actions={can("add") && <button type="button" className={headPrimary} onClick={() => setForm({})}>+ New material</button>}>
      <Card flush>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-4">
          <input className={`${small} min-w-[220px] flex-1`} value={search} placeholder="Code, name, brand, striker number, buckle type …" aria-label="Search" onChange={(e) => setSearch(e.target.value)} />
          <select className={small} aria-label="Type" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All types</option>{setup.material_groups.map((g) => <optgroup key={g.id} label={g.name}><option value={g.id}>All {g.name}</option>{g.types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>)}</select>
          <select className={small} aria-label="Status" value={active} onChange={(e) => setActive(e.target.value)}><option value="true">Active</option><option value="false">Inactive</option><option value="all">All</option></select>
          <span className="text-xs text-slate-500">{data ? `${data.length} material${data.length === 1 ? "" : "s"}` : ""}{busy && data ? " · updating…" : ""}</span>
        </div>
        {error && <div className="p-5"><ErrorBox>{error}</ErrorBox></div>}
        {!data && !error && <div className="p-5"><Skeleton /></div>}
        {data && (
          <Table heads={["", "Code", "Material", "Type", "Colors", "Thickness / sizes", { label: "Last price", right: true }, { label: "Bought", right: true }, ""]} empty={data.length === 0 ? <Empty>No material matches.</Empty> : undefined}>
            {data.map((m) => (
              <tr key={m.id} className={`hover:bg-slate-50/70 ${m.active ? "" : "opacity-50"}`}>
                <td className={td}><Link href={`/expenses/materials/${m.id}`}><Thumb src={m.image} alt={m.name} size={44} /></Link></td>
                <td className={`${td} whitespace-nowrap font-mono text-xs font-semibold`}><Link className="text-teal-800 hover:underline" href={`/expenses/materials/${m.id}`}>{m.code}</Link></td>
                <td className={td}><Link className="font-semibold hover:underline" href={`/expenses/materials/${m.id}`}>{m.name}</Link>{m.brand && <span className="text-xs text-slate-500"> · {m.brand}</span>}{Object.entries(m.attributes ?? {}).map(([k, v]) => <span key={k} className="block text-xs text-slate-500">{ATTR[k] ?? k}: {v}</span>)}{!m.active && <Pill>Inactive</Pill>}</td>
                <td className={`${td} text-xs text-slate-600`}>{m.type_name}<span className="block text-slate-400">{m.group_name}</span></td>
                <td className={`${td} max-w-[200px] text-xs`}>{m.colors.join(", ") || "—"}</td>
                <td className={`${td} max-w-[180px] text-xs`}>{[...m.thicknesses, ...m.sizes].join(", ") || "—"}</td>
                <td className={tdn}>{m.last_price !== null ? <>{tk(m.last_price)}<span className="block text-xs text-slate-500">per {m.last_unit}, {dayText(m.last_purchase_on)}</span></> : <span className="text-xs text-slate-400">{m.unit}</span>}</td>
                <td className={`${tdn} text-xs text-slate-500`}>{m.used ? `${m.used}×` : "Never"}</td>
                <td className={`${td} text-right`}>{can("edit") && <button type="button" className={mini} onClick={() => setForm(m)}>Edit</button>}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {form && <MaterialForm setup={setup} reload={reload} initial={form} onClose={() => setForm(null)} onSaved={() => { setForm(null); void again(); }} />}
    </Page>
  );
}
