"use client";

import Link from "next/link";
import { useState } from "react";
import { type Kit, WithSetup } from "@/components/expenses/frame";
import { MACHINE_STATUS, MachineEdit } from "@/components/expenses/machine-edit";
import { Card, Empty, ErrorBox, Menu, Page, Pill, PlaceTag, Skeleton, Stat, Table, Tabs, Thumb, headBtn, headPrimary, small, td, tdn } from "@/components/expenses/ui";
import { dayText, query, tk, useDebounced, useLoad } from "@/lib/expenses";

export default function MachinesPage() {
  return <WithSetup title="Machine & Asset Management">{(kit) => <Machines {...kit} />}</WithSetup>;
}

function Machines({ setup, reload: refresh, can }: Kit) {
  const [tab, setTab] = useState<"owned" | "rented">("owned");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const { data: d, error, reload } = useLoad<any>(`/machines${query({ search: useDebounced(search), status })}`);
  const [add, setAdd] = useState<null | "owned" | "rented">(null);
  const rows = (d?.rows ?? []).filter((m: any) => m.ownership === tab);
  return (
    <Page wide title="Machine & Asset Management" sub="Buying a machine is an investment (capital expenditure). Rent and repairs are running costs."
      actions={<><Link className={headBtn} href="/expenses/reports?type=machine&preset=this_year">Report</Link>{can("add") && <><button type="button" className={headBtn} onClick={() => setAdd("rented")}>+ Rented machine</button><button type="button" className={headBtn} onClick={() => setAdd("owned")}>+ Already owned</button><Link className={headPrimary} href="/expenses/machines/new">+ Buy a machine</Link></>}</>}>
      {error && <ErrorBox>{error}</ErrorBox>}
      {d && <div className="grid grid-cols-2 gap-3 lg:grid-cols-5"><Stat label="Machines owned" value={d.totals.count} /><Stat label="Total investment" value={tk(d.totals.invested)} /><Stat label="Due on machines" tone={d.totals.due > 0 ? "bad" : "plain"} value={tk(d.totals.due)} /><Stat label="Rent so far" value={tk(d.totals.rent)} sub={`${d.totals.rented} rented`} /><Stat label="Repairs so far" value={tk(d.totals.repair)} /></div>}
      <Tabs value={tab} onChange={setTab} items={[{ key: "owned", label: "Asset list" }, { key: "rented", label: "Rented machines" }]} />
      <Card flush>
        <div className="flex flex-wrap gap-2 border-b border-slate-100 px-5 py-4"><input className={`${small} min-w-[220px] flex-1`} value={search} placeholder="Name, code, brand, serial, owner" aria-label="Search" onChange={(e) => setSearch(e.target.value)} /><select className={small} aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All</option>{Object.entries(MACHINE_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        {!d && !error && <div className="p-5"><Skeleton /></div>}
        {d && (
          <Table heads={tab === "owned" ? ["", "Machine", "Brand / model", "Location", "Bought", { label: "Quantity", right: true }, { label: "Total cost", right: true }, { label: "Paid", right: true }, { label: "Due", right: true }, { label: "Repairs", right: true }, "Status", ""] : ["", "Machine", "Owner", "Location", "Rent period", { label: "Usual rent", right: true }, { label: "Rent so far", right: true }, { label: "Rent due", right: true }, { label: "Repairs", right: true }, "Status", ""]}
            empty={rows.length === 0 ? <Empty>{tab === "owned" ? "No machine on the asset list yet." : "No rented machine yet."}</Empty> : undefined}>
            {rows.map((m: any) => (
              <tr key={m.id} className={`hover:bg-slate-50/70 ${m.status === "active" ? "" : "opacity-60"}`}>
                <td className={td}><Thumb src={m.image} size={44} /></td>
                <td className={td}><Link href={`/expenses/machines/${m.id}`} className="font-semibold text-teal-800 hover:underline">{m.name}</Link><span className="block font-mono text-xs text-slate-500">{m.code}</span></td>
                {tab === "owned" ? <td className={`${td} text-xs`}>{[m.brand, m.model].filter(Boolean).join(" ") || "—"}{m.serial && <span className="block text-slate-500">S/N {m.serial}</span>}</td> : <td className={td}>{m.owner_name}</td>}
                <td className={td}><PlaceTag type={m.location_type} name={m.location_name} /></td>
                {tab === "owned" ? <><td className={`${td} whitespace-nowrap text-xs`}>{dayText(m.purchase_date)}</td><td className={tdn}>{m.quantity}</td><td className={`${tdn} font-semibold`}>{m.total_cost ? tk(m.total_cost) : "—"}</td><td className={tdn}>{m.purchase_id ? tk(m.paid) : "—"}</td><td className={`${tdn} ${m.due > 0 ? "font-semibold text-rose-700" : ""}`}>{m.purchase_id ? tk(m.due) : "—"}</td></>
                  : <><td className={`${td} whitespace-nowrap text-xs`}>{m.rent_start ? `${dayText(m.rent_start)} – ${m.rent_end ? dayText(m.rent_end) : "now"}` : "—"}</td><td className={tdn}>{m.rent_amount ? tk(m.rent_amount) : "—"}</td><td className={`${tdn} font-semibold`}>{tk(m.rent_total)}</td><td className={`${tdn} ${m.rent_due > 0 ? "font-semibold text-rose-700" : ""}`}>{tk(m.rent_due)}</td></>}
                <td className={tdn}>{m.repair_total ? <>{tk(m.repair_total)}<span className="block text-xs text-slate-500">{m.repairs}×, last {dayText(m.last_repair)}</span></> : "—"}</td>
                <td className={td}><Pill tone={m.status === "active" ? "green" : "gray"}>{MACHINE_STATUS[m.status]}</Pill></td>
                <td className={`${td} text-right`}><Menu items={[{ label: "Open", href: `/expenses/machines/${m.id}` }, can("add") && m.ownership === "rented" && { label: "Enter rent", href: `/expenses/new?category=machine_rent&machine=${m.id}` }, can("add") && { label: "Enter a repair", href: `/expenses/new?category=machine_maintenance&machine=${m.id}` }, m.purchase_id && { label: "Purchase entry", href: `/expenses/entry/${m.purchase_id}` }]} /></td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {add && <MachineEdit setup={setup} rented={add === "rented"} onClose={() => setAdd(null)} onSaved={() => { setTab(add); setAdd(null); void reload(); void refresh(); }} />}
    </Page>
  );
}
