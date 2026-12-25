"use client";

import Link from "next/link";
import { useState } from "react";
import { NewCategory } from "@/components/expenses/entry-forms";
import { type Kit, WithSetup } from "@/components/expenses/frame";
import { Card, Check, Field, Modal, Page, Pill, SaveNotice, btn, field, headPrimary, mini, primary } from "@/components/expenses/ui";
import { type Category, api, useSave } from "@/lib/expenses";

const GROUPS: { key: Category["group"]; title: string; sub: string }[] = [
  { key: "factory", title: "Factory", sub: "Counted under Factory Operating Expenses" },
  { key: "showroom", title: "Showroom", sub: "Counted under Showroom Operating Expenses" },
  { key: "general", title: "Other / manual", sub: "Counted where the entry's location says: factory, showroom, or other" },
  { key: "charges", title: "Financial & Transaction Charges", sub: "Charges on payments are added here by themselves" },
];
const ASK: Record<string, string> = { month: "Bill month", machine: "Machine", duration: "From – to dates", payee: "Paid to", name: "Expense name", description: "Description", items: "Several items", slip: "Slip upload" };

export default function CategoriesPage() {
  return <WithSetup title="Expense Categories">{(kit) => <Categories {...kit} />}</WithSetup>;
}

function Categories({ setup, reload, can }: Kit) {
  const [adding, setAdding] = useState<{ group: string; parent?: Category } | null>(null);
  const [edit, setEdit] = useState<Category | null>(null);
  const manage = can("settings");
  return (
    <Page title="Expense Categories" sub="Add your own at any time; they appear in Add Expense right away. Leather, soles and other materials have their types in Settings."
      actions={can("add") && <button type="button" className={headPrimary} onClick={() => setAdding({ group: "factory" })}>+ New category</button>}>
      <div className="grid gap-5 lg:grid-cols-2">
        {GROUPS.map((g) => (
          <Card key={g.key} title={g.title} sub={g.sub} right={can("add") && <button type="button" className={mini} onClick={() => setAdding({ group: g.key })}>+ Add</button>}>
            <ul className="divide-y divide-slate-100">
              {setup.categories.filter((c) => c.group === g.key).map((c) => (
                <li key={c.id} className={`py-2.5 ${c.active ? "" : "opacity-50"}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{c.name} {!c.active && <Pill>Off</Pill>}</p>
                      <p className="text-xs text-slate-500">{["Date", "Amount", ...c.fields.map((f) => ASK[f] ?? f)].join(" · ")}</p>
                    </div>
                    <span className="flex shrink-0 gap-1.5">
                      <Link className={mini} href={`/expenses/all?period=this_year&category_id=${c.id}`}>Entries</Link>
                      {can("add") && <button type="button" className={mini} onClick={() => setAdding({ group: g.key, parent: c })}>+ Sub</button>}
                      {manage && <button type="button" className={mini} onClick={() => setEdit(c)}>Edit</button>}
                    </span>
                  </div>
                  {c.children.length > 0 && <div className="mt-1.5 flex flex-wrap gap-1.5">{c.children.map((s) => <button key={s.id} type="button" disabled={!manage} onClick={() => setEdit(s)} className={`rounded-full border border-slate-200 px-2.5 py-0.5 text-xs ${s.active ? "text-slate-700" : "text-slate-400 line-through"} enabled:hover:border-teal-500`}>{s.name}</button>)}</div>}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
      {adding && <NewCategory group={adding.group} parent={adding.parent} onClose={() => setAdding(null)} onSaved={async () => { await reload(); setAdding(null); }} />}
      {edit && <EditCategory c={edit} onClose={() => setEdit(null)} onSaved={async () => { await reload(); setEdit(null); }} />}
    </Page>
  );
}

function EditCategory({ c, onClose, onSaved }: { c: Category; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(c.name);
  const [fields, setFields] = useState(c.fields);
  const [active, setActive] = useState(c.active);
  const save = useSave();
  return (
    <Modal title={`Edit ${c.name}`} onClose={onClose}>
      <Field label="Name" required hint="Old entries keep the name they were saved with."><input className={field} value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <div>
        <p className="mb-2 text-xs font-semibold text-slate-600">What the form asks for (date, location, amount and slip are always there)</p>
        <div className="grid grid-cols-2 gap-2">{Object.entries(ASK).map(([k, label]) => <Check key={k} checked={fields.includes(k)} onChange={(v) => setFields(v ? [...fields, k] : fields.filter((x) => x !== k))}>{label}</Check>)}</div>
      </div>
      <Check checked={active} onChange={setActive}>In use (offered in Add Expense)</Check>
      <SaveNotice save={save} />
      <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={primary} disabled={save.busy || !name.trim()} onClick={() => save.run(async () => { await api(`/setup/categories/${c.id}`, "PATCH", { name, fields, active }); onSaved(); })}>Save</button></div>
    </Modal>
  );
}
