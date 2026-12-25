"use client";

import Link from "next/link";
import { use, useState } from "react";
import { type Kit, WithSetup } from "@/components/expenses/frame";
import { MACHINE_STATUS, MachineEdit } from "@/components/expenses/machine-edit";
import { SlipGallery } from "@/components/expenses/pickers";
import { Card, ErrorBox, HistoryList, Page, Pill, Skeleton, Stat, StatusPill, Table, Thumb, headBtn, headPrimary, td, tdn } from "@/components/expenses/ui";
import { type EntryRow, dayText, monthText, tk, useLoad } from "@/lib/expenses";

export default function MachinePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <WithSetup title="Machine">{(kit) => <Detail id={id} {...kit} />}</WithSetup>;
}

function Detail({ id, setup, reload: refresh, can }: Kit & { id: string }) {
  const { data: m, error, reload } = useLoad<any>(`/machines/${id}`);
  const [edit, setEdit] = useState(false);
  const back = { href: "/expenses/machines", label: "Machine & Asset Management" };
  if (error) return <Page title="Machine" back={back}><ErrorBox>{error}</ErrorBox></Page>;
  if (!m) return <Page title="Machine" back={back}><Skeleton rows={6} /></Page>;
  const rented = m.ownership === "rented";
  const facts: [string, React.ReactNode][] = [["Status", MACHINE_STATUS[m.status]], ["Brand", m.brand], ["Model", m.model], ["Serial number", m.serial], ["Location", m.location_name], ["Quantity", m.quantity > 1 ? m.quantity : null], [rented ? "Owner" : "Supplier", rented ? m.owner_name : m.supplier ? <Link key="s" className="text-teal-800 hover:underline" href={`/expenses/suppliers/${m.supplier.id}`}>{m.supplier.name}</Link> : null],
    ["Bought on", m.purchase_date ? dayText(m.purchase_date) : null], ["Rent period", m.rent_start ? `${dayText(m.rent_start)} – ${m.rent_end ? dayText(m.rent_end) : "now"}` : null], ["Usual rent", m.rent_amount ? tk(m.rent_amount) : null], ["Warranty", [m.warranty, m.warranty_until && `until ${dayText(m.warranty_until)}`].filter(Boolean).join(", ") || null], ["Note", m.note]];
  const rows = (list: EntryRow[], none: string) => (list.length === 0 ? <p className="px-5 py-5 text-sm text-slate-500">{none}</p> : (
    <Table heads={["ID", "Date", "Details", "Paid to", { label: "Total", right: true }, { label: "Due", right: true }, "Status"]}>
      {list.map((e) => <tr key={e.id} className={e.status === "void" ? "text-slate-400 line-through" : ""}><td className={td}><Link className="font-mono text-xs font-semibold text-teal-800 hover:underline" href={`/expenses/entry/${e.id}`}>{e.expense_no}</Link></td><td className={`${td} whitespace-nowrap text-xs`}>{dayText(e.date)}</td><td className={`${td} text-xs`}>{e.month ? monthText(e.month) : e.meta?.rent_from ? `${dayText(e.meta.rent_from)} – ${dayText(e.meta.rent_to)}` : e.description ?? e.name}</td><td className={`${td} text-xs`}>{e.party_name ?? "—"}</td><td className={`${tdn} font-semibold`}>{tk(e.total)}</td><td className={tdn}>{tk(e.due)}</td><td className={td}><StatusPill e={e} /></td></tr>)}
    </Table>
  ));
  return (
    <Page title={<span className="flex items-center gap-3">{m.name}<Pill tone={rented ? "blue" : "green"}>{rented ? "Rented" : "Owned"}</Pill></span>} sub={<span className="font-mono">{m.code}</span>} back={back}
      actions={<>{can("add") && rented && <Link className={headPrimary} href={`/expenses/new?category=machine_rent&machine=${m.id}`}>+ Enter rent</Link>}{can("add") && <Link className={headPrimary} href={`/expenses/new?category=machine_maintenance&machine=${m.id}`}>+ Enter a repair</Link>}{can("edit") && m.status !== "void" && <button type="button" className={headBtn} onClick={() => setEdit(true)}>Edit</button>}</>}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{!rented && <Stat label="Total acquisition cost" value={m.total_cost ? tk(m.total_cost) : "Not recorded"} sub={m.installation_cost || m.transport_cost ? `with ${tk(m.installation_cost + m.transport_cost)} installation and transport` : undefined} href={m.purchase_id ? `/expenses/entry/${m.purchase_id}` : undefined} />}{m.purchase && <Stat label="Due on the purchase" tone={m.purchase.due > 0 ? "bad" : "good"} value={tk(m.purchase.due)} />}{(rented || m.totals.rent > 0) && <Stat label="Rent so far" value={tk(m.totals.rent)} />}<Stat label="Repairs so far" value={tk(m.totals.repair)} /></div>
      <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
        <div className="space-y-5"><Card><Thumb src={m.image} alt={m.name} size={256} /><dl className="mt-4 space-y-2 text-sm">{facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl></Card><Card title="Papers"><SlipGallery files={m.attachments} entity="machine" entityId={m.id} canEdit={can("edit")} onChange={reload} /></Card></div>
        <div className="min-w-0 space-y-5">{(rented || m.rents.length > 0) && <Card title="Rent" flush>{rows(m.rents, "No rent entered yet.")}</Card>}<Card title="Repair and maintenance history" flush>{rows(m.repairs, "No repair yet.")}</Card><Card title="Change history"><HistoryList rows={m.history} /></Card></div>
      </div>
      {edit && <MachineEdit setup={setup} rented={rented} initial={m} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); void reload(); void refresh(); }} />}
    </Page>
  );
}
