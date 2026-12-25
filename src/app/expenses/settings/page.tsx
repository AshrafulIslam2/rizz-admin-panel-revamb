"use client";

import { useState } from "react";
import { type Kit, WithSetup } from "@/components/expenses/frame";
import { Card, Check, ErrorBox, Field, HistoryList, Modal, NumInput, OkBox, Page, Pill, SaveNotice, Skeleton, Table, Tabs, btn, field, mini, primary, small, td, tdn } from "@/components/expenses/ui";
import { ATTR, type Account, type Method, type Option, type Permission, type Place, type MaterialType, api, timeText, tk, useLoad, useSave } from "@/lib/expenses";

type Tab = "methods" | "accounts" | "places" | "lists" | "materials" | "salary" | "staff" | "history";

export default function ExpenseSettingsPage() {
  return <WithSetup title="Expense Settings" need="settings">{(kit) => <Settings {...kit} />}</WithSetup>;
}

function Settings(kit: Kit) {
  const [tab, setTab] = useState<Tab>("methods");
  return (
    <Page title="Expense Settings" sub="Changes count from now on. Old entries and payments keep what they were saved with.">
      <Tabs value={tab} onChange={setTab} items={[{ key: "methods", label: "Payment methods & charges" }, { key: "accounts", label: "Payment accounts" }, { key: "places", label: "Locations" }, { key: "lists", label: "Colors, thickness, units" }, { key: "materials", label: "Material types" }, { key: "salary", label: "Salary rules" }, ...(kit.setup.me.owner ? [{ key: "staff" as Tab, label: "Staff logins" }] : []), { key: "history", label: "History" }]} />
      {tab === "methods" && <Methods {...kit} />}
      {tab === "accounts" && <Accounts {...kit} />}
      {tab === "places" && <Places {...kit} />}
      {tab === "lists" && <Lists {...kit} />}
      {tab === "materials" && <Materials {...kit} />}
      {tab === "salary" && <SalaryRules {...kit} />}
      {tab === "staff" && <Staff />}
      {tab === "history" && <Past />}
    </Page>
  );
}

const Off = ({ on }: { on: boolean }) => (on ? null : <Pill>Off</Pill>);
const Foot = ({ save, onClose, onSave, disabled }: { save: ReturnType<typeof useSave>; onClose: () => void; onSave: () => void; disabled?: boolean }) => <><SaveNotice save={save} /><div className="flex justify-end gap-2"><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={primary} disabled={save.busy || disabled} onClick={onSave}>{save.busy ? "Saving…" : "Save"}</button></div></>;

function Methods({ setup, reload }: Kit) {
  const [edit, setEdit] = useState<Partial<Method> | null>(null);
  return (
    <Card title="Payment methods" sub="The default charge is filled in on each new payment and can be changed there. Bank transfer starts at ৳10 per transfer." right={<button type="button" className={mini} onClick={() => setEdit({})}>+ Add method</button>} flush>
      <Table heads={["Method", { label: "Default charge", right: true }, "", ""]}>{setup.methods.map((m) => <tr key={m.id}><td className={`${td} font-semibold`}>{m.name}</td><td className={tdn}>{m.default_charge ? tk(m.default_charge) : "৳0, typed when needed"}</td><td className={td}><Off on={m.active} /></td><td className={`${td} text-right`}><button type="button" className={mini} onClick={() => setEdit(m)}>Edit</button></td></tr>)}</Table>
      {edit && <MethodForm m={edit} onClose={() => setEdit(null)} onSaved={async () => { await reload(); setEdit(null); }} />}
    </Card>
  );
}
function MethodForm({ m, onClose, onSaved }: { m: Partial<Method>; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(m.name ?? ""); const [charge, setCharge] = useState(m.default_charge ? String(m.default_charge) : ""); const [active, setActive] = useState(m.active !== false); const save = useSave();
  return (
    <Modal title={m.id ? `Edit ${m.name}` : "New payment method"} onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Name" required><input className={field} autoFocus value={name} onChange={(e) => setName(e.target.value)} /></Field><Field label="Default charge per payment"><NumInput value={charge} onChange={setCharge} placeholder="0" /></Field></div>
      {m.id && <Check checked={active} onChange={setActive}>In use</Check>}
      <Foot save={save} onClose={onClose} disabled={!name.trim()} onSave={() => save.run(async () => { const body = { name, default_charge: charge || 0, active }; await (m.id ? api(`/setup/methods/${m.id}`, "PATCH", body) : api("/setup/methods", "POST", body)); onSaved(); })} />
    </Modal>
  );
}

function Accounts({ setup, reload }: Kit) {
  const [edit, setEdit] = useState<Partial<Account> | null>(null);
  const totals = useLoad<{ tables: { rows: any[] }[] }>("/reports/method?preset=all");
  const out = new Map<string, any>((totals.data?.tables[1]?.rows ?? []).map((r) => [r.name, r]));
  return (
    <Card title="Payment accounts" sub="Which cash box, bKash number or bank account the money left. Add as many as you have." right={<button type="button" className={mini} onClick={() => setEdit({})}>+ Add account</button>} flush>
      <Table heads={["Account", "Number", "Used with", { label: "Payments", right: true }, { label: "Total cash out", right: true }, "", ""]}>
        {setup.accounts.map((a) => { const r = out.get(a.name); return <tr key={a.id}><td className={`${td} font-semibold`}>{a.name}{a.note && <span className="block text-xs font-normal text-slate-500">{a.note}</span>}</td><td className={`${td} text-xs`}>{a.number ?? "—"}</td><td className={`${td} text-xs`}>{setup.methods.find((m) => m.code === a.method_code)?.name ?? "Any"}</td><td className={tdn}>{r?.count ?? 0}</td><td className={tdn}>{tk(r?.outflow ?? 0)}</td><td className={td}><Off on={a.active} /></td><td className={`${td} whitespace-nowrap text-right`}><a className={`${mini} mr-1.5`} href={`/expenses/reports?type=cash_outflow&preset=all&account_id=${a.id}`}>History</a><button type="button" className={mini} onClick={() => setEdit(a)}>Edit</button></td></tr>; })}
      </Table>
      {edit && <AccountForm a={edit} methods={setup.methods} onClose={() => setEdit(null)} onSaved={async () => { await reload(); setEdit(null); void totals.reload(); }} />}
    </Card>
  );
}
function AccountForm({ a, methods, onClose, onSaved }: { a: Partial<Account>; methods: Method[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: a.name ?? "", method_code: a.method_code ?? "", number: a.number ?? "", note: a.note ?? "", active: a.active !== false }); const save = useSave();
  return (
    <Modal title={a.id ? `Edit ${a.name}` : "New payment account"} onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Name" required hint="e.g. City Bank, bKash 0175…"><input className={field} autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label="Used with"><select className={field} value={f.method_code} onChange={(e) => setF({ ...f, method_code: e.target.value })}><option value="">Any method</option>{methods.map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}</select></Field><Field label="Number (last digits are enough)"><input className={field} value={f.number} onChange={(e) => setF({ ...f, number: e.target.value })} /></Field><Field label="Note"><input className={field} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field></div>
      {a.id && <Check checked={f.active} onChange={(v) => setF({ ...f, active: v })}>In use</Check>}
      <Foot save={save} onClose={onClose} disabled={!f.name.trim()} onSave={() => save.run(async () => { await (a.id ? api(`/setup/accounts/${a.id}`, "PATCH", f) : api("/setup/accounts", "POST", f)); onSaved(); })} />
    </Modal>
  );
}

function Places({ setup, reload }: Kit) {
  const [edit, setEdit] = useState<Partial<Place> | null>(null);
  const TYPE = { factory: "Factory", showroom: "Showroom", other: "Other" };
  return (
    <Card title="Locations" sub="Add each showroom as its own branch to see its expense separately." right={<button type="button" className={mini} onClick={() => setEdit({ type: "showroom" })}>+ Add location</button>} flush>
      <Table heads={["Name", "Type", "Address", "", ""]}>{setup.locations.map((l) => <tr key={l.id}><td className={`${td} font-semibold`}>{l.name}</td><td className={td}>{TYPE[l.type]}</td><td className={`${td} text-xs`}>{l.address ?? "—"}</td><td className={td}><Off on={l.active} /></td><td className={`${td} text-right`}><button type="button" className={mini} onClick={() => setEdit(l)}>Edit</button></td></tr>)}</Table>
      {edit && <PlaceForm l={edit} onClose={() => setEdit(null)} onSaved={async () => { await reload(); setEdit(null); }} />}
    </Card>
  );
}
function PlaceForm({ l, onClose, onSaved }: { l: Partial<Place>; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: l.name ?? "", type: l.type ?? "showroom", address: l.address ?? "", active: l.active !== false }); const save = useSave();
  return (
    <Modal title={l.id ? `Edit ${l.name}` : "New location"} onClose={onClose}>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Name" required><input className={field} autoFocus value={f.name} placeholder="e.g. Showroom Agrabad" onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label="Type"><select className={field} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as Place["type"] })}><option value="factory">Factory</option><option value="showroom">Showroom</option><option value="other">Other</option></select></Field><Field label="Address" className="sm:col-span-2"><input className={field} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field></div>
      {l.id && <Check checked={f.active} onChange={(v) => setF({ ...f, active: v })}>In use</Check>}
      <Foot save={save} onClose={onClose} disabled={!f.name.trim()} onSave={() => save.run(async () => { await (l.id ? api(`/setup/locations/${l.id}`, "PATCH", f) : api("/setup/locations", "POST", f)); onSaved(); })} />
    </Modal>
  );
}

const LISTS: [string, string, string][] = [["color", "Colors", "Leather, soles, finishing colors"], ["thickness", "Thickness", "In mm. A thickness is never a quantity"], ["size", "Sizes", "Soles and shoe lasts"], ["unit", "Units", "1 dozen = 12 pairs or 12 pieces, 1 KG = 1,000 gram, 1 liter = 1,000 ml"], ["department", "Departments", "For employees"], ["designation", "Designations", "For employees"]];
function Lists({ setup, reload }: Kit) {
  return <div className="grid gap-5 lg:grid-cols-2">{LISTS.map(([key, title, sub]) => <ListCard key={key} list={key} title={title} sub={sub} options={setup.lists[key] ?? []} reload={reload} />)}</div>;
}
function ListCard({ list, title, sub, options, reload }: { list: string; title: string; sub: string; options: Option[]; reload: () => Promise<unknown> }) {
  const [text, setText] = useState(""); const save = useSave();
  const add = () => text.trim() && save.run(async () => { await api("/setup/options", "POST", { list, value: text }); setText(""); await reload(); });
  return (
    <Card title={title} sub={sub}>
      <div className="flex flex-wrap gap-1.5">{options.map((o) => <button key={o.id} type="button" disabled={save.busy} title={o.active ? "Click to switch off" : "Click to use again"} onClick={() => save.run(async () => { await api(`/setup/options/${o.id}`, "PATCH", { active: !o.active }); await reload(); })} className={`rounded-full border px-3 py-1 text-xs font-semibold ${o.active ? "border-slate-300 text-slate-800 hover:border-rose-400" : "border-dashed border-slate-300 text-slate-400 line-through hover:border-teal-500"}`}>{o.value}</button>)}</div>
      <div className="mt-3 flex gap-2"><input className={`${small} flex-1`} value={text} aria-label={`New ${list}`} placeholder={`New ${list}`} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void add(); } }} /><button type="button" className={mini} disabled={!text.trim() || save.busy} onClick={add}>Add</button></div>
      <div className="mt-2 empty:hidden"><SaveNotice save={save} /></div>
      <p className="mt-2 text-[11px] text-slate-500">Click one to switch it off or on. Old entries keep it.</p>
    </Card>
  );
}

function Materials({ setup, reload }: Kit) {
  const [edit, setEdit] = useState<{ t: Partial<MaterialType>; group?: string } | null>(null);
  return (
    <div className="space-y-5">
      <p className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">The type decides which units and which extra fields a material has.<button type="button" className={btn} onClick={() => setEdit({ t: {} })}>+ New material category</button></p>
      <div className="grid gap-5 lg:grid-cols-2">
        {setup.material_groups.map((g) => (
          <Card key={g.id} title={<>{g.name} <Off on={g.active} /></>} right={<span className="flex gap-1.5"><button type="button" className={mini} onClick={() => setEdit({ t: g })}>Rename</button><button type="button" className={mini} onClick={() => setEdit({ t: { units: [], attributes: [] }, group: g.id })}>+ Type</button></span>}>
            <ul className="divide-y divide-slate-100">{g.types.map((t) => <li key={t.id} className={`flex items-start justify-between gap-3 py-2 text-sm ${t.active ? "" : "opacity-50"}`}><span><b>{t.name}</b> <span className="font-mono text-xs text-slate-500">{t.code_prefix}</span> <Off on={t.active} /><span className="block text-xs text-slate-500">{t.units.join(", ")}{t.attributes.length ? ` · ${t.attributes.map((a) => ATTR[a] ?? a).join(", ")}` : ""}{t.size_wise ? " · size by size" : ""}</span></span><button type="button" className={mini} onClick={() => setEdit({ t, group: g.id })}>Edit</button></li>)}</ul>
          </Card>
        ))}
      </div>
      {edit && <TypeForm setup={setup} t={edit.t} group={edit.group} onClose={() => setEdit(null)} onSaved={async () => { await reload(); setEdit(null); }} />}
    </div>
  );
}
function TypeForm({ setup, t, group, onClose, onSaved }: { setup: Kit["setup"]; t: Partial<MaterialType>; group?: string; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: t.name ?? "", units: t.units ?? [], attributes: t.attributes ?? [], count_base: t.count_base ?? "piece", size_wise: t.size_wise ?? false, code_prefix: t.code_prefix ?? "", active: t.active !== false }); const save = useSave();
  const flip = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  return (
    <Modal title={t.id ? `Edit ${t.name}` : group ? "New material type" : "New material category"} onClose={onClose} width="max-w-2xl">
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Name" required><input className={field} autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>{group && <Field label="Code starts with" hint="New materials get e.g. SL-001"><input className={`${field} font-mono uppercase`} value={f.code_prefix} maxLength={8} onChange={(e) => setF({ ...f, code_prefix: e.target.value.toUpperCase() })} /></Field>}</div>
      {group && (
        <>
          <div><p className="mb-2 text-xs font-semibold text-slate-600">Units, the first one chosen is the default</p><div className="flex flex-wrap gap-1.5">{(setup.lists.unit ?? []).filter((o) => o.active || f.units.includes(o.value)).map((o) => { const i = f.units.indexOf(o.value); return <button key={o.id} type="button" aria-pressed={i >= 0} onClick={() => setF({ ...f, units: flip(f.units, o.value) })} className={`rounded-full border px-3 py-1 text-xs font-semibold ${i >= 0 ? "border-teal-700 bg-teal-700 text-white" : "border-slate-200 text-slate-600"}`}>{o.value}{i === 0 ? " (default)" : ""}</button>; })}</div></div>
          <div><p className="mb-2 text-xs font-semibold text-slate-600">Extra fields</p><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{setup.material_fields.map((k) => <Check key={k} checked={f.attributes.includes(k)} onChange={() => setF({ ...f, attributes: flip(f.attributes, k) })}>{ATTR[k] ?? k}</Check>)}</div></div>
          <div className="grid gap-4 sm:grid-cols-2"><Field label="One dozen is"><select className={field} value={f.count_base} onChange={(e) => setF({ ...f, count_base: e.target.value as "pair" | "piece" })}><option value="piece">12 pieces</option><option value="pair">12 pairs</option></select></Field><div className="pt-6"><Check checked={f.size_wise} onChange={(v) => setF({ ...f, size_wise: v })}>Type the quantity size by size</Check></div></div>
        </>
      )}
      {t.id && <Check checked={f.active} onChange={(v) => setF({ ...f, active: v })}>In use</Check>}
      <Foot save={save} onClose={onClose} disabled={!f.name.trim() || (!!group && !f.units.length)} onSave={() => save.run(async () => { const body = group ? { ...f, parent_id: group } : { name: f.name, active: f.active }; await (t.id ? api(`/setup/material-categories/${t.id}`, "PATCH", body) : api("/setup/material-categories", "POST", body)); onSaved(); })} />
    </Modal>
  );
}

function SalaryRules({ setup, reload }: Kit) {
  const r = setup.settings;
  const [f, setF] = useState({ ot_days: String(r.ot_days), ot_hours: String(r.ot_hours), ot_multiplier: String(r.ot_multiplier), bonus_percent: String(r.bonus_percent), week_starts_on: String(r.week_starts_on), owner_name: r.owner_name }); const [ok, setOk] = useState(false); const save = useSave();
  const hour = 22000 / ((Number(f.ot_days) || 1) * (Number(f.ot_hours) || 1));
  const set = (k: string, v: string) => { setOk(false); setF({ ...f, [k]: v }); };
  return (
    <Card title="Salary, overtime and bonus">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Working days in a month (overtime)"><NumInput value={f.ot_days} onChange={(v) => set("ot_days", v)} /></Field><Field label="Working hours in a day (overtime)"><NumInput value={f.ot_hours} onChange={(v) => set("ot_hours", v)} /></Field><Field label="Overtime multiplier" hint="1 = normal rate"><NumInput value={f.ot_multiplier} onChange={(v) => set("ot_multiplier", v)} /></Field>
        <Field label="Default Eid bonus, % of monthly salary"><NumInput value={f.bonus_percent} onChange={(v) => set("bonus_percent", v)} /></Field><Field label="Week starts on" hint="For This Week and the weekly report"><select className={field} value={f.week_starts_on} onChange={(e) => set("week_starts_on", e.target.value)}>{["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d, i) => <option key={d} value={i}>{d}</option>)}</select></Field><Field label="Name shown for the owner login" hint="Written as “entered by”"><input className={field} value={f.owner_name} onChange={(e) => set("owner_name", e.target.value)} /></Field>
      </div>
      <p className="mt-4 text-sm text-slate-600">Example: ৳22,000 a month → {tk(hour)} an hour → 20 hours = <b>{tk(Math.round(hour * 20 * (Number(f.ot_multiplier) || 0) * 100) / 100)}</b>. Overtime already entered keeps its rate.</p>
      <div className="mt-4 space-y-3">{ok && <OkBox>Saved.</OkBox>}<SaveNotice save={save} /><button type="button" className={primary} disabled={save.busy} onClick={() => save.run(async () => { await api("/setup/settings", "PATCH", f); await reload(); setOk(true); })}>Save rules</button></div>
    </Card>
  );
}

const RIGHTS: [Permission, string, string][] = [["view", "See", "Expenses, purchases, suppliers and reports, without salaries"], ["add", "Add", "New expenses and purchases. Without Approve they wait for approval"], ["edit", "Edit", "Correct entries that are not approved yet"], ["approve", "Approve and cancel", "Approve entries and overtime, change approved ones, cancel"], ["pay", "Record payments", "Pay bills and suppliers"], ["payroll", "Employees and salaries", "See and manage employees, salary, advance, overtime, bonus"], ["settings", "Settings", "Categories, charges, accounts, units"]];
function Staff() {
  const { data, error, reload } = useLoad<any[]>("/staff");
  const [edit, setEdit] = useState<any>(null);
  return (
    <Card title="Staff logins" sub="Extra logins for Expense Management only. They sign in on the same page with their own email and password, and cannot open orders, products or anything else. Your own login keeps every right." right={<button type="button" className={mini} onClick={() => setEdit({ permissions: ["view", "add"] })}>+ Add login</button>} flush>
      {error && <div className="p-5"><ErrorBox>{error}</ErrorBox></div>}
      {!data && !error && <div className="p-5"><Skeleton rows={3} /></div>}
      {data && (data.length === 0 ? <p className="px-5 py-6 text-sm text-slate-500">Only you can sign in now. Add a login for an accountant or a manager when you need it.</p> : (
        <Table heads={["Name", "Email", "May", "Last sign-in", "", ""]}>{data.map((s) => <tr key={s.id}><td className={`${td} font-semibold`}>{s.name}</td><td className={td}>{s.email}</td><td className={`${td} text-xs`}>{RIGHTS.filter(([k]) => s.permissions.includes(k)).map(([, l]) => l).join(", ") || "Nothing"}</td><td className={`${td} text-xs`}>{s.last_login_at ? timeText(s.last_login_at) : "Never"}</td><td className={td}><Off on={s.active} /></td><td className={`${td} text-right`}><button type="button" className={mini} onClick={() => setEdit(s)}>Edit</button></td></tr>)}</Table>
      ))}
      {edit && <StaffForm s={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void reload(); }} />}
    </Card>
  );
}
function StaffForm({ s, onClose, onSaved }: { s: any; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: s.name ?? "", email: s.email ?? "", password: "", permissions: s.permissions as string[], active: s.active !== false }); const save = useSave();
  return (
    <Modal title={s.id ? `Edit ${s.name}` : "New staff login"} onClose={onClose} width="max-w-2xl">
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Name" required hint="Written on everything they enter"><input className={field} autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field><Field label="Email" required><input className={field} type="email" autoComplete="off" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field><Field label={s.id ? "New password (empty = keep)" : "Password"} required={!s.id} hint="At least 8 characters"><input className={field} type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field></div>
      <div className="space-y-2"><p className="text-xs font-semibold text-slate-600">What this login may do</p>{RIGHTS.map(([k, label, about]) => <div key={k}><Check checked={f.permissions.includes(k)} disabled={k === "view"} onChange={(v) => setF({ ...f, permissions: v ? [...f.permissions, k] : f.permissions.filter((x) => x !== k) })}><span><b>{label}</b> <span className="text-xs text-slate-500">{about}</span></span></Check></div>)}</div>
      {s.id && <Check checked={f.active} onChange={(v) => setF({ ...f, active: v })}>Login works (switching it off signs them out at once)</Check>}
      <Foot save={save} onClose={onClose} disabled={!f.name.trim() || !f.email.trim() || (!s.id && f.password.length < 8)} onSave={() => save.run(async () => { const body = { ...f, password: f.password || undefined }; await (s.id ? api(`/staff/${s.id}`, "PATCH", body) : api("/staff", "POST", body)); onSaved(); })} />
    </Modal>
  );
}

function Past() {
  const { data, error } = useLoad<any[]>("/setup/history");
  return <Card title="Changes to settings">{error ? <ErrorBox>{error}</ErrorBox> : data ? <HistoryList rows={data} /> : <Skeleton rows={4} />}</Card>;
}
