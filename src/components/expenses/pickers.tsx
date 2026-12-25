"use client";

import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { type Material, type Setup, type Slip, ATTR, api, dayText, fileUrl, query, tk, uploadImage, uploadSlips, useDebounced, useSave } from "@/lib/expenses";
import { Check, ErrorBox, Field, Group, Modal, NumInput, SaveNotice, Thumb, btn, field, mini, primary } from "./ui";

// ── Search box with a list under it ─────────────────────────────────────────

export function Combo<T extends { id: string }>({ value, show, load, row, placeholder, onPick, create, disabled, label }: {
  value: T | null; show: (v: T) => ReactNode; load: (search: string) => Promise<T[]>; row: (v: T) => ReactNode; placeholder: string;
  onPick: (v: T | null) => void; create?: { label: (search: string) => string; onClick: (search: string) => void }; disabled?: boolean; label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<T[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [at, setAt] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const term = useDebounced(search, 200);
  const loader = useRef(load);
  const listId = useId();
  useEffect(() => { loader.current = load; });

  useEffect(() => {
    if (!open) return;
    let live = true;
    loader.current(term).then((r) => { if (live) { setRows(r); setAt(0); setError(null); } }).catch((e) => { if (live) { setRows([]); setError(e.message); } });
    return () => { live = false; };
  }, [open, term]);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, [open]);

  const pick = (v: T) => { onPick(v); setOpen(false); setSearch(""); };
  if (value && !open) {
    return (
      <div className={`${field} flex items-center justify-between gap-2 ${disabled ? "bg-slate-50" : ""}`}>
        <button type="button" disabled={disabled} className="min-w-0 flex-1 text-left" onClick={() => { setOpen(true); setTimeout(() => input.current?.focus(), 0); }}>{show(value)}</button>
        {!disabled && <button type="button" aria-label="Clear" className="text-slate-400 hover:text-slate-700" onClick={() => onPick(null)}>✕</button>}
      </div>
    );
  }
  return (
    <div ref={box} className="relative">
      <input ref={input} className={field} value={search} placeholder={placeholder} disabled={disabled} role="combobox" aria-expanded={open} aria-controls={listId} aria-label={label ?? placeholder} autoComplete="off"
        onFocus={() => setOpen(true)} onChange={(e) => { setSearch(e.target.value); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === "Escape") { e.stopPropagation(); setOpen(false); }
          if (e.key === "ArrowDown") { e.preventDefault(); setAt((i) => Math.min((rows?.length ?? 1) - 1, i + 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
          if (e.key === "Enter") { e.preventDefault(); if (rows?.[at]) pick(rows[at]); }
        }} />
      {open && (
        <div id={listId} className="absolute left-0 right-0 z-30 mt-1 max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
          {error && <p className="px-3 py-2 text-xs text-rose-700">{error}</p>}
          {!rows && <p className="px-3 py-2 text-xs text-slate-400">Loading…</p>}
          {rows?.length === 0 && !error && <p className="px-3 py-2 text-xs text-slate-500">Nothing found{search ? ` for “${search}”` : ""}.</p>}
          {rows?.map((r, i) => (
            <button key={r.id} type="button" onMouseEnter={() => setAt(i)} onClick={() => pick(r)} className={`block w-full px-3 py-2 text-left text-sm ${i === at ? "bg-teal-50" : ""}`}>{row(r)}</button>
          ))}
          {create && <button type="button" onClick={() => { setOpen(false); create.onClick(search.trim()); setSearch(""); }} className="mt-1 block w-full border-t border-slate-100 px-3 py-2 text-left text-sm font-semibold text-teal-700 hover:bg-teal-50">+ {create.label(search.trim())}</button>}
        </div>
      )}
    </div>
  );
}

/** A list the admin can add to while typing: colours, thicknesses, sizes, departments … */
export function OptionInput({ list, value, onChange, setup, reload, placeholder, own, className = field }: { list: string; value: string; onChange: (v: string) => void; setup: Setup; reload: () => Promise<unknown>; placeholder?: string; own?: string[]; className?: string }) {
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const all = [...new Set([...(own ?? []), ...(setup.lists[list] ?? []).filter((o) => o.active).map((o) => o.value), ...(value ? [value] : [])])];
  async function add() {
    if (!text.trim()) { setAdding(false); return; }
    try { const o = await api<{ value: string }>("/setup/options", "POST", { list, value: text.trim() }); await reload(); onChange(o.value); setAdding(false); setText(""); setError(null); } catch (e: any) { setError(e.message); }
  }
  if (adding) {
    return (
      <span className="block">
        <span className="flex gap-1">
          <input autoFocus className={className} value={text} placeholder={list === "thickness" ? "e.g. 6 mm" : `New ${list}`} aria-label={`New ${list}`} onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void add(); } if (e.key === "Escape") { e.stopPropagation(); setAdding(false); } }} />
          <button type="button" onClick={add} className={mini}>Add</button>
        </span>
        {error && <span className="mt-1 block text-[11px] text-rose-700">{error}</span>}
      </span>
    );
  }
  return (
    <select className={className} value={value} aria-label={placeholder ?? list} onChange={(e) => { if (e.target.value === "__new") setAdding(true); else onChange(e.target.value); }}>
      <option value="">{placeholder ?? "—"}</option>
      {all.map((v) => <option key={v} value={v}>{v}</option>)}
      <option value="__new">+ Add new…</option>
    </select>
  );
}

/** Several values as chips: the colours a material comes in. */
export function ChipsInput({ list, values, onChange, setup }: { list: string; values: string[]; onChange: (v: string[]) => void; setup: Setup }) {
  const [text, setText] = useState("");
  const rest = (setup.lists[list] ?? []).filter((o) => o.active && !values.includes(o.value)).map((o) => o.value);
  const add = (v: string) => { let t = v.trim(); if (list === "thickness" && /^\d+(\.\d+)?$/.test(t)) t = `${t} mm`; if (t && !values.some((x) => x.toLowerCase() === t.toLowerCase())) onChange([...values, t]); setText(""); };
  return (
    <div className="rounded-xl border border-slate-200 p-2">
      <div className="flex flex-wrap gap-1.5">
        {values.map((v) => <span key={v} className="inline-flex items-center gap-1 rounded-full bg-teal-700 px-2.5 py-0.5 text-xs font-semibold text-white">{v}<button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((x) => x !== v))}>✕</button></span>)}
        {rest.map((v) => <button key={v} type="button" onClick={() => add(v)} className="rounded-full border border-slate-200 px-2.5 py-0.5 text-xs text-slate-600 hover:border-teal-500">+ {v}</button>)}
      </div>
      <input className="mt-2 w-full border-t border-slate-100 pt-2 text-sm outline-none" value={text} placeholder={`Type a new ${list} and press Enter`} aria-label={`New ${list}`} onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(text); } }} onBlur={() => text && add(text)} />
    </div>
  );
}

// ── Pictures ────────────────────────────────────────────────────────────────

export function PictureInput({ value, onChange, size = 72 }: { value: string | null; onChange: (url: string | null) => void; size?: number }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  async function choose(f?: File) {
    if (!f) return;
    setBusy(true); setError(null);
    try { onChange(await uploadImage(f)); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }
  return (
    <div className="flex items-center gap-3">
      <Thumb src={value} size={size} />
      <div className="space-y-1.5">
        <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ""; }} />
        <div className="flex gap-2">
          <button type="button" className={mini} disabled={busy} onClick={() => input.current?.click()}>{busy ? "Uploading…" : value ? "Change picture" : "Add picture"}</button>
          {value && <button type="button" className={mini} onClick={() => onChange(null)}>Remove</button>}
        </div>
        {error && <p className="text-xs text-rose-700">{error}</p>}
      </div>
    </div>
  );
}

// ── Slips ───────────────────────────────────────────────────────────────────

const ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";

/** Slips chosen before the entry is saved. They are uploaded at once and tied to the entry on Save. */
export function SlipInput({ files, onChange, label = "Slip / receipt", compact }: { files: Slip[]; onChange: (f: Slip[]) => void; label?: string; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  async function add(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true); setError(null);
    try { onChange([...files, ...(await uploadSlips([...list]))]); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }
  return (
    <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void add(e.dataTransfer.files); }}>
      <input ref={input} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className={compact ? mini : "rounded-xl border border-dashed border-slate-300 px-4 py-2 text-sm font-semibold text-slate-600 hover:border-teal-500 hover:text-teal-700 disabled:opacity-50"}>
          {busy ? "Uploading…" : `+ ${label}`}
        </button>
        {files.map((f) => <SlipChip key={f.id} file={f} onRemove={() => { onChange(files.filter((x) => x.id !== f.id)); void api(`/files/${f.id}`, "DELETE").catch(() => {}); }} />)}
        {!compact && !files.length && <span className="text-[11px] text-slate-500">JPG, PNG, WEBP or PDF. Several files are fine.</span>}
      </div>
      {error && <p className="mt-1 text-xs text-rose-700">{error}</p>}
    </div>
  );
}

function SlipChip({ file, onRemove }: { file: Slip; onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white py-1 pl-1 pr-2 text-xs">
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-2">
        {file.mime.startsWith("image/") ? <Thumb src={fileUrl(file.id)} size={26} /> : <span className="grid h-[26px] w-[26px] place-items-center rounded bg-rose-100 text-[9px] font-bold text-rose-700">PDF</span>}
        <span className="max-w-[140px] truncate">{file.filename}</span>
      </button>
      <button type="button" aria-label={`Remove ${file.filename}`} onClick={onRemove} className="text-slate-400 hover:text-rose-700">✕</button>
      {open && <SlipViewer file={file} onClose={() => setOpen(false)} />}
    </span>
  );
}

export function SlipViewer({ file, onClose }: { file: { id: string; filename: string; mime: string }; onClose: () => void }) {
  return (
    <Modal title={file.filename} width="max-w-4xl" onClose={onClose}>
      {file.mime.startsWith("image/")
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={fileUrl(file.id)} alt={file.filename} className="mx-auto max-h-[72vh] w-auto rounded-lg" />
        : <iframe src={fileUrl(file.id)} title={file.filename} className="h-[72vh] w-full rounded-lg border border-slate-200" />}
      <div className="flex justify-end gap-2">
        <a href={fileUrl(file.id)} target="_blank" rel="noreferrer" className={btn}>Open in new tab</a>
        <a href={fileUrl(file.id, true)} className={primary}>Download</a>
      </div>
    </Modal>
  );
}

/** Slips already on an entry: open, download, replace, take off, add more. */
export function SlipGallery({ files, entity, entityId, canEdit, onChange }: { files: Slip[]; entity: string; entityId: string; canEdit: boolean; onChange: () => void }) {
  const [open, setOpen] = useState<Slip | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gone, setGone] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const replace = useRef<Slip | null>(null);
  async function send(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true); setError(null);
    const old = replace.current;
    try { await uploadSlips([...list], { entity: old?.entity ?? entity, entity_id: old?.entity_id ?? entityId, ...(old ? { replace_id: old.id } : {}) }); onChange(); } catch (e: any) { setError(e.message); } finally { setBusy(false); replace.current = null; }
  }
  async function remove(f: Slip) { setGone(null); try { await api(`/files/${f.id}`, "DELETE"); onChange(); } catch (e: any) { setError(e.message); } }
  return (
    <div className="space-y-3">
      <input ref={input} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => { void send(e.target.files); e.target.value = ""; }} />
      {files.length === 0 && <p className="text-sm text-slate-500">No slip added.</p>}
      <ul className="grid gap-3 sm:grid-cols-2">
        {files.map((f) => (
          <li key={f.id} className="flex items-center gap-3 rounded-xl border border-slate-200 p-2.5">
            <button type="button" onClick={() => setOpen(f)}>{f.mime.startsWith("image/") ? <Thumb src={fileUrl(f.id)} size={52} /> : <span className="grid h-[52px] w-[52px] place-items-center rounded-lg bg-rose-100 text-xs font-bold text-rose-700">PDF</span>}</button>
            <div className="min-w-0 flex-1 text-xs">
              <p className="truncate font-semibold text-slate-800">{f.filename}</p>
              <p className="text-slate-500">{f.entity === "payment" ? "Payment slip" : "Receipt"} · {Math.max(1, Math.round(f.size / 1024))} KB · {f.uploaded_by}</p>
              <p className="mt-1 flex flex-wrap gap-2 font-semibold text-teal-700">
                <button type="button" onClick={() => setOpen(f)}>View</button><a href={fileUrl(f.id, true)}>Download</a>
                {canEdit && <><button type="button" onClick={() => { replace.current = f; input.current?.click(); }}>Replace</button>
                  {gone === f.id ? <button type="button" className="text-rose-700" onClick={() => remove(f)}>Sure? Take off</button> : <button type="button" className="text-slate-500" onClick={() => setGone(f.id)}>Remove</button>}</>}
              </p>
            </div>
          </li>
        ))}
      </ul>
      {canEdit && <button type="button" disabled={busy} onClick={() => { replace.current = null; input.current?.click(); }} className={mini}>{busy ? "Uploading…" : "+ Add slip"}</button>}
      {error && <ErrorBox>{error}</ErrorBox>}
      {open && <SlipViewer file={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

// ── Suppliers ───────────────────────────────────────────────────────────────

export type SupplierLite = { id: string; name: string; company_name?: string | null; phone?: string | null; due?: number; advance?: number };

export function SupplierPicker({ value, onPick, setup, placeholder = "Search supplier by name or phone", canAdd = true }: { value: SupplierLite | null; onPick: (s: SupplierLite | null) => void; setup: Setup; placeholder?: string; canAdd?: boolean }) {
  const [adding, setAdding] = useState<string | null>(null);
  return (
    <>
      <Combo<SupplierLite> value={value} onPick={onPick} placeholder={placeholder} label="Supplier"
        load={(t) => api<{ rows: SupplierLite[] }>(`/suppliers${query({ search: t, active: "true" })}`).then((r) => r.rows.slice(0, 30))}
        show={(s) => <span className="block truncate font-semibold">{s.name}{s.company_name ? <span className="font-normal text-slate-500"> · {s.company_name}</span> : null}</span>}
        row={(s) => <><span className="font-semibold">{s.name}</span>{s.company_name ? <span className="text-slate-500"> · {s.company_name}</span> : null}<span className="block text-[11px] text-slate-500">{s.phone ?? "No phone"}{s.due ? ` · due ${tk(s.due)}` : ""}{s.advance ? ` · advance ${tk(s.advance)}` : ""}</span></>}
        create={canAdd ? { label: (t) => (t ? `Add “${t}” as a new supplier` : "Add a new supplier"), onClick: (t) => setAdding(t) } : undefined} />
      {adding !== null && <SupplierForm setup={setup} initial={{ name: adding }} onClose={() => setAdding(null)} onSaved={(s) => { setAdding(null); onPick(s); }} />}
    </>
  );
}

export function SupplierForm({ setup, initial, onClose, onSaved }: { setup: Setup; initial?: any; onClose: () => void; onSaved: (s: any) => void }) {
  const [f, setF] = useState({
    name: initial?.name ?? "", company_name: initial?.company_name ?? "", phone: initial?.phone ?? "", email: initial?.email ?? "", address: initial?.address ?? "", note: initial?.note ?? "",
    material_categories: (initial?.material_categories ?? []) as string[], opening_due: initial?.opening_due ? String(initial.opening_due) : "", active: initial?.active !== false,
  });
  const save = useSave();
  const set = (k: string, v: any) => setF((x) => ({ ...x, [k]: v }));
  const submit = () => save.run(async (ok) => {
    const body = { ...f, opening_due: f.opening_due || 0, confirm_duplicate: ok };
    onSaved(initial?.id ? await api(`/suppliers/${initial.id}`, "PATCH", body) : await api("/suppliers", "POST", body));
  });
  return (
    <Modal title={initial?.id ? "Edit supplier" : "New supplier"} onClose={onClose} width="max-w-2xl">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Supplier name" required><input className={field} autoFocus value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <Field label="Company name"><input className={field} value={f.company_name} onChange={(e) => set("company_name", e.target.value)} /></Field>
        <Field label="Phone"><input className={field} inputMode="tel" value={f.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
        <Field label="Opening due" hint="Owed from before this system. It is a due, not a new expense."><NumInput value={f.opening_due} onChange={(v) => set("opening_due", v)} placeholder="0" /></Field>
        <Field label="Address" className="sm:col-span-2"><input className={field} value={f.address} onChange={(e) => set("address", e.target.value)} /></Field>
        <div className="sm:col-span-2">
          <p className="mb-1 text-xs font-semibold text-slate-600">What they sell</p>
          <div className="flex flex-wrap gap-1.5">
            {[...setup.material_groups.filter((g) => g.active).map((g) => g.name), "Machine & Asset", "Transport"].map((g) => {
              const on = f.material_categories.includes(g);
              return <button key={g} type="button" aria-pressed={on} onClick={() => set("material_categories", on ? f.material_categories.filter((x) => x !== g) : [...f.material_categories, g])} className={`rounded-full border px-3 py-1 text-xs font-semibold ${on ? "border-teal-700 bg-teal-700 text-white" : "border-slate-200 text-slate-600 hover:border-teal-500"}`}>{g}</button>;
            })}
          </div>
        </div>
        <Field label="Note" className="sm:col-span-2"><input className={field} value={f.note} onChange={(e) => set("note", e.target.value)} /></Field>
        {initial?.id && <Check checked={f.active} onChange={(v) => set("active", v)}>Active (offered on new entries)</Check>}
      </div>
      <SaveNotice save={save} />
      <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={primary} disabled={save.busy || !f.name.trim()} onClick={submit}>{save.busy ? "Saving…" : "Save supplier"}</button></div>
    </Modal>
  );
}

// ── Materials ───────────────────────────────────────────────────────────────

export function MaterialPicker({ onPick, setup, reload, category, canAdd = true }: { onPick: (m: Material) => void; setup: Setup; reload: () => Promise<unknown>; category?: string; canAdd?: boolean }) {
  const [adding, setAdding] = useState<string | null>(null);
  return (
    <>
      <Combo<Material> value={null} onPick={(m) => m && onPick(m)} placeholder="Search material by code, name, striker number, buckle type …" label="Add material"
        load={(t) => api<Material[]>(`/materials${query({ search: t, active: "true", limit: 40, category_id: category })}`)}
        show={(m) => m.name}
        row={(m) => (
          <span className="flex items-center gap-3">
            <Thumb src={m.image} size={36} />
            <span className="min-w-0 flex-1"><span className="font-semibold">{m.name}</span> <span className="font-mono text-xs text-slate-500">{m.code}</span>
              <span className="block truncate text-[11px] text-slate-500">{m.type_name}{Object.entries(m.attributes ?? {}).map(([k, v]) => ` · ${ATTR[k] ?? k}: ${v}`).join("")}{m.last_price !== null ? ` · last ${tk(m.last_price)} / ${m.last_unit}` : ""}</span></span>
          </span>
        )}
        create={canAdd ? { label: (t) => (t ? `Add “${t}” as a new material` : "Add a new material"), onClick: (t) => setAdding(t) } : undefined} />
      {adding !== null && <MaterialForm setup={setup} reload={reload} initial={{ name: adding }} onClose={() => setAdding(null)} onSaved={(m) => { setAdding(null); onPick(m); }} />}
    </>
  );
}

export function MaterialForm({ setup, reload, initial, onClose, onSaved }: { setup: Setup; reload: () => Promise<unknown>; initial?: Partial<Material>; onClose: () => void; onSaved: (m: Material) => void }) {
  const types = setup.material_groups.flatMap((g) => g.types);
  const [f, setF] = useState({
    name: initial?.name ?? "", code: initial?.code ?? "", category_id: initial?.category_id ?? "", image: initial?.image ?? null, colors: initial?.colors ?? [], thicknesses: initial?.thicknesses ?? [], sizes: initial?.sizes ?? [],
    unit: initial?.unit ?? "", brand: initial?.brand ?? "", note: initial?.note ?? "", attributes: (initial?.attributes ?? {}) as Record<string, string>, active: initial?.active !== false,
  });
  const [supplier, setSupplier] = useState<SupplierLite | null>(initial?.default_supplier ?? null);
  const save = useSave();
  const set = (k: string, v: any) => setF((x) => ({ ...x, [k]: v }));
  const type = types.find((t) => t.id === f.category_id);
  const has = (k: string) => !!type?.attributes.includes(k);
  const own = (type?.attributes ?? []).filter((k) => !["color", "thickness", "size", "brand"].includes(k));
  const units = type ? [...new Set([...type.units, ...(setup.lists.unit ?? []).filter((o) => o.active).map((o) => o.value)])] : [];
  const submit = () => save.run(async (ok) => {
    const body = { ...f, unit: f.unit || type?.units[0], default_supplier_id: supplier?.id ?? null, confirm_duplicate: ok };
    const m = initial?.id ? await api<Material>(`/materials/${initial.id}`, "PATCH", body) : await api<Material>("/materials", "POST", body);
    void reload(); onSaved(m);
  });
  return (
    <Modal title={initial?.id ? `Edit ${initial.name}` : "New material"} sub="Saved once, then picked by code or name on every purchase." onClose={onClose} width="max-w-2xl">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Type" required className="sm:col-span-2">
          <select className={field} value={f.category_id} onChange={(e) => { const t = types.find((x) => x.id === e.target.value); setF((x) => ({ ...x, category_id: e.target.value, unit: t?.units[0] ?? "" })); }}>
            <option value="">Choose the type</option>
            {setup.material_groups.map((g) => <optgroup key={g.id} label={g.name}>{g.types.filter((t) => t.active || t.id === f.category_id).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>)}
          </select>
        </Field>
        <Field label="Material name" required><input className={field} value={f.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <Field label="Material code" hint={initial?.id ? undefined : `Leave empty to get the next ${type?.code_prefix ?? ""} code.`}><input className={`${field} font-mono uppercase`} value={f.code} placeholder={type ? `${type.code_prefix}-…` : ""} onChange={(e) => set("code", e.target.value)} /></Field>
        <Group label="Picture" className="sm:col-span-2"><PictureInput value={f.image} onChange={(v) => set("image", v)} /></Group>
        <Field label="Unit" required><select className={field} value={f.unit || type?.units[0] || ""} disabled={!type} onChange={(e) => set("unit", e.target.value)}>{units.map((u) => <option key={u} value={u}>{u}</option>)}</select></Field>
        <Field label="Brand"><input className={field} value={f.brand ?? ""} onChange={(e) => set("brand", e.target.value)} /></Field>
        {own.map((k) => <Field key={k} label={ATTR[k] ?? k}><input className={field} value={f.attributes[k] ?? ""} onChange={(e) => set("attributes", { ...f.attributes, [k]: e.target.value })} /></Field>)}
        {(has("color") || f.colors.length > 0) && <Group label="Available colors" className="sm:col-span-2"><ChipsInput list="color" values={f.colors} onChange={(v) => set("colors", v)} setup={setup} /></Group>}
        {(has("thickness") || f.thicknesses.length > 0) && <Group label="Available thickness" className="sm:col-span-2"><ChipsInput list="thickness" values={f.thicknesses} onChange={(v) => set("thicknesses", v)} setup={setup} /></Group>}
        {(has("size") || f.sizes.length > 0) && <Group label="Available sizes" className="sm:col-span-2"><ChipsInput list="size" values={f.sizes} onChange={(v) => set("sizes", v)} setup={setup} /></Group>}
        <Group label="Usual supplier" className="sm:col-span-2"><SupplierPicker setup={setup} value={supplier} onPick={setSupplier} canAdd={false} /></Group>
        <Field label="Note" className="sm:col-span-2"><input className={field} value={f.note ?? ""} onChange={(e) => set("note", e.target.value)} /></Field>
        {initial?.id && <Check checked={f.active} onChange={(v) => set("active", v)}>Active (offered on new purchases)</Check>}
      </div>
      <SaveNotice save={save} />
      <div className="flex justify-end gap-2"><button type="button" className={btn} onClick={onClose}>Cancel</button><button type="button" className={primary} disabled={save.busy || !f.name.trim() || !f.category_id} onClick={submit}>{save.busy ? "Saving…" : "Save material"}</button></div>
    </Modal>
  );
}

// ── Employees and purchases ─────────────────────────────────────────────────

export type EmployeeLite = { id: string; name: string; emp_no: string; designation?: string | null; location_name?: string | null; monthly_salary?: number; advance?: number; due?: number; ot_eligible?: boolean };
export function EmployeePicker({ value, onPick, ot }: { value: EmployeeLite | null; onPick: (e: EmployeeLite | null) => void; ot?: boolean }) {
  return (
    <Combo<EmployeeLite> value={value} onPick={onPick} placeholder="Search employee" label="Employee"
      load={(t) => api<EmployeeLite[]>(`/payroll/employees${query({ search: t, status: "active" })}`).then((r) => r.filter((e) => !ot || e.ot_eligible).slice(0, 40))}
      show={(e) => <span className="block truncate font-semibold">{e.name} <span className="font-normal text-slate-500">· {e.emp_no}</span></span>}
      row={(e) => <><span className="font-semibold">{e.name}</span> <span className="text-xs text-slate-500">{e.emp_no}</span><span className="block text-[11px] text-slate-500">{[e.designation, e.location_name, e.monthly_salary ? `${tk(e.monthly_salary)} a month` : null, e.advance ? `advance ${tk(e.advance)}` : null].filter(Boolean).join(" · ")}</span></>} />
  );
}

export type PurchaseLite = { id: string; expense_no: string; name: string; date: string; party_name: string | null; total: number };
export function PurchasePicker({ values, onChange }: { values: PurchaseLite[]; onChange: (v: PurchaseLite[]) => void }) {
  return (
    <div className="space-y-2">
      <Combo<PurchaseLite> value={null} onPick={(p) => { if (p && !values.some((v) => v.id === p.id)) onChange([...values, p]); }} placeholder="Search purchase ID, supplier or bill no." label="Link a purchase"
        load={(t) => api<PurchaseLite[]>(`/entries/purchase-options${query({ search: t })}`)} show={(p) => p.expense_no}
        row={(p) => <><span className="font-mono text-xs font-semibold">{p.expense_no}</span> {p.name}<span className="block text-[11px] text-slate-500">{dayText(p.date)} · {p.party_name ?? "No supplier"} · {tk(p.total)}</span></>} />
      {values.map((p) => <p key={p.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"><span><b className="font-mono">{p.expense_no}</b> {p.name} · {p.party_name} · {tk(p.total)}</span><button type="button" aria-label={`Unlink ${p.expense_no}`} onClick={() => onChange(values.filter((v) => v.id !== p.id))} className="text-slate-400 hover:text-rose-700">✕</button></p>)}
    </div>
  );
}
