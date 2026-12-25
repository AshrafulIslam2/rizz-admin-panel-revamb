"use client";

import Link from "next/link";
import { useState } from "react";
import { EmployeeForm } from "@/components/expenses/employee-form";
import { type Kit, WithSetup } from "@/components/expenses/frame";
import { Card, Empty, ErrorBox, OkBox, Page, Pill, PlaceTag, SaveNotice, Skeleton, Stat, Table, Tabs, Thumb, headBtn, headPrimary, mini, small, td, tdn } from "@/components/expenses/ui";
import { api, dayText, photoUrl, query, tk, useDebounced, useLoad, useSave } from "@/lib/expenses";

export default function EmployeesPage() {
  return <WithSetup title="Employee Management" need="payroll">{(kit) => <Employees {...kit} />}</WithSetup>;
}

function Employees({ setup }: Kit) {
  const [place, setPlace] = useState<"" | "factory" | "showroom" | "other">("");
  const [status, setStatus] = useState("active");
  const [search, setSearch] = useState("");
  const { data, error, reload } = useLoad<any[]>(`/payroll/employees${query({ location_type: place, status, search: useDebounced(search) })}`);
  const [form, setForm] = useState<any>(null);
  const [ok, setOk] = useState("");
  const save = useSave();
  const sum = (k: string) => (data ?? []).reduce((t, e) => t + (e[k] || 0), 0);
  return (
    <Page wide title="Employee Management" sub="Factory and showroom staff, with salary, dues and advances."
      actions={<><button type="button" className={headBtn} disabled={save.busy} onClick={() => save.run(async () => { const r = await api<{ found: number; added: number }>("/payroll/employees/import-costing", "POST", {}); setOk(r.found === 0 ? "No employees are saved in Factory Cost Settings." : r.added ? `${r.added} added from Factory Cost Settings. Open each one to set the weekly amount and joining date.` : "Everyone in Factory Cost Settings is already here."); void reload(); })}>Bring from Factory Cost Settings</button><button type="button" className={headPrimary} onClick={() => setForm({})}>+ New employee</button></>}>
      {ok && <OkBox>{ok}</OkBox>}
      <SaveNotice save={save} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label="Employees shown" value={data?.length ?? "—"} /><Stat label="Monthly salary in total" value={tk(sum("monthly_salary"))} /><Stat label="Salary and bonus due" tone="bad" value={tk(sum("due"))} /><Stat label="Advance outstanding" value={tk(sum("advance"))} /></div>
      <Tabs value={place} onChange={setPlace} items={[{ key: "", label: "Everyone" }, { key: "factory", label: "Factory" }, { key: "showroom", label: "Showroom" }, ...(setup.locations.some((l) => l.type === "other") ? [{ key: "other" as const, label: "Other" }] : [])]} />
      <Card flush>
        <div className="flex flex-wrap gap-2 border-b border-slate-100 px-5 py-4"><input className={`${small} min-w-[220px] flex-1`} value={search} placeholder="Name, ID, phone, designation" aria-label="Search" onChange={(e) => setSearch(e.target.value)} /><select className={small} aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}><option value="active">Working</option><option value="inactive">Left</option><option value="">All</option></select></div>
        {error && <div className="p-5"><ErrorBox>{error}</ErrorBox></div>}
        {!data && !error && <div className="p-5"><Skeleton /></div>}
        {data && (
          <Table heads={["", "Employee", "Designation", "Location", "Joined", { label: "Monthly salary", right: true }, { label: "Weekly", right: true }, { label: "Due", right: true }, { label: "Advance", right: true }, ""]} empty={data.length === 0 ? <Empty>No employee here yet.</Empty> : undefined}>
            {data.map((e) => (
              <tr key={e.id} className={`hover:bg-slate-50/70 ${e.status === "active" ? "" : "opacity-60"}`}>
                <td className={td}><Thumb src={photoUrl(e.photo_id)} alt="" size={38} /></td>
                <td className={td}><Link href={`/expenses/employees/${e.id}`} className="font-semibold text-teal-800 hover:underline">{e.name}</Link><span className="block text-xs text-slate-500">{e.emp_no}{e.phone ? ` · ${e.phone}` : ""}</span>{e.status !== "active" && <Pill>Left {dayText(e.resigned_on)}</Pill>}</td>
                <td className={`${td} text-xs`}>{e.designation ?? "—"}<span className="block text-slate-500">{e.department}</span></td><td className={td}><PlaceTag type={e.location_type} name={e.location_name} /></td><td className={`${td} whitespace-nowrap text-xs`}>{dayText(e.joining_date)}</td>
                <td className={`${tdn} font-semibold`}>{tk(e.monthly_salary)}</td><td className={tdn}>{e.salary_type === "weekly" ? tk(e.weekly_amount) : "—"}</td><td className={`${tdn} ${e.due > 0 ? "font-semibold text-rose-700" : ""}`}>{tk(e.due)}</td><td className={`${tdn} ${e.advance > 0 ? "font-semibold text-amber-700" : ""}`}>{tk(e.advance)}</td>
                <td className={`${td} text-right`}><Link className={mini} href={`/expenses/employees/${e.id}`}>Profile</Link></td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
      {form && <EmployeeForm setup={setup} onClose={() => setForm(null)} onSaved={(e) => { setForm(null); setOk(`${e.name} is added as ${e.emp_no}.`); void reload(); }} />}
    </Page>
  );
}
