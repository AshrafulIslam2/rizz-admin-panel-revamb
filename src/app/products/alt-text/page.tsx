"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CLIENT_API_BASE } from "@/lib/api-base";

const API = CLIENT_API_BASE;
const CONCURRENCY = 3;
const MAX_ALT = 125;

type Row = {
  mediaId: string;
  productId: string;
  productName: string;
  category: string;
  material: string;
  url: string;
  color: string | null;
  alt: string;
};

type Status = "idle" | "writing" | "saved" | "error";

/**
 * Every product photo in one place, with its alt text editable and an AI
 * button to write the missing ones. The storefront reads alt_text per photo.
 */
export default function AltTextPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"missing" | "all">("missing");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [running, setRunning] = useState(false);
  const stopRef = useRef(false);

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const r = await fetch(`${API}/products`, { cache: "no-store" });
      if (!r.ok) throw new Error(`Server returned ${r.status}`);
      const products = await r.json();
      const out: Row[] = [];
      for (const p of Array.isArray(products) ? products : []) {
        for (const m of p.media ?? []) {
          if (String(m.media_type ?? "IMAGE").toUpperCase() === "VIDEO" || !m.media_url) continue;
          out.push({
            mediaId: m.id, productId: p.id, productName: p.name ?? "", category: p.category?.name ?? "",
            material: p.material ?? "", url: m.media_url, color: m.color ?? null, alt: (m.alt_text ?? "").trim(),
          });
        }
      }
      setRows(out);
    } catch (e: any) { setError(e?.message ?? "Failed to load"); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const missing = rows.filter((r) => !r.alt);
  const shown = useMemo(() => (filter === "missing" ? rows.filter((r) => !r.alt || drafts[r.mediaId] !== undefined) : rows), [rows, filter, drafts]);

  async function write(row: Row): Promise<string> {
    const r = await fetch("/api/generate-alt-text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image_url: row.url, color: row.color ?? "", product: { name: row.productName, category: row.category, material: row.material } }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d?.alt_text) throw new Error(d?.error || "AI could not write alt text.");
    return d.alt_text as string;
  }

  async function save(row: Row, value: string) {
    const r = await fetch(`${API}/products/${row.productId}/media/${row.mediaId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ alt_text: value.trim() }),
    });
    if (!r.ok) throw new Error("Could not save.");
    setRows((rs) => rs.map((x) => (x.mediaId === row.mediaId ? { ...x, alt: value.trim() } : x)));
    setDrafts((d) => { const n = { ...d }; delete n[row.mediaId]; return n; });
  }

  async function writeOne(row: Row, andSave: boolean) {
    setStatus((s) => ({ ...s, [row.mediaId]: "writing" }));
    try {
      const alt = await write(row);
      if (andSave) await save(row, alt);
      else setDrafts((d) => ({ ...d, [row.mediaId]: alt }));
      setStatus((s) => ({ ...s, [row.mediaId]: andSave ? "saved" : "idle" }));
    } catch {
      setStatus((s) => ({ ...s, [row.mediaId]: "error" }));
    }
  }

  /** Write and save every missing alt, a few at a time. */
  async function writeAllMissing() {
    const queue = rows.filter((r) => !r.alt);
    if (!queue.length) return;
    stopRef.current = false;
    setRunning(true);
    let i = 0;
    const worker = async () => {
      while (!stopRef.current && i < queue.length) {
        const row = queue[i++];
        await writeOne(row, true);
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    setRunning(false);
  }

  const doneCount = Object.values(status).filter((s) => s === "saved").length;
  const errorCount = Object.values(status).filter((s) => s === "error").length;

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="flex flex-wrap items-end justify-between gap-4 rounded-2xl bg-slate-950 px-6 py-5 text-white">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-teal-400">Products · SEO</p>
            <h1 className="mt-1 text-2xl font-semibold">Image Alt Text</h1>
            <p className="mt-1 text-sm text-slate-400">
              {loading ? "Loading…" : `${missing.length} of ${rows.length} product photos have no alt text.`} Google and screen readers use it to understand each photo.
            </p>
          </div>
          <Link href="/products" className="rounded-full border border-white/20 px-4 py-2 text-xs font-semibold hover:bg-white/10">Back to products</Link>
        </header>

        {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}

        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex rounded-lg border border-slate-200 p-0.5 text-xs font-semibold">
            {(["missing", "all"] as const).map((f) => (
              <button key={f} onClick={() => setFilter(f)}
                className={`rounded-md px-3 py-1.5 ${filter === f ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-50"}`}>
                {f === "missing" ? `Missing (${missing.length})` : `All photos (${rows.length})`}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-3 text-sm">
            {(running || doneCount > 0 || errorCount > 0) && (
              <span className="text-slate-600">
                {doneCount} written{errorCount ? ` · ${errorCount} failed` : ""}{running ? " · working…" : ""}
              </span>
            )}
            {running ? (
              <button onClick={() => { stopRef.current = true; }} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">Stop</button>
            ) : (
              <button onClick={writeAllMissing} disabled={loading || missing.length === 0}
                className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50">
                ✨ Write all {missing.length} missing with AI
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="h-64 animate-pulse rounded-2xl bg-slate-100" />
        ) : shown.length === 0 ? (
          <p className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-8 text-center text-sm text-emerald-800">Every product photo has alt text.</p>
        ) : (
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {shown.map((row) => {
              const value = drafts[row.mediaId] ?? row.alt;
              const dirty = drafts[row.mediaId] !== undefined && drafts[row.mediaId] !== row.alt;
              const st = status[row.mediaId] ?? "idle";
              return (
                <div key={row.mediaId} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-start">
                  <img src={row.url} alt={value || row.productName} loading="lazy" className="h-24 w-24 shrink-0 rounded-lg bg-slate-100 object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/products/${row.productId}`} className="truncate text-sm font-semibold text-slate-900 hover:underline">{row.productName}</Link>
                      {row.color && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">{row.color}</span>}
                      {!row.alt && <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-600">No alt</span>}
                      {st === "saved" && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">Saved</span>}
                      {st === "error" && <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-600">AI failed — try again</span>}
                    </div>
                    <textarea
                      value={value}
                      onChange={(e) => setDrafts((d) => ({ ...d, [row.mediaId]: e.target.value }))}
                      rows={2}
                      placeholder="Describe the photo: product, colour, view"
                      className="mt-1.5 w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-400"
                    />
                    <div className="mt-1 flex items-center gap-2">
                      <span className={`text-[11px] tabular-nums ${value.length > MAX_ALT ? "text-rose-600" : "text-slate-400"}`}>{value.length}/{MAX_ALT}</span>
                      <button onClick={() => writeOne(row, false)} disabled={st === "writing" || running}
                        className="ml-auto rounded-lg bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700 hover:bg-violet-100 disabled:opacity-50">
                        {st === "writing" ? "Writing…" : "✨ AI"}
                      </button>
                      <button onClick={() => save(row, value).catch(() => setStatus((s) => ({ ...s, [row.mediaId]: "error" })))} disabled={!dirty}
                        className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-500 disabled:bg-slate-100 disabled:text-slate-400">
                        {dirty ? "Save" : "Saved"}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
