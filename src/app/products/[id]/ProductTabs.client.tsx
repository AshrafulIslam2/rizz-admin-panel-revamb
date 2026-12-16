"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import SeoTab from "./ProductSeoTab.client";
import { readApiResponse } from "@/lib/api-response";
import {
  connectPrinter, disconnectPrinter, isPrinterConnected, isPrinterSupported,
  printLabel, calibratePrinter, feedLabels, LABEL_PRESETS,
  type LabelData,
} from "@/lib/printer";
import { CLIENT_API_BASE } from "@/lib/api-base";
import { slugify, slugifyWhileTyping } from "@/lib/slug";
import { BASE_SIZE, GENERATED_SIZES, planSizeVariants } from "@/lib/variant-generate";

const API = CLIENT_API_BASE;

// ─── AI Generated Data Type ───────────────────────────────────────────────────
type AiLang = {
  name?: string;
  short_description?: string;
  description?: string;
  slug?: string;
  meta_title?: string;
  meta_description?: string;
  og_title?: string;
  og_description?: string;
  focus_keyword?: string;
  secondary_keywords?: string[];
  long_tail_keywords?: string[];
  geo_keywords?: string[];
  seo_heading?: string;
  seo_content?: string;
  seo_content_bn?: string;
  alt_text?: string;
  tags?: string[];
  faq?: { question: string; answer: string }[];
};

type AiData = {
  en?: AiLang;
  bn?: AiLang;
  schema?: {
    product?: Record<string, unknown>;
    faq_schema?: Record<string, unknown>;
  };
};

// ─── AI Generate Bar ──────────────────────────────────────────────────────────
function AiGenerateBar({
  productId,
  productName,
  onGenerated,
}: {
  productId: string;
  productName?: string;
  onGenerated: (data: AiData) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function generate() {
    setLoading(true); setError(null); setDone(false);
    try {
      // 1. Fetch product media to get primary image
      const mediaRes = await fetch(`${API}/products/${productId}/media`, { cache: "no-store" });
      const mediaData = await readApiResponse(mediaRes);
      const mediaList: any[] = Array.isArray(mediaData)
        ? mediaData
        : mediaData?.media ?? mediaData?.images ?? [];

      const primary =
        mediaList.filter((m: any) => m.media_type !== "VIDEO").find((m: any) => m.is_primary)
        ?? mediaList.find((m: any) => m.media_type !== "VIDEO");
      const imageUrl = primary?.media_url ?? primary?.url ?? primary?.image_url;

      if (!imageUrl) {
        setError("No product image found. Please upload an image first (Images tab).");
        return;
      }

      // 2. Call our AI API
      const res = await fetch("/api/generate-product-content", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
        body: JSON.stringify({ imageUrl, productName }),
      });
      const json = await readApiResponse(res);
      if (!json?.success || !json.data) throw new Error(json?.error || "Generation failed");

      const raw = json.data;
      // Support both old flat format and new bilingual format
      const normalized: AiData = raw.en
        ? raw
        : {
            en: {
              name: raw.name,
              short_description: raw.short_description,
              description: raw.description,
              slug: raw.slug,
              meta_title: raw.seo?.meta_title,
              meta_description: raw.seo?.meta_description,
              focus_keyword: raw.seo?.focus_keyword,
              secondary_keywords: raw.seo?.secondary_keywords,
              alt_text: raw.alt_text,
              tags: raw.tags,
              faq: raw.faq,
            },
          };
      onGenerated(normalized);
      setDone(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mb-5 rounded-2xl border border-violet-200 bg-gradient-to-r from-violet-50 to-purple-50 p-4">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-violet-900">✨ AI Content Generator</p>
          <p className="text-xs text-violet-600 mt-0.5">
            Product image থেকে English + বাংলা title, description, SEO, tags ও FAQ — সব একসাথে generate হবে।
            {done && <span className="ml-2 font-semibold text-green-700">✅ Applied! নিচের tabs এ দেখো।</span>}
          </p>
        </div>
        <button
          onClick={generate}
          disabled={loading}
          className="shrink-0 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60 transition whitespace-nowrap"
        >
          {loading ? "⏳ Generating… please wait" : "✨ Generate AI Content"}
        </button>
      </div>
      {error && (
        <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          ❌ {error}
        </p>
      )}
    </div>
  );
}

const field = "rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-teal-400 w-full";
const lbl = "block text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1.5";

const TABS = [
  { id: "basic",        label: "Basic Info" },
  { id: "category",     label: "Categories" },
  { id: "variants",     label: "Variants" },
  { id: "price",        label: "Price" },
  { id: "tags",         label: "Tags" },
  { id: "seo",          label: "SEO" },
  { id: "translations", label: "🌐 Translations" },
  { id: "images",       label: "Images" },
  { id: "videos",       label: "Videos" },
  { id: "faq",          label: "FAQ" },
  { id: "reviews",      label: "Reviews" },
  { id: "status",       label: "Status" },
] as const;
type TabId = (typeof TABS)[number]["id"];

/**
 * Fallback only. The real size/colour lists come from the Variant Settings
 * page (/variant-settings) via the variant-options API; these values are used
 * just until that request resolves, or if it fails, so the dropdowns are never
 * empty.
 */
const SIZES = ["39", "40", "41", "42", "43", "44", "45"];
const COLORS = ["Tan", "Brown", "Black", "Dark Brown", "Cognac", "Oxblood"];

/**
 * Loads the admin-managed size/colour options.
 *
 * `extraValues` are values already on this product's variants — they get
 * merged in so a variant never loses its own size/colour just because that
 * value isn't in the configured list.
 */
function useVariantOptions(extraSizes: string[] = [], extraColors: string[] = []) {
  const [sizes, setSizes] = useState<string[]>(SIZES);
  const [colors, setColors] = useState<string[]>(COLORS);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API}/variant-options/all`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d) return;
        if (Array.isArray(d.sizes) && d.sizes.length) setSizes(d.sizes);
        if (Array.isArray(d.colors) && d.colors.length) setColors(d.colors);
      })
      .catch(() => { /* keep the fallback lists */ });
    return () => { cancelled = true; };
  }, []);

  const mergedSizes = useMemo(() => mergeUnique(sizes, extraSizes), [sizes, extraSizes.join("|")]);
  const mergedColors = useMemo(() => mergeUnique(colors, extraColors), [colors, extraColors.join("|")]);

  return { sizes: mergedSizes, colors: mergedColors };
}

function mergeUnique(base: string[], extra: string[]): string[] {
  const seen = new Set(base.map((s) => s.toLowerCase()));
  const out = [...base];
  for (const e of extra) {
    const v = (e ?? "").trim();
    if (!v || seen.has(v.toLowerCase())) continue;
    seen.add(v.toLowerCase());
    out.push(v);
  }
  return out;
}

async function api(path: string, method = "GET", body?: unknown) {
  const r = await fetch(`${API}${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) {
    // Prefer the server's own words ("Set the Regular Price first…").
    const d = await r.json().catch(() => null);
    const m = Array.isArray(d?.message) ? d.message.join(", ") : d?.message;
    throw new Error(typeof m === "string" && m ? m : `${method} ${path} → ${r.status}`);
  }
  return r.json();
}

async function uploadFile(path: string, file: File, fields: Record<string, string | undefined> = {}) {
  const form = new FormData();
  form.append("file", file);
  Object.entries(fields).forEach(([k, v]) => { if (v) form.append(k, v); });
  const r = await fetch(`${API}${path}`, { method: "POST", body: form });
  if (!r.ok) throw new Error(`POST ${path} → ${r.status}`);
  return r.json();
}

function Msg({ text, ok = true }: { text: string; ok?: boolean }) {
  return (
    <div className={`rounded-xl border px-4 py-2.5 text-sm ${ok ? "border-teal-200 bg-teal-50 text-teal-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}>
      {text}
    </div>
  );
}

function SaveBtn({ saving, label = "Save Changes" }: { saving: boolean; label?: string }) {
  return (
    <button type="submit" disabled={saving} className="rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition">
      {saving ? "Saving…" : label}
    </button>
  );
}

// ─── Refinable Textarea (write a draft, AI refines it on click) ──────────────

function RefinableTextarea({
  label,
  fieldType,
  value,
  onChange,
  productName,
  category,
  placeholder,
}: {
  label: string;
  fieldType: "specs" | "craftsmanship";
  value: string;
  onChange: (v: string) => void;
  productName?: string;
  category?: string;
  placeholder?: string;
}) {
  const [refining, setRefining] = useState(false);
  const [refined, setRefined] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleRefine() {
    if (!value.trim()) { setError("Write a few notes first, then click AI Generate."); return; }
    setRefining(true); setError(null);
    try {
      const res = await fetch("/api/refine-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fieldType, draft: value, productName, category }),
      });
      const data = await readApiResponse(res);
      setRefined(data.refined);
    } catch (e: any) {
      setError(e.message || "Failed to refine. Check API.");
    } finally {
      setRefining(false);
    }
  }

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <p className={lbl}>{label}</p>
        <button
          type="button"
          onClick={handleRefine}
          disabled={refining}
          className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-1 text-[11px] font-semibold text-violet-700 hover:bg-violet-100 disabled:opacity-50"
        >
          {refining ? "Refining…" : "✨ AI Generate"}
        </button>
      </div>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={4}
        placeholder={placeholder}
        className={field + " resize-none"}
      />
      {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
      {refined && (
        <div className="mt-2 rounded-xl border border-violet-200 bg-violet-50 p-3 space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-violet-700">AI-Refined Version</p>
          <p className="text-sm text-slate-700 whitespace-pre-wrap">{refined}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => { onChange(refined); setRefined(null); }}
              className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700"
            >
              Use This Version
            </button>
            <button
              type="button"
              onClick={() => setRefined(null)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Discard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Basic Info ──────────────────────────────────────────────────────────────

function BasicTab({
  productId,
  initial,
  aiData,
}: {
  productId: string;
  initial: Record<string, unknown>;
  aiData?: AiData;
}) {
  const [form, setForm] = useState({
    name: (initial.name as string) ?? "",
    slug: (initial.slug as string) ?? "",
    sku: (initial.sku as string) ?? "",
    short_description: (initial.short_description as string) ?? "",
    description: (initial.description as string) ?? "",
    material: (initial.material as string) ?? "",
    gender: (initial.gender as string) ?? "unisex",
    specs: (initial.specs as string) ?? "",
    craftsmanship: (initial.craftsmanship as string) ?? "",
    free_delivery: (initial.free_delivery as boolean) ?? false,
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [aiApplied, setAiApplied] = useState(false);

  // Apply AI data when it arrives (use EN content)
  useEffect(() => {
    if (!aiData?.en) return;
    setForm((f) => ({
      ...f,
      name: aiData.en?.name ?? f.name,
      slug: aiData.en?.slug ? slugify(aiData.en.slug) : f.slug,
      short_description: aiData.en?.short_description ?? f.short_description,
      description: aiData.en?.description ?? f.description,
    }));
    setAiApplied(true);
  }, [aiData]);

  function set(k: keyof typeof form, v: string) { setForm((f) => ({ ...f, [k]: v })); }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true); setMsg(null);
    try {
      await api(`/products/${productId}/basic-info`, "PATCH", form);
      setMsg({ text: "Basic info saved.", ok: true });
    } catch {
      setMsg({ text: "Failed to save. Check API.", ok: false });
    } finally { setSaving(false); }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {msg && <Msg text={msg.text} ok={msg.ok} />}
      {aiApplied && (
        <div className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5 text-xs text-violet-800">
          ✨ AI content applied! Review the fields below and click <strong>Save Changes</strong>.
        </div>
      )}
      <div>
        <p className={lbl}>Product Name</p>
        <input value={form.name} onChange={(e) => set("name", e.target.value)} className={field} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className={lbl}>SKU</p>
          <input value={form.sku} onChange={(e) => set("sku", e.target.value)} className={field} />
        </div>
        <div>
          <p className={lbl}>Slug (URL)</p>
          <input value={form.slug}
            onChange={(e) => set("slug", slugifyWhileTyping(e.target.value))}
            onBlur={() => set("slug", slugify(form.slug) || slugify(form.name))}
            className={field} />
          {form.slug !== ((initial.slug as string) ?? "") && (initial.slug as string) && (
            <p className="mt-1 text-[11px] text-amber-700">
              Page moves to /brand/catalog/{slugify(form.slug) || "…"} — the old URL /{initial.slug as string} will redirect (301) automatically.
            </p>
          )}
        </div>
      </div>
      <div>
        <p className={lbl}>Short Description</p>
        <input value={form.short_description} onChange={(e) => set("short_description", e.target.value)} className={field} />
      </div>
      <div>
        <p className={lbl}>Description</p>
        <textarea value={form.description} onChange={(e) => set("description", e.target.value)} rows={5} className={field + " resize-none"} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className={lbl}>Material</p>
          <input value={form.material} onChange={(e) => set("material", e.target.value)} placeholder="Full-grain leather" className={field} />
        </div>
        <div>
          <p className={lbl}>Gender</p>
          <select value={form.gender} onChange={(e) => set("gender", e.target.value)} className={field}>
            <option value="male">Men</option>
            <option value="female">Women</option>
            <option value="unisex">Unisex</option>
          </select>
        </div>
      </div>
      <RefinableTextarea
        label="Specs & Dimensions"
        fieldType="specs"
        value={form.specs}
        onChange={(v) => set("specs", v)}
        productName={form.name}
        placeholder="Write rough notes — sizes, weight, dimensions — then click AI Generate to clean it up."
      />
      <RefinableTextarea
        label="Craftsmanship & Materials"
        fieldType="craftsmanship"
        value={form.craftsmanship}
        onChange={(v) => set("craftsmanship", v)}
        productName={form.name}
        placeholder="Write rough notes — materials, how it's made — then click AI Generate to clean it up."
      />
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        <input
          type="checkbox"
          checked={form.free_delivery}
          onChange={(e) => setForm((f) => ({ ...f, free_delivery: e.target.checked }))}
          className="mt-0.5 h-4 w-4 accent-violet-600"
        />
        <span>
          <span className="block text-sm font-medium text-slate-900">Free Delivery for this product</span>
          <span className="block text-xs text-slate-500">If a customer orders this product, delivery is free for that order — regardless of the sitewide delivery fee.</span>
        </span>
      </label>
      <SaveBtn saving={saving} />
    </form>
  );
}

// ─── Categories ──────────────────────────────────────────────────────────────

function CategoryTab({ productId, initial }: { productId: string; initial: Record<string, unknown> }) {
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [selected, setSelected] = useState<string>((initial.category_id as string) ?? "");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    fetch(`${API}/categories`, { cache: "no-store" })
      .then((r) => r.ok ? r.json() : [])
      .then((d) => setCategories(Array.isArray(d) ? d : d?.categories ?? d?.data ?? []))
      .catch(() => {});
  }, []);

  async function save() {
    setSaving(true); setMsg(null);
    try {
      await api(`/products/${productId}`, "PATCH", { category_id: selected });
      setMsg({ text: "Category saved.", ok: true });
    } catch {
      setMsg({ text: "Failed. Check API.", ok: false });
    } finally { setSaving(false); }
  }

  return (
    <div className="space-y-5">
      {msg && <Msg text={msg.text} ok={msg.ok} />}
      <div>
        <p className={lbl}>Assign Category</p>
        <select value={selected} onChange={(e) => setSelected(e.target.value)} className={field}>
          <option value="">— Select category —</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        {categories.length === 0 && <p className="mt-2 text-xs text-slate-400">No categories loaded. Add categories first.</p>}
      </div>
      <button onClick={save} disabled={saving} className="rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
        {saving ? "Saving…" : "Save Category"}
      </button>
    </div>
  );
}

// ─── Variants ────────────────────────────────────────────────────────────────

type Variant = { id?: string; size: string; color: string; price: string; productionPrice?: string; stock: string; custom: boolean };

type VariantEdit = { size: string; color: string; price: string; production_price: string; stock_qty: string };

// ─── Printer Panel ───────────────────────────────────────────────────────────

type LabelPresetKey = keyof typeof LABEL_PRESETS;

function PrinterPanel({ variants, productName }: { variants: any[]; productName?: string }) {
  const supported = isPrinterSupported();
  const [connected, setConnected] = useState(false);
  const [preset, setPreset] = useState<LabelPresetKey>("medium");
  const [qty, setQty] = useState(1);
  const [showQr, setShowQr] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [printing, setPrinting] = useState<string | null>(null);

  useEffect(() => {
    setConnected(isPrinterConnected());
  }, []);

  async function connect() {
    try {
      await connectPrinter();
      setConnected(true);
      setStatus("✅ Printer connected");
    } catch (e: any) {
      setStatus(`❌ ${e.message ?? "Connection failed"}`);
    }
  }

  async function disconnect() {
    await disconnectPrinter();
    setConnected(false);
    setStatus("Disconnected");
  }

  async function calibrate() {
    try {
      await calibratePrinter();
      setStatus("✅ Calibration started — printer will feed and align.");
    } catch (e: any) {
      setStatus(`❌ ${e.message}`);
    }
  }

  async function handlePrintLabel(v: any) {
    setPrinting(v.id); setStatus(null);
    const { width_mm, height_mm } = LABEL_PRESETS[preset];
    const labelData: LabelData = {
      width_mm, height_mm,
      product_name: productName ?? "RIZZ",
      variant_name: `${v.attributes?.size ?? v.size ?? ""} / ${v.attributes?.color ?? v.color ?? ""}`,
      // Labels carry the regular price; campaign prices are temporary.
      price: v.price,
      sku: v.sku,
      barcode: v.barcode ?? v.sku,
      show_qr: showQr,
      qty,
    };
    try {
      await printLabel(labelData);
      setStatus(`✅ Printed ${qty}× label for ${labelData.variant_name}`);
    } catch (e: any) {
      setStatus(`❌ ${e.message}`);
    } finally { setPrinting(null); }
  }

  if (!supported) return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
      ⚠️ WebUSB is not supported in this browser. Use <strong>Chrome or Edge</strong> to print labels directly.
    </div>
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4">
      {/* Header row */}
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm font-semibold text-slate-700">🖨 Label Printer (Rongta RP80VI)</p>
        <div className="flex gap-2 ml-auto">
          {!connected ? (
            <button onClick={connect} className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700">
              Connect Printer
            </button>
          ) : (
            <>
              <span className="rounded-lg bg-teal-100 px-3 py-1.5 text-xs font-semibold text-teal-800">● Connected</span>
              <button onClick={calibrate} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-100">Calibrate</button>
              <button onClick={disconnect} className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100">Disconnect</button>
            </>
          )}
        </div>
      </div>

      {/* Settings */}
      <div className="flex flex-wrap gap-4 items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Label Size</p>
          <select value={preset} onChange={(e) => setPreset(e.target.value as LabelPresetKey)}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs outline-none focus:border-teal-400">
            {(Object.entries(LABEL_PRESETS) as [LabelPresetKey, typeof LABEL_PRESETS[LabelPresetKey]][]).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">Copies</p>
          <input type="number" min={1} max={100} value={qty} onChange={(e) => setQty(Number(e.target.value))}
            className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs outline-none focus:border-teal-400" />
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
          <input type="checkbox" checked={showQr} onChange={(e) => setShowQr(e.target.checked)} className="h-3.5 w-3.5" />
          Add QR code
        </label>
      </div>

      {/* Status */}
      {status && (
        <p className={`text-xs rounded-lg px-3 py-2 ${status.startsWith("❌") ? "bg-rose-50 text-rose-700 border border-rose-200" : "bg-teal-50 text-teal-800 border border-teal-200"}`}>
          {status}
        </p>
      )}

      {/* Per-variant print buttons */}
      {variants.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs text-slate-400">Click a variant to print its label:</p>
          <div className="flex flex-wrap gap-2">
            {variants.map((v) => {
              const size  = v.attributes?.size  ?? v.size  ?? "?";
              const color = v.attributes?.color ?? v.color ?? "?";
              const id = v.id ?? v.sku ?? `${size}-${color}`;
              return (
                <button
                  key={id}
                  disabled={!connected || printing === v.id}
                  onClick={() => handlePrintLabel(v)}
                  title={`Tk ${v.price}${v.sku ? ` · SKU ${v.sku}` : ""}`}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-teal-50 hover:border-teal-300 disabled:opacity-40 transition"
                >
                  {printing === v.id ? "Printing…" : `🏷 ${size} / ${color}`}
                </button>
              );
            })}
          </div>
        </div>
      )}
      <p className="text-[10px] text-slate-400">
        Mode: TSPL · Gap label · CODE128 barcode · Chrome/Edge only
        {" · "}Gap stock use করলে সেটিং ডিফল্টই ঠিক আছে। Black-mark stock হলে dev-এ জানাও।
      </p>
    </div>
  );
}

// ─── Variants Tab ─────────────────────────────────────────────────────────────

function VariantsTab({ productId, productName }: { productId: string; productName?: string }) {
  const [variants, setVariants] = useState<any[]>([]);
  const [product, setProduct] = useState<{ price: number | null; production_price: number | null } | null>(null);
  const [draft, setDraft] = useState<Variant>({ size: "39", color: "Tan", price: "", productionPrice: "", stock: "0", custom: false });
  const [edits, setEdits] = useState<Record<string, VariantEdit>>({});
  const [savingRow, setSavingRow] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [genProgress, setGenProgress] = useState<{ done: number; total: number } | null>(null);

  // Values this product's own variants already use, so they stay selectable
  // even if they were later removed from the configured option list.
  const ownSizes = useMemo(
    () => variants.map((v) => String(v.attributes?.size ?? v.size ?? "")).filter(Boolean),
    [variants],
  );
  const ownColors = useMemo(
    () => variants.map((v) => String(v.attributes?.color ?? v.color ?? "")).filter(Boolean),
    [variants],
  );
  const { sizes: SIZE_OPTIONS, colors: COLOR_OPTIONS } = useVariantOptions(ownSizes, ownColors);

  function toEdit(v: any): VariantEdit {
    return {
      size: String(v.attributes?.size ?? v.size ?? ""),
      color: String(v.attributes?.color ?? v.color ?? ""),
      price: String(v.price ?? ""),
      production_price: String(v.production_price ?? ""),
      stock_qty: String(v.stock_qty ?? v.stock ?? 0),
    };
  }

  const loadAll = useCallback(async () => {
    try {
      const [p, list] = await Promise.all([
        fetch(`${API}/products/${productId}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
        fetch(`${API}/products/${productId}/variants`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : [])),
      ]);
      if (p) setProduct({ price: p.price ?? null, production_price: p.production_price ?? null });
      const rows = Array.isArray(list) ? list : list?.variants ?? [];
      setVariants(rows);
      const init: Record<string, VariantEdit> = {};
      rows.forEach((v: any) => { if (v.id) init[v.id] = toEdit(v); });
      setEdits(init);
    } catch { /* keep what is on screen */ }
  }, [productId]);

  useEffect(() => { loadAll(); }, [loadAll]);

  const productPrice = product?.price ?? null;
  const productCost = product?.production_price ?? null;

  function replaceVariant(updated: any) {
    setVariants((vs) => vs.map((v) => (v.id === updated.id ? { ...v, ...updated } : v)));
    setEdits((ed) => ({ ...ed, [updated.id]: toEdit(updated) }));
  }

  async function addVariant() {
    if (!draft.custom && !productPrice) { setMsg({ text: "Set the Regular Price in the Price tab first (or tick Own price).", ok: false }); return; }
    if (draft.custom && !draft.price) { setMsg({ text: "Enter this variant's own price.", ok: false }); return; }
    setSaving(true); setMsg(null);
    try {
      const created = await api(`/products/${productId}/variants`, "POST", {
        sku: `RIZZ-${productId.slice(-6)}-${draft.size}-${draft.color.replace(/\s+/g, "")}-${Date.now()}`,
        variant_name: `${draft.size} / ${draft.color}`,
        // Left out = follow the product's prices.
        ...(draft.custom && draft.price ? { price: Number(draft.price) } : {}),
        ...(draft.custom && draft.productionPrice ? { production_price: Number(draft.productionPrice) } : {}),
        stock_qty: Number(draft.stock),
        attributes: { size: draft.size, color: draft.color },
        is_default: false,
        status: "ACTIVE",
      });
      setVariants((v) => [...v, created]);
      setEdits((e) => ({ ...e, [created.id]: toEdit(created) }));
      setMsg({ text: "Variant added.", ok: true });
      setDraft((d) => ({ ...d, price: "", productionPrice: "", stock: "0", custom: false }));
    } catch (e: any) {
      setMsg({ text: e?.message || "Failed. Check API.", ok: false });
    } finally { setSaving(false); }
  }

  async function saveVariant(id: string) {
    const e = edits[id];
    const v = variants.find((x) => x.id === id);
    if (!e || !v) return;
    const before = toEdit(v);
    setSavingRow(id); setMsg(null);
    try {
      // Only send a price that was actually changed, so saving stock alone
      // never turns a following variant into an own-price one.
      const body: Record<string, unknown> = {
        stock_qty: Number(e.stock_qty),
        attributes: { size: e.size, color: e.color },
        variant_name: `${e.size} / ${e.color}`,
      };
      if (e.price !== before.price) body.price = Number(e.price);
      if (e.production_price !== before.production_price) body.production_price = e.production_price === "" ? null : Number(e.production_price);
      replaceVariant(await api(`/products/${productId}/variants/${id}`, "PATCH", body));
      setMsg({ text: "Variant updated.", ok: true });
    } catch (err: any) {
      setMsg({ text: err?.message || "Failed to update variant. Check API.", ok: false });
    } finally { setSavingRow(null); }
  }

  async function resetToProduct(id: string, what: "price" | "cost") {
    setSavingRow(id); setMsg(null);
    try {
      replaceVariant(await api(`/products/${productId}/variants/${id}`, "PATCH",
        what === "price" ? { follow_product_price: true } : { follow_product_cost: true }));
      setMsg({ text: what === "price" ? "Now follows the product price." : "Now follows the product production price.", ok: true });
    } catch (err: any) {
      setMsg({ text: err?.message || "Reset failed.", ok: false });
    } finally { setSavingRow(null); }
  }

  // Rows with unsaved edits on screen: their saved values are out of date.
  const dirtyIds = variants
    .filter((v) => v.id && edits[v.id] && JSON.stringify(edits[v.id]) !== JSON.stringify(toEdit(v)))
    .map((v) => v.id as string);
  const sizePlan = planSizeVariants(variants, dirtyIds);

  /**
   * Create sizes 40–44 for every colour from its size-39 row. One request at
   * a time, so nothing races; pairs that already exist are never duplicated.
   */
  async function generateSizes() {
    const todo = sizePlan.toCreate;
    if (!todo.length) return;
    if (!confirm(
      `Create ${todo.length} variant(s) for ${sizePlan.readyColors.length} colour(s)?\n\n` +
      `Sizes ${GENERATED_SIZES[0]}–${GENERATED_SIZES[GENERATED_SIZES.length - 1]} get each colour's size ${BASE_SIZE} stock. ` +
      `Prices follow the product, unless that colour's size ${BASE_SIZE} has its own price.`,
    )) return;

    setMsg(null);
    setGenProgress({ done: 0, total: todo.length });
    let made = 0;
    try {
      for (const n of todo) {
        const created = await api(`/products/${productId}/variants`, "POST", {
          sku: `RIZZ-${productId.slice(-6)}-${n.size}-${n.color.replace(/\s+/g, "")}-${Date.now()}`,
          variant_name: `${n.size} / ${n.color}`,
          ...(n.price !== null ? { price: n.price } : {}),
          ...(n.production_price !== null ? { production_price: n.production_price } : {}),
          stock_qty: n.stock_qty,
          attributes: { size: n.size, color: n.color },
          is_default: false,
          status: "ACTIVE",
        });
        made++;
        setVariants((v) => [...v, created]);
        setEdits((e) => ({ ...e, [created.id]: toEdit(created) }));
        setGenProgress({ done: made, total: todo.length });
      }
      setMsg({ text: `Created ${made} variant(s). Check the table — you can still edit any row.`, ok: true });
    } catch {
      setMsg({ text: `Stopped after ${made} of ${todo.length}. Click Generate again to finish the rest — nothing is duplicated.`, ok: false });
    } finally {
      setGenProgress(null);
    }
  }

  async function deleteVariant(id: string) {
    if (!confirm("Delete this variant?")) return;
    try {
      await api(`/products/${productId}/variants/${id}`, "DELETE");
      setVariants((v) => v.filter((x) => x.id !== id));
    } catch { setMsg({ text: "Delete failed.", ok: false }); }
  }

  const inputCls = (own: boolean, cost = false) =>
    `w-24 rounded-lg border px-2 py-1 text-sm outline-none ${
      own ? "border-amber-300 bg-amber-50 focus:border-amber-500" : cost ? "border-amber-200 focus:border-amber-400" : "border-slate-200 focus:border-teal-400"
    }`;

  return (
    <div className="space-y-5">
      {msg && <Msg text={msg.text} ok={msg.ok} />}
      <PrinterPanel variants={variants} productName={productName} />

      <div className={`rounded-xl border px-4 py-3 text-sm ${productPrice ? "border-slate-200 bg-slate-50 text-slate-700" : "border-amber-300 bg-amber-50 text-amber-900"}`}>
        {productPrice ? (
          <>
            Product price: <b>৳{productPrice.toLocaleString()}</b>
            {productCost !== null && <> · Production: <b>৳{productCost.toLocaleString()}</b></>}
            <span className="text-slate-500"> — variants follow these (from the Price tab) unless you give one its own. Discounts are set in </span>
            <a href="/campaigns" className="font-semibold text-teal-700 hover:underline">Campaigns</a>.
          </>
        ) : (
          <>Set the <b>Regular Price</b> in the Price tab first — new variants take their price from it.</>
        )}
      </div>

      {variants.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>{["Size", "Color", "Price (৳)", "Production Cost (৳)", "Campaign now", "Stock", "Reserved", "Available", ""].map((h) => (
                <th key={h} className="px-4 py-2.5 text-left text-xs font-semibold uppercase text-slate-500">{h}</th>
              ))}</tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {variants.map((v, i) => {
                const id = v.id ?? String(i);
                const rowEdit = edits[id] ?? toEdit(v);
                const original = toEdit(v);
                const dirty = !!v.id && JSON.stringify(rowEdit) !== JSON.stringify(original);
                const ownPrice = !!v.price_override;
                const ownCost = !!v.cost_override;
                return (
                  <tr key={id}>
                    <td className="px-4 py-2.5">
                      <select
                        value={rowEdit.size}
                        onChange={(e) => setEdits((ed) => ({ ...ed, [id]: { ...rowEdit, size: e.target.value } }))}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-sm outline-none focus:border-teal-400"
                      >
                        {SIZE_OPTIONS.map((s) => <option key={s}>{s}</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-2.5">
                      <select
                        value={rowEdit.color}
                        onChange={(e) => setEdits((ed) => ({ ...ed, [id]: { ...rowEdit, color: e.target.value } }))}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-sm outline-none focus:border-teal-400"
                      >
                        {COLOR_OPTIONS.map((c) => <option key={c}>{c}</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-2.5">
                      <input type="number" value={rowEdit.price} className={inputCls(ownPrice)}
                        onChange={(e) => setEdits((ed) => ({ ...ed, [id]: { ...rowEdit, price: e.target.value } }))}
                        title={ownPrice ? "This variant has its own price" : "Follows the product price — type to give it its own"} />
                      <div className="mt-0.5 text-[10px]">
                        {ownPrice ? (
                          <button type="button" disabled={savingRow === id} onClick={() => resetToProduct(id, "price")} className="font-semibold text-amber-700 hover:underline">
                            Own price · Reset to product
                          </button>
                        ) : <span className="text-slate-400">Product price</span>}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <input type="number" placeholder="—" value={rowEdit.production_price} className={inputCls(ownCost, true)}
                        onChange={(e) => setEdits((ed) => ({ ...ed, [id]: { ...rowEdit, production_price: e.target.value } }))}
                        title="Production / manufacturing cost — used for profit calculation" />
                      <div className="mt-0.5 text-[10px]">
                        {ownCost ? (
                          <button type="button" disabled={savingRow === id} onClick={() => resetToProduct(id, "cost")} className="font-semibold text-amber-700 hover:underline">
                            Own cost · Reset to product
                          </button>
                        ) : <span className="text-slate-400">Product cost</span>}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      {v.offer_price != null ? (
                        <span className="text-emerald-700" title={v.offer_campaign?.name}>
                          <b>৳{Number(v.offer_price).toLocaleString()}</b>
                          <span className="block max-w-[9rem] truncate text-[10px] text-slate-500">{v.offer_campaign?.name}</span>
                        </span>
                      ) : <span className="text-slate-300">—</span>}
                    </td>
                    <td className="px-4 py-2.5">
                      <input
                        type="number"
                        value={rowEdit.stock_qty}
                        onChange={(e) => setEdits((ed) => ({ ...ed, [id]: { ...rowEdit, stock_qty: e.target.value } }))}
                        className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-sm outline-none focus:border-teal-400"
                        title="Physical units on the shelf, including any already spoken for"
                      />
                    </td>
                    {/* Reserved and Available are derived, never typed. */}
                    <td className="px-4 py-2.5">
                      <span
                        className={`tabular-nums text-sm font-semibold ${(v.reserved_qty ?? 0) > 0 ? "text-amber-700" : "text-slate-300"}`}
                        title="Held by online orders — still on the shelf, but sold"
                      >
                        {v.reserved_qty ?? 0}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      {(() => {
                        // Not floored at zero: an oversold pair must show as −1.
                        const available = (Number(v.stock_qty ?? 0)) - (Number(v.reserved_qty ?? 0));
                        return (
                          <span
                            className={`tabular-nums text-sm font-bold ${available < 0 ? "text-red-700" : available === 0 ? "text-rose-600" : "text-slate-900"}`}
                            title={available < 0 ? "Oversold — more units are reserved than are on the shelf" : "Stock minus reserved — what you can actually still sell"}
                          >
                            {available}
                            {available < 0 && <span className="ml-1 text-[10px] font-semibold uppercase">oversold</span>}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      {dirty && (
                        <button onClick={() => saveVariant(id)} disabled={savingRow === id} className="mr-3 text-xs font-semibold text-teal-700 hover:text-teal-900 disabled:opacity-50">
                          {savingRow === id ? "Saving…" : "Save"}
                        </button>
                      )}
                      {v.id && <button onClick={() => deleteVariant(v.id!)} className="text-xs text-rose-600 hover:text-rose-800">Delete</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Size run from size 39 — the manual Add Variant below still works as before. */}
      <div className="rounded-xl border border-violet-200 bg-violet-50 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-violet-900">
              Generate sizes {GENERATED_SIZES[0]}–{GENERATED_SIZES[GENERATED_SIZES.length - 1]} from size {BASE_SIZE}
            </p>
            <p className="mt-0.5 text-xs text-violet-800/80">
              Add one size {BASE_SIZE} row per colour with its stock, then click. Each colour gets sizes{" "}
              {GENERATED_SIZES.join(", ")} with the same stock. Prices follow the product (or that colour&apos;s own size {BASE_SIZE} price). Sizes that already exist are skipped.
            </p>
            <p className="mt-2 text-xs font-semibold text-violet-900">
              {sizePlan.toCreate.length > 0
                ? `Ready: ${sizePlan.readyColors.length} colour(s) → ${sizePlan.toCreate.length} new variant(s)`
                : sizePlan.readyColors.length > 0
                  ? "All sizes already exist for the ready colours."
                  : `No colour has a complete size ${BASE_SIZE} row yet.`}
              {sizePlan.alreadyThere > 0 && <span className="font-normal text-violet-800/70"> · {sizePlan.alreadyThere} already there</span>}
            </p>
            {sizePlan.skipped.length > 0 && (
              <ul className="mt-1 space-y-0.5 text-[11px] text-amber-800">
                {sizePlan.skipped.map((s) => (
                  <li key={s.color}>⚠ {s.color}: {s.reason}</li>
                ))}
              </ul>
            )}
          </div>
          <button
            type="button"
            onClick={generateSizes}
            disabled={!!genProgress || sizePlan.toCreate.length === 0}
            className="shrink-0 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
          >
            {genProgress ? `Creating ${genProgress.done}/${genProgress.total}…` : `⚡ Generate ${sizePlan.toCreate.length || ""} variants`}
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4">
        <p className="text-sm font-semibold text-slate-700">Add Variant</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <p className={lbl}>Size</p>
            <select value={draft.size} onChange={(e) => setDraft((d) => ({ ...d, size: e.target.value }))} className={field}>
              {SIZE_OPTIONS.map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <p className={lbl}>Color</p>
            <select value={draft.color} onChange={(e) => setDraft((d) => ({ ...d, color: e.target.value }))} className={field}>
              {COLOR_OPTIONS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <p className={lbl}>Stock Qty</p>
            <input type="number" value={draft.stock} onChange={(e) => setDraft((d) => ({ ...d, stock: e.target.value }))} placeholder="10" className={field} />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={draft.custom} onChange={(e) => setDraft((d) => ({ ...d, custom: e.target.checked }))} />
          Own price for this variant (e.g. a bigger size)
          {!draft.custom && productPrice && <span className="text-xs text-slate-400">— otherwise ৳{productPrice.toLocaleString()} from the product</span>}
        </label>
        {draft.custom && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className={lbl}>Price (BDT)</p>
              <input type="number" value={draft.price} onChange={(e) => setDraft((d) => ({ ...d, price: e.target.value }))} placeholder={productPrice ? String(productPrice) : "1850"} className={field} />
            </div>
            <div>
              <p className={lbl}>Production Cost (BDT, optional)</p>
              <input type="number" value={draft.productionPrice} onChange={(e) => setDraft((d) => ({ ...d, productionPrice: e.target.value }))} placeholder={productCost ? String(productCost) : "950"} className={field + " border-amber-200 focus:border-amber-400"} />
              <p className="mt-1 text-[11px] text-slate-400">Blank = the product&apos;s production price.</p>
            </div>
          </div>
        )}
        <button onClick={addVariant} disabled={saving} className="rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
          {saving ? "Adding…" : "+ Add Variant"}
        </button>
      </div>
    </div>
  );
}

// ─── Price ───────────────────────────────────────────────────────────────────

/**
 * The product's Regular and Production Price. Every variant follows these
 * unless it has its own. Discounts are never set here — only in Campaigns.
 */
function PriceTab({ productId, initial }: { productId: string; initial: Record<string, unknown> }) {
  const [form, setForm] = useState({
    price: String(initial.price ?? ""),
    production_price: String(initial.production_price ?? ""),
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [variants, setVariants] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);

  const load = useCallback(() => {
    fetch(`${API}/products/${productId}/variants`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : [])).then((d) => setVariants(Array.isArray(d) ? d : [])).catch(() => {});
    fetch(`${API}/products/${productId}/price-history`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : [])).then((d) => setHistory(Array.isArray(d) ? d : [])).catch(() => {});
  }, [productId]);
  useEffect(() => { load(); }, [load]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!(Number(form.price) > 0)) { setMsg({ text: "Regular Price must be more than zero.", ok: false }); return; }
    setSaving(true); setMsg(null);
    try {
      await api(`/products/${productId}`, "PATCH", {
        price: Number(form.price),
        production_price: form.production_price === "" ? undefined : Number(form.production_price),
      });
      setMsg({ text: "Saved. Variants that follow the product now use these prices; variants with their own price are unchanged.", ok: true });
      load();
    } catch (err: any) {
      setMsg({ text: err?.message || "Failed. Check API.", ok: false });
    } finally { setSaving(false); }
  }

  const price = Number(form.price) || 0;
  const cost = form.production_price === "" ? null : Number(form.production_price);
  const margin = price > 0 && cost !== null ? price - cost : null;
  const ownPrice = variants.filter((v) => v.price_override).length;
  const ownCost = variants.filter((v) => v.cost_override).length;
  const inCampaign = variants.filter((v) => v.offer_price != null).length;
  const FIELD_LABEL: Record<string, string> = { price: "Regular price", production_price: "Production price", price_override: "Own price", cost_override: "Own cost" };
  const variantName = (id: string | null) => {
    const v = variants.find((x) => x.id === id);
    return v ? `${v.attributes?.color ?? ""} ${v.attributes?.size ?? ""}`.trim() : "variant";
  };

  return (
    <form onSubmit={save} className="space-y-5">
      {msg && <Msg text={msg.text} ok={msg.ok} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className={lbl}>Regular Price (BDT)</p>
          <input type="number" value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} placeholder="1850" className={field} />
          <p className="mt-1 text-xs text-slate-400">What every variant sells for, unless it has its own price.</p>
        </div>
        <div>
          <p className={lbl}>Production Price (BDT)</p>
          <input type="number" value={form.production_price} onChange={(e) => setForm((f) => ({ ...f, production_price: e.target.value }))} placeholder="950" className={field + " border-amber-200 focus:border-amber-400"} />
          <p className="mt-1 text-xs text-slate-400">Cost per pair. Only admins see it — never the customer.</p>
        </div>
      </div>

      {margin !== null && (
        <p className={`rounded-xl border px-4 py-3 text-sm ${margin > 0 ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-800"}`}>
          Gross profit per pair at regular price: <b>৳{margin.toLocaleString()}</b>
          {price > 0 && <> ({Math.round((margin / price) * 100)}%)</>}
        </p>
      )}

      {variants.length > 0 && (
        <p className="text-xs text-slate-500">
          {variants.length} variants · {variants.length - ownPrice} follow this price · {ownPrice} with their own price
          {ownCost > 0 && <> · {ownCost} with their own cost</>}
          {inCampaign > 0 && <> · <span className="text-emerald-700">{inCampaign} in a campaign right now</span></>}
        </p>
      )}

      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
        Discounts and offer prices are set only in <a href="/campaigns" className="font-semibold text-teal-700 hover:underline">Campaigns</a>.
        A campaign never changes these prices — when it ends, the product is back at its Regular Price.
      </div>

      <SaveBtn saving={saving} label="Save Price" />

      {history.length > 0 && (
        <div className="rounded-xl border border-slate-200">
          <p className="border-b border-slate-200 px-4 py-2 text-xs font-semibold uppercase text-slate-500">Price history</p>
          <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto text-xs">
            {history.slice(0, 50).map((h) => (
              <li key={h.id} className="px-4 py-2">
                <span className="font-semibold text-slate-800">
                  {FIELD_LABEL[h.field] ?? h.field}{h.variant_id ? ` · ${variantName(h.variant_id)}` : ""}
                </span>{" "}
                <span className="text-slate-600">{h.from_value ?? "—"} → {h.to_value ?? "—"}</span>
                {h.note && <span className="text-slate-400"> · {h.note}</span>}
                <span className="block text-[10px] text-slate-400">{h.changed_by} · {new Date(h.created_at).toLocaleString("en-GB")}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </form>
  );
}

// ─── Tags ────────────────────────────────────────────────────────────────────

function TagsTab({
  productId,
  initial,
  aiData,
}: {
  productId: string;
  initial: Record<string, unknown>;
  aiData?: AiData;
}) {
  const initTags = Array.isArray(initial.tags) ? (initial.tags as string[]).join(", ") : String(initial.tags ?? "");
  const [tags, setTags] = useState(initTags);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    if (aiData?.en?.tags?.length) setTags(aiData.en.tags.join(", "));
  }, [aiData]);

  async function save(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setMsg(null);
    const parsed = tags.split(",").map((t) => t.trim()).filter(Boolean);
    try {
      await api(`/products/${productId}`, "PATCH", { tags: parsed });
      setMsg({ text: "Tags saved.", ok: true });
    } catch {
      setMsg({ text: "Failed. Check API.", ok: false });
    } finally { setSaving(false); }
  }

  const preview = tags.split(",").map((t) => t.trim()).filter(Boolean);

  return (
    <form onSubmit={save} className="space-y-5">
      {msg && <Msg text={msg.text} ok={msg.ok} />}
      <div>
        <p className={lbl}>Tags (comma-separated)</p>
        <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="leather, loafer, mens, formal, premium" className={field} />
      </div>
      {preview.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {preview.map((t) => (
            <span key={t} className="rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700">{t}</span>
          ))}
        </div>
      )}
      <SaveBtn saving={saving} label="Save Tags" />
    </form>
  );
}

// ─── SEO ─────────────────────────────────────────────────────────────────────

// ─── Images ──────────────────────────────────────────────────────────────────

function ImagesTab({ productId }: { productId: string }) {
  const [images, setImages] = useState<{ id: string; url: string; is_primary: boolean; alt?: string; color?: string | null }[]>([]);
  /** Colour names taken from this product's own variants — no free typing, so a
   *  tag can never drift from the colour the storefront actually offers. */
  const [colors, setColors] = useState<string[]>([]);
  const [newColor, setNewColor] = useState("");
  const [url, setUrl] = useState("");
  const [alt, setAlt] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  // ── Alt text editing ──
  /** What the product is, for the AI. */
  const [productInfo, setProductInfo] = useState<{ name: string; category: string; material: string }>({ name: "", category: "", material: "" });
  /** Unsaved alt text per image id. */
  const [altDrafts, setAltDrafts] = useState<Record<string, string>>({});
  const [savingAlt, setSavingAlt] = useState<string | null>(null);
  const [generating, setGenerating] = useState<Record<string, boolean>>({});
  const [bulk, setBulk] = useState<{ done: number; total: number } | null>(null);

  useEffect(() => {
    fetch(`${API}/products/${productId}/media`, { cache: "no-store" })
      .then((r) => r.ok ? r.json() : [])
      .then((d) => {
        const list = Array.isArray(d) ? d : d?.media ?? d?.images ?? [];
        setImages(list.map((m: any) => ({ id: m.id, url: m.media_url ?? m.url ?? m.image_url, is_primary: m.is_primary ?? false, alt: m.alt_text ?? m.alt, color: m.color ?? null })));
      })
      .catch(() => {});

    // The dropdown offers exactly the colours this product has variants for.
    fetch(`${API}/products/${productId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((p) => {
        setProductInfo({ name: p?.name ?? "", category: p?.category?.name ?? "", material: p?.material ?? "" });
        const list: string[] = Array.from(new Set(
          (p?.variants ?? [])
            .map((v: any) => String(v.attributes?.color ?? v.color ?? "").trim())
            .filter(Boolean),
        ));
        setColors(list.sort());
      })
      .catch(() => {});
  }, [productId]);

  /** Tag (or untag) one image with a colourway. */
  async function setImageColor(id: string, color: string) {
    setImages((imgs) => imgs.map((i) => (i.id === id ? { ...i, color: color || null } : i)));
    try {
      await api(`/products/${productId}/media/${id}`, "PATCH", { color });
      setMsg({ text: color ? `Tagged as ${color}.` : "Colour tag removed — shows for every colour.", ok: true });
    } catch {
      setMsg({ text: "Could not save the colour tag.", ok: false });
    }
  }

  async function addImage() {
    if (!url.trim()) { setMsg({ text: "URL is required.", ok: false }); return; }
    setSaving(true); setMsg(null);
    try {
      const created = await api(`/products/${productId}/media`, "POST", {
        media_url: url,
        alt_text: alt || undefined,
        media_type: "IMAGE",
        color: newColor || undefined,
      });
      setImages((imgs) => [...imgs, { id: created.id, url: created.media_url, is_primary: created.is_primary ?? false, alt: created.alt_text, color: created.color ?? null }]);
      setUrl(""); setAlt("");
      setMsg({ text: "Image added.", ok: true });
    } catch {
      setMsg({ text: "Failed. Check API.", ok: false });
    } finally { setSaving(false); }
  }

  async function uploadImage() {
    if (!file) { setMsg({ text: "Choose a file first.", ok: false }); return; }
    setUploading(true); setMsg(null);
    try {
      const created = await uploadFile(`/products/${productId}/media/upload`, file, { alt_text: alt });
      // The upload endpoint takes the file only, so the colour is tagged right
      // after — one extra call, but it keeps the upload path untouched.
      if (newColor) {
        try { await api(`/products/${productId}/media/${created.id}`, "PATCH", { color: newColor }); } catch { /* tag can be set on the card */ }
      }
      setImages((imgs) => [...imgs, { id: created.id, url: created.media_url, is_primary: created.is_primary ?? false, alt: created.alt_text, color: newColor || null }]);
      setFile(null); setAlt("");
      setMsg({ text: "Image uploaded.", ok: true });
    } catch {
      setMsg({ text: "Upload failed. Check API.", ok: false });
    } finally { setUploading(false); }
  }

  /** Ask the AI to look at one photo and write its alt text. */
  async function generateAlt(img: { id: string; url: string; color?: string | null }): Promise<string> {
    setGenerating((g) => ({ ...g, [img.id]: true }));
    try {
      const r = await fetch("/api/generate-alt-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image_url: img.url, product: productInfo, color: img.color ?? "" }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d?.alt_text) throw new Error(d?.error || "AI could not write alt text.");
      return d.alt_text as string;
    } finally {
      setGenerating((g) => ({ ...g, [img.id]: false }));
    }
  }

  async function generateAltInto(img: { id: string; url: string; color?: string | null }) {
    setMsg(null);
    try {
      const alt = await generateAlt(img);
      setAltDrafts((d) => ({ ...d, [img.id]: alt }));
      setMsg({ text: "Alt text written — check it, then Save.", ok: true });
    } catch (e: any) {
      setMsg({ text: e?.message || "AI could not write alt text.", ok: false });
    }
  }

  async function saveAlt(id: string, value?: string) {
    const alt = (value ?? altDrafts[id] ?? "").trim();
    setSavingAlt(id);
    try {
      await api(`/products/${productId}/media/${id}`, "PATCH", { alt_text: alt });
      setImages((imgs) => imgs.map((i) => (i.id === id ? { ...i, alt } : i)));
      setAltDrafts((d) => { const n = { ...d }; delete n[id]; return n; });
      if (value === undefined) setMsg({ text: "Alt text saved.", ok: true });
    } catch {
      setMsg({ text: "Could not save alt text.", ok: false });
      throw new Error("save failed");
    } finally {
      setSavingAlt(null);
    }
  }

  /** Write and save alt text for every photo that has none, one at a time. */
  async function fillMissingAlts() {
    const missing = images.filter((i) => !(i.alt ?? "").trim());
    if (missing.length === 0) return;
    setMsg(null);
    setBulk({ done: 0, total: missing.length });
    let ok = 0;
    for (const img of missing) {
      try {
        const alt = await generateAlt(img);
        await saveAlt(img.id, alt);
        ok++;
      } catch { /* keep going; reported below */ }
      setBulk((b) => (b ? { ...b, done: b.done + 1 } : b));
    }
    setBulk(null);
    setMsg({
      text: ok === missing.length ? `Alt text written for ${ok} photo${ok === 1 ? "" : "s"}.` : `${ok} of ${missing.length} done — try the rest again.`,
      ok: ok === missing.length,
    });
  }

  async function setPrimary(id: string) {
    try {
      await api(`/products/${productId}/media/${id}`, "PATCH", { is_primary: true });
      setImages((imgs) => imgs.map((i) => ({ ...i, is_primary: i.id === id })));
    } catch { setMsg({ text: "Failed to set primary.", ok: false }); }
  }

  async function deleteImage(id: string) {
    if (!confirm("Delete this image?")) return;
    try {
      await api(`/products/${productId}/media/${id}`, "DELETE");
      setImages((imgs) => imgs.filter((i) => i.id !== id));
    } catch { setMsg({ text: "Delete failed.", ok: false }); }
  }

  return (
    <div className="space-y-5">
      {msg && <Msg text={msg.text} ok={msg.ok} />}
      {images.length > 0 && (() => {
        const missingCount = images.filter((i) => !(i.alt ?? "").trim()).length;
        return (
          <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${missingCount ? "border-amber-200 bg-amber-50 text-amber-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>
            <span>
              {missingCount
                ? `${missingCount} of ${images.length} photo${images.length === 1 ? "" : "s"} have no alt text.`
                : `All ${images.length} photos have alt text.`}
              {bulk && ` Writing… ${bulk.done}/${bulk.total}`}
            </span>
            {missingCount > 0 && (
              <button onClick={fillMissingAlts} disabled={!!bulk || !productInfo.name}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
                {bulk ? "Writing…" : "✨ Write missing alt text with AI"}
              </button>
            )}
          </div>
        );
      })()}
      {images.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {images.map((img) => (
            <div key={img.id} className={`relative rounded-xl border overflow-hidden ${img.is_primary ? "border-teal-400 ring-2 ring-teal-200" : "border-slate-200"}`}>
              <img src={img.url} alt={img.alt ?? ""} className="aspect-square w-full object-cover" />
              {img.is_primary && (
                <div className="absolute top-2 left-2 rounded-full bg-teal-500 px-2 py-0.5 text-[10px] font-bold text-white">PRIMARY</div>
              )}
              {img.color && (
                <div className="absolute top-2 right-2 rounded-full bg-slate-900/85 px-2 py-0.5 text-[10px] font-bold text-white">{img.color}</div>
              )}
              <div className="bg-white border-t border-slate-200 p-1.5 space-y-1.5">
                {/* Alt text — editable any time, not just at upload. */}
                {(() => {
                  const value = altDrafts[img.id] ?? img.alt ?? "";
                  const dirty = altDrafts[img.id] !== undefined && altDrafts[img.id] !== (img.alt ?? "");
                  const empty = !value.trim();
                  return (
                    <div>
                      <div className="mb-0.5 flex items-center justify-between">
                        <span className={`text-[10px] font-semibold uppercase tracking-wide ${empty ? "text-rose-600" : "text-slate-400"}`}>
                          {empty ? "No alt text" : "Alt text"}
                        </span>
                        <span className={`text-[10px] tabular-nums ${value.length > 125 ? "text-rose-600" : "text-slate-400"}`}>{value.length}/125</span>
                      </div>
                      <textarea
                        value={value}
                        onChange={(e) => setAltDrafts((d) => ({ ...d, [img.id]: e.target.value }))}
                        rows={3}
                        placeholder="Describe the photo: product, colour, view"
                        className={`w-full resize-none rounded-lg border px-2 py-1 text-[11px] leading-snug outline-none focus:border-teal-400 ${empty ? "border-rose-200 bg-rose-50/40" : "border-slate-200"}`}
                      />
                      <div className="mt-1 flex gap-1">
                        <button type="button" onClick={() => generateAltInto(img)} disabled={!!generating[img.id] || !!bulk || !productInfo.name}
                          title="Let AI look at the photo and write the alt text"
                          className="flex-1 rounded-lg bg-violet-50 py-1 text-[11px] font-medium text-violet-700 hover:bg-violet-100 disabled:opacity-50">
                          {generating[img.id] ? "Writing…" : "✨ AI"}
                        </button>
                        <button type="button" onClick={() => saveAlt(img.id).catch(() => {})} disabled={!dirty || savingAlt === img.id}
                          className="flex-1 rounded-lg bg-teal-600 py-1 text-[11px] font-semibold text-white hover:bg-teal-500 disabled:bg-slate-100 disabled:text-slate-400">
                          {savingAlt === img.id ? "Saving…" : dirty ? "Save" : "Saved"}
                        </button>
                      </div>
                    </div>
                  );
                })()}
                {/* Which colourway this photo shows. The storefront switches the
                    gallery to it when the customer picks that colour. */}
                <select
                  value={img.color ?? ""}
                  onChange={(e) => setImageColor(img.id, e.target.value)}
                  className={`w-full rounded-lg border px-2 py-1 text-[11px] outline-none ${img.color ? "border-slate-900 font-semibold text-slate-900" : "border-slate-200 text-slate-500"}`}
                  title="Tag this image to a colour so it shows when that colour is selected"
                >
                  <option value="">Every colour</option>
                  {colors.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <div className="flex gap-1">
                  {!img.is_primary && (
                    <button onClick={() => setPrimary(img.id)} className="flex-1 rounded-lg bg-slate-100 py-1 text-[11px] font-medium hover:bg-teal-50">Set Primary</button>
                  )}
                  <button onClick={() => deleteImage(img.id)} className="flex-1 rounded-lg bg-rose-50 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-100">Delete</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
        <p className="text-sm font-semibold text-slate-700">Upload Image</p>
        <div>
          <p className={lbl}>Choose File</p>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className={field}
          />
        </div>
        <div>
          <p className={lbl}>Alt Text</p>
          <input value={alt} onChange={(e) => setAlt(e.target.value)} placeholder="Men's tan loafer side view" className={field} />
        </div>
        <div>
          <p className={lbl}>Colour</p>
          <select value={newColor} onChange={(e) => setNewColor(e.target.value)} className={field}>
            <option value="">Every colour (no tag)</option>
            {colors.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <p className="mt-1 text-[11px] text-slate-400">
            {colors.length === 0
              ? "Add variants with colours first, then images can be tagged to them."
              : "Tagged images show on the storefront when that colour is selected. Untagged ones always show."}
          </p>
        </div>
        <button onClick={uploadImage} disabled={uploading || !file} className="rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
          {uploading ? "Uploading…" : "↑ Upload Image"}
        </button>
      </div>

      <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-slate-400">
        <div className="h-px flex-1 bg-slate-200" />
        or
        <div className="h-px flex-1 bg-slate-200" />
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
        <p className="text-sm font-semibold text-slate-700">Add Image by URL</p>
        <div>
          <p className={lbl}>Image URL</p>
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://cdn.example.com/product.jpg" className={field} />
        </div>
        <div>
          <p className={lbl}>Alt Text</p>
          <input value={alt} onChange={(e) => setAlt(e.target.value)} placeholder="Men's tan loafer side view" className={field} />
        </div>
        <button onClick={addImage} disabled={saving} className="rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
          {saving ? "Adding…" : "+ Add Image"}
        </button>
      </div>
    </div>
  );
}

// ─── Videos ──────────────────────────────────────────────────────────────────

function VideosTab({ productId }: { productId: string }) {
  const [videos, setVideos] = useState<{ id: string; url: string; title?: string }[]>([]);
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  useEffect(() => {
    fetch(`${API}/products/${productId}/media?type=video`, { cache: "no-store" })
      .then((r) => r.ok ? r.json() : [])
      .then((d) => {
        const list = Array.isArray(d) ? d : d?.media ?? d?.videos ?? [];
        setVideos(list.filter((m: any) => m.media_type === "VIDEO").map((m: any) => ({ id: m.id, url: m.media_url ?? m.url, title: m.title })));
      })
      .catch(() => {});
  }, [productId]);

  async function addVideo() {
    if (!url.trim()) { setMsg({ text: "URL is required.", ok: false }); return; }
    setSaving(true); setMsg(null);
    try {
      const created = await api(`/products/${productId}/media`, "POST", {
        media_url: url,
        title: title || undefined,
        media_type: "VIDEO",
      });
      setVideos((v) => [...v, { id: created.id, url: created.media_url, title: created.title }]);
      setUrl(""); setTitle("");
      setMsg({ text: "Video added.", ok: true });
    } catch {
      setMsg({ text: "Failed. Check API.", ok: false });
    } finally { setSaving(false); }
  }

  async function uploadVideo() {
    if (!file) { setMsg({ text: "Choose a file first.", ok: false }); return; }
    setUploading(true); setMsg(null);
    try {
      const created = await uploadFile(`/products/${productId}/media/upload`, file, { title });
      setVideos((v) => [...v, { id: created.id, url: created.media_url, title: created.title }]);
      setFile(null); setTitle("");
      setMsg({ text: "Video uploaded.", ok: true });
    } catch {
      setMsg({ text: "Upload failed. Check API.", ok: false });
    } finally { setUploading(false); }
  }

  async function deleteVideo(id: string) {
    if (!confirm("Delete this video?")) return;
    try {
      await api(`/products/${productId}/media/${id}`, "DELETE");
      setVideos((v) => v.filter((x) => x.id !== id));
    } catch { setMsg({ text: "Delete failed.", ok: false }); }
  }

  return (
    <div className="space-y-5">
      {msg && <Msg text={msg.text} ok={msg.ok} />}
      {videos.length > 0 && (
        <div className="space-y-2">
          {videos.map((v) => (
            <div key={v.id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3 gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 truncate">{v.title || "Video"}</p>
                <p className="text-xs text-slate-400 truncate">{(v as any).media_url ?? v.url}</p>
              </div>
              <button onClick={() => deleteVideo(v.id)} className="shrink-0 text-xs text-rose-600 hover:text-rose-800">Delete</button>
            </div>
          ))}
        </div>
      )}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
        <p className="text-sm font-semibold text-slate-700">Upload Video File</p>
        <div>
          <p className={lbl}>Choose File</p>
          <input type="file" accept="video/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className={field} />
        </div>
        <div>
          <p className={lbl}>Title</p>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Product showcase video" className={field} />
        </div>
        <button onClick={uploadVideo} disabled={uploading || !file} className="rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
          {uploading ? "Uploading…" : "↑ Upload Video"}
        </button>
      </div>

      <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-slate-400">
        <div className="h-px flex-1 bg-slate-200" />
        or
        <div className="h-px flex-1 bg-slate-200" />
      </div>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
        <p className="text-sm font-semibold text-slate-700">Add Video by Link</p>
        <div>
          <p className={lbl}>Video URL (YouTube / Vimeo / direct)</p>
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://youtube.com/watch?v=..." className={field} />
        </div>
        <button onClick={addVideo} disabled={saving} className="rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
          {saving ? "Adding…" : "+ Add Video"}
        </button>
      </div>
    </div>
  );
}

// ─── FAQ ─────────────────────────────────────────────────────────────────────

type FaqItem = { id?: string; question: string; answer: string; lang_code?: string };

function FaqTab({ productId, aiData }: { productId: string; aiData?: AiData }) {
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [editing, setEditing] = useState<FaqItem | null>(null);
  const [draft, setDraft] = useState<FaqItem>({ question: "", answer: "", lang_code: "en" });
  const [mode, setMode] = useState<"create" | "edit">("create");
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState<"en" | "bn" | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  async function importAiFaqs(lang: "en" | "bn") {
    const faqList = aiData?.[lang]?.faq ?? [];
    if (!faqList.length) return;
    setImporting(lang); setMsg(null);
    try {
      const created: FaqItem[] = [];
      for (const item of faqList) {
        const result = await api(`/products/${productId}/faqs`, "POST", { ...item, lang_code: lang });
        created.push(result);
      }
      setFaqs((f) => [...f, ...created]);
      setMsg({ text: `✅ ${created.length} AI FAQs (${lang.toUpperCase()}) imported successfully!`, ok: true });
    } catch {
      setMsg({ text: "Failed to import FAQs. Check API.", ok: false });
    } finally { setImporting(null); }
  }

  useEffect(() => {
    fetch(`${API}/products/${productId}/faqs`, { cache: "no-store" })
      .then((r) => r.ok ? r.json() : [])
      .then((d) => setFaqs(Array.isArray(d) ? d : d?.faqs ?? []))
      .catch(() => {});
  }, [productId]);

  function openEdit(faq: FaqItem) { setEditing(faq); setDraft({ ...faq, lang_code: faq.lang_code ?? "en" }); setMode("edit"); }
  function openCreate() { setEditing(null); setDraft({ question: "", answer: "", lang_code: "en" }); setMode("create"); }

  async function save() {
    if (!draft.question || !draft.answer) { setMsg({ text: "Question and answer are required.", ok: false }); return; }
    setSaving(true); setMsg(null);
    try {
      if (mode === "create") {
        const created = await api(`/products/${productId}/faqs`, "POST", draft);
        setFaqs((f) => [...f, created]);
        setMsg({ text: "FAQ added.", ok: true }); openCreate();
      } else if (editing?.id) {
        const updated = await api(`/products/${productId}/faqs/${editing.id}`, "PATCH", draft);
        setFaqs((f) => f.map((x) => (x.id === editing.id ? updated : x)));
        setMsg({ text: "FAQ updated.", ok: true }); openCreate();
      }
    } catch {
      setMsg({ text: "Failed. Check API.", ok: false });
    } finally { setSaving(false); }
  }

  async function deleteFaq(id: string) {
    if (!confirm("Delete this FAQ?")) return;
    try {
      await api(`/products/${productId}/faqs/${id}`, "DELETE");
      setFaqs((f) => f.filter((x) => x.id !== id));
    } catch { setMsg({ text: "Delete failed.", ok: false }); }
  }

  return (
    <div className="space-y-5">
      {msg && <Msg text={msg.text} ok={msg.ok} />}
      {(["en", "bn"] as const).map((lang) => {
        const faqList = aiData?.[lang]?.faq ?? [];
        if (faqList.length === 0) return null;
        return (
          <div key={lang} className="rounded-xl border border-violet-200 bg-violet-50 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-violet-900">✨ AI-Generated FAQs ({lang === "en" ? "English" : "Bangla"}) Ready</p>
                <p className="text-xs text-violet-600 mt-0.5">{faqList.length} FAQs — একবারে সব import করো</p>
              </div>
              <button
                onClick={() => importAiFaqs(lang)}
                disabled={importing === lang}
                className="shrink-0 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700 disabled:opacity-60"
              >
                {importing === lang ? "Importing…" : `Import ${faqList.length} FAQs`}
              </button>
            </div>
            <div className="mt-3 space-y-2">
              {faqList.map((f, i) => (
                <div key={i} className="rounded-lg bg-white border border-violet-100 px-3 py-2">
                  <p className="text-xs font-semibold text-slate-800">Q: {f.question}</p>
                  <p className="text-xs text-slate-500 mt-0.5">A: {f.answer}</p>
                </div>
              ))}
            </div>
          </div>
        );
      })}
      {faqs.length > 0 && (
        <div className="space-y-2">
          {faqs.map((faq, i) => (
            <div key={faq.id ?? i} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${faq.lang_code === "bn" ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                      {(faq.lang_code ?? "en").toUpperCase()}
                    </span>
                  </div>
                  <p className="font-medium text-slate-900 text-sm">{faq.question}</p>
                  <p className="mt-1 text-xs text-slate-500 line-clamp-2">{faq.answer}</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button onClick={() => openEdit(faq)} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50">Edit</button>
                  {faq.id && <button onClick={() => deleteFaq(faq.id!)} className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100">Delete</button>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
        <p className="text-sm font-semibold text-slate-700">{mode === "create" ? "Add FAQ" : "Edit FAQ"}</p>
        <div>
          <p className={lbl}>Language</p>
          <select value={draft.lang_code ?? "en"} onChange={(e) => setDraft((d) => ({ ...d, lang_code: e.target.value }))} className={field}>
            <option value="en">English</option>
            <option value="bn">Bangla</option>
          </select>
        </div>
        <div>
          <p className={lbl}>Question</p>
          <input value={draft.question} onChange={(e) => setDraft((d) => ({ ...d, question: e.target.value }))} placeholder="Is this available in wide fit?" className={field} />
        </div>
        <div>
          <p className={lbl}>Answer</p>
          <textarea value={draft.answer} onChange={(e) => setDraft((d) => ({ ...d, answer: e.target.value }))} rows={3} placeholder="Yes, we offer wide fit in sizes 42–44..." className={field + " resize-none"} />
        </div>
        <div className="flex gap-3">
          <button onClick={save} disabled={saving} className="rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
            {saving ? "Saving…" : mode === "create" ? "+ Add FAQ" : "Save Changes"}
          </button>
          {mode === "edit" && <button onClick={openCreate} className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium hover:bg-slate-50">Cancel</button>}
        </div>
      </div>
    </div>
  );
}

// ─── Reviews ─────────────────────────────────────────────────────────────────

type Review = {
  id: string;
  customer_name: string;
  customer_image_url?: string | null;
  comment?: string | null;
  rating?: number | null;
  status: string;
};

function StarPicker({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" onClick={() => onChange(n)} className="text-xl leading-none">
          <span className={n <= value ? "text-amber-400" : "text-slate-300"}>★</span>
        </button>
      ))}
    </div>
  );
}

function ReviewsTab({ productId }: { productId: string }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [draft, setDraft] = useState({ customer_name: "", comment: "", rating: 5, customer_image_url: "" });

  useEffect(() => {
    fetch(`${API}/reviews?productId=${productId}`, { cache: "no-store" })
      .then((r) => r.ok ? r.json() : [])
      .then((d) => setReviews(Array.isArray(d) ? d : d?.reviews ?? d?.data ?? []))
      .catch(() => {});
  }, [productId]);

  async function handleImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const result = await uploadFile("/uploads", file);
      setDraft((d) => ({ ...d, customer_image_url: result.url }));
    } catch {
      setMsg({ text: "Image upload failed.", ok: false });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function addReview() {
    if (!draft.customer_name.trim()) { setMsg({ text: "Customer name is required.", ok: false }); return; }
    setSaving(true); setMsg(null);
    try {
      const created = await api(`/products/${productId}/reviews`, "POST", {
        customer_name: draft.customer_name,
        comment: draft.comment || undefined,
        rating: draft.rating,
        customer_image_url: draft.customer_image_url || undefined,
        status: "active",
      });
      setReviews((r) => [created, ...r]);
      setDraft({ customer_name: "", comment: "", rating: 5, customer_image_url: "" });
      setMsg({ text: "Review added.", ok: true });
    } catch {
      setMsg({ text: "Failed. Check API.", ok: false });
    } finally { setSaving(false); }
  }

  async function toggleStatus(r: Review) {
    const next = r.status === "active" ? "inactive" : "active";
    try {
      await api(`/reviews/${r.id}`, "PATCH", { status: next });
      setReviews((rs) => rs.map((x) => (x.id === r.id ? { ...x, status: next } : x)));
    } catch { setMsg({ text: "Failed to update status.", ok: false }); }
  }

  async function deleteReview(id: string) {
    if (!confirm("Delete this review?")) return;
    try {
      await api(`/reviews/${id}`, "DELETE");
      setReviews((r) => r.filter((x) => x.id !== id));
    } catch { setMsg({ text: "Delete failed.", ok: false }); }
  }

  return (
    <div className="space-y-5">
      {msg && <Msg text={msg.text} ok={msg.ok} />}

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4">
        <p className="text-sm font-semibold text-slate-700">Add Customer Review</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className={lbl}>Customer Name</p>
            <input value={draft.customer_name} onChange={(e) => setDraft((d) => ({ ...d, customer_name: e.target.value }))} placeholder="Rafiqul H." className={field} />
          </div>
          <div>
            <p className={lbl}>Rating</p>
            <StarPicker value={draft.rating} onChange={(v) => setDraft((d) => ({ ...d, rating: v }))} />
          </div>
        </div>
        <div>
          <p className={lbl}>Review Text</p>
          <textarea value={draft.comment} onChange={(e) => setDraft((d) => ({ ...d, comment: e.target.value }))} rows={3} placeholder="Exceptional quality..." className={field + " resize-none"} />
        </div>
        <div>
          <p className={lbl}>Customer Photo (optional)</p>
          <div className="flex items-center gap-3">
            {draft.customer_image_url && (
              <img src={draft.customer_image_url} alt="" className="h-10 w-10 rounded-full object-cover border border-slate-200" />
            )}
            <label className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer transition">
              {uploading ? "Uploading…" : draft.customer_image_url ? "Change Photo" : "Upload Photo"}
              <input type="file" accept="image/*" onChange={handleImage} disabled={uploading} className="hidden" />
            </label>
          </div>
        </div>
        <button onClick={addReview} disabled={saving} className="rounded-xl bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">
          {saving ? "Adding…" : "+ Add Review"}
        </button>
      </div>

      {reviews.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center text-sm text-slate-400">
          No reviews for this product yet.
        </div>
      ) : (
        reviews.map((r) => (
          <div key={r.id} className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-1 min-w-0 gap-3">
                {r.customer_image_url && (
                  <img src={r.customer_image_url} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover border border-slate-200" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-medium text-sm text-slate-900">{r.customer_name}</span>
                    <span className="text-amber-400 text-xs">{"★".repeat(r.rating ?? 0)}{"☆".repeat(5 - (r.rating ?? 0))}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${r.status === "active" ? "bg-teal-100 text-teal-800" : "bg-slate-100 text-slate-500"}`}>{r.status}</span>
                  </div>
                  <p className="text-sm text-slate-600">{r.comment}</p>
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                <button onClick={() => toggleStatus(r)} className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${r.status === "active" ? "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100" : "border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100"}`}>
                  {r.status === "active" ? "Deactivate" : "Activate"}
                </button>
                <button onClick={() => deleteReview(r.id)} className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100">Delete</button>
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

// ─── Translations (Bangla) ───────────────────────────────────────────────────

function TranslationTab({
  productId,
  aiData,
}: {
  productId: string;
  aiData?: AiData;
}) {
  const [langTab, setLangTab] = useState<"bn">("bn");
  const [form, setForm] = useState({
    name: "",
    short_description: "",
    description: "",
    seo_title: "",
    seo_description: "",
  });
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [aiApplied, setAiApplied] = useState(false);
  const [existingId, setExistingId] = useState<string | null>(null);

  // Load existing BN translation
  useEffect(() => {
    setLoading(true);
    fetch(`${API}/products/${productId}/translations`, { cache: "no-store" })
      .then((r) => r.ok ? r.json() : [])
      .then((d) => {
        const list: any[] = Array.isArray(d) ? d : d?.translations ?? [];
        const bn = list.find((t: any) => t.lang_code === "bn");
        if (bn) {
          setExistingId(bn.id ?? null);
          setForm({
            name: bn.name ?? "",
            short_description: bn.short_description ?? "",
            description: bn.description ?? "",
            seo_title: bn.seo_title ?? "",
            seo_description: bn.seo_description ?? "",
          });
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [productId]);

  // Apply AI BN content when aiData changes
  useEffect(() => {
    if (!aiData?.bn) return;
    setForm((f) => ({
      name: aiData.bn?.name ?? f.name,
      short_description: aiData.bn?.short_description ?? f.short_description,
      description: aiData.bn?.description ?? f.description,
      seo_title: aiData.bn?.meta_title ?? f.seo_title,
      seo_description: aiData.bn?.meta_description ?? f.seo_description,
    }));
    setAiApplied(true);
  }, [aiData]);

  function set(k: keyof typeof form, v: string) { setForm((f) => ({ ...f, [k]: v })); }

  async function save(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setMsg(null);
    try {
      const payload = { ...form, lang_code: "bn" };
      if (existingId) {
        await api(`/products/${productId}/translations/bn`, "PATCH", payload);
      } else {
        const created = await api(`/products/${productId}/translations`, "POST", payload);
        setExistingId(created?.id ?? null);
      }
      setMsg({ text: "বাংলা translation saved ✅", ok: true });
    } catch {
      setMsg({ text: "Failed to save. Check API.", ok: false });
    } finally { setSaving(false); }
  }

  if (loading) return <p className="text-sm text-slate-400 py-4">Loading translations…</p>;

  return (
    <form onSubmit={save} className="space-y-5">
      {msg && <Msg text={msg.text} ok={msg.ok} />}
      {aiApplied && (
        <div className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-2.5 text-xs text-violet-800">
          ✨ AI বাংলা content applied! Review করো এবং <strong>Save Translation</strong> চাপো।
        </div>
      )}
      {!aiData?.bn && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
          💡 উপরের <strong>Generate AI Content</strong> বাটনে চাপলে বাংলা content automatically fill হবে।
        </div>
      )}

      <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wide">
        <span className="text-lg">🇧🇩</span> বাংলা (Bengali) Translation
      </div>

      <div>
        <p className={lbl}>নাম (Name)</p>
        <input value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="যেমন: প্রিমিয়াম চামড়ার লোফার" className={field} />
      </div>
      <div>
        <p className={lbl}>সংক্ষিপ্ত বিবরণ (Short Description)</p>
        <input value={form.short_description} onChange={(e) => set("short_description", e.target.value)} placeholder="২-৩ বাক্যে পণ্যের বিবরণ" className={field} />
      </div>
      <div>
        <p className={lbl}>বিস্তারিত বিবরণ (Description)</p>
        <textarea value={form.description} onChange={(e) => set("description", e.target.value)} rows={6} placeholder="পণ্যের বিস্তারিত বিবরণ লিখুন…" className={field + " resize-none"} />
      </div>

      <div className="border-t border-slate-200 pt-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-3">🔍 বাংলা SEO</p>
        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between">
              <p className={lbl}>Meta Title (বাংলা)</p>
              <span className={`text-xs ${form.seo_title.length > 60 ? "text-rose-500" : "text-slate-400"}`}>{form.seo_title.length}/60</span>
            </div>
            <input value={form.seo_title} onChange={(e) => set("seo_title", e.target.value)} placeholder="যেমন: বাংলাদেশের সেরা চামড়ার জুতা | RIZZ Leather" className={field} />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <p className={lbl}>Meta Description (বাংলা)</p>
              <span className={`text-xs ${form.seo_description.length > 160 ? "text-rose-500" : "text-slate-400"}`}>{form.seo_description.length}/160</span>
            </div>
            <textarea value={form.seo_description} onChange={(e) => set("seo_description", e.target.value)} rows={3} placeholder="বাংলায় meta description লিখুন..." className={field + " resize-none"} />
          </div>
        </div>
      </div>

      {(form.seo_title || form.name) && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-400">rizzleather.com/brand/catalog/...?lang=bn</p>
          <p className="mt-0.5 text-base text-blue-700 truncate">{form.seo_title || form.name}</p>
          <p className="mt-0.5 text-sm text-slate-600 line-clamp-2">{form.seo_description || form.short_description || "No description."}</p>
        </div>
      )}

      <SaveBtn saving={saving} label="Save Translation" />
    </form>
  );
}

// --- Status -----------------------------------------------------------------

function StatusTab({ productId, initial }: { productId: string; initial: Record<string, unknown> }) {
  const [form, setForm] = useState({
    status: ((initial.status as string) ?? "DRAFT").toUpperCase(),
    is_published: Boolean(initial.is_published),
    is_featured: Boolean(initial.is_featured),
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setMsg(null);
    try {
      await api(`/products/${productId}`, "PATCH", form);
      setMsg({ text: "Status saved.", ok: true });
    } catch {
      setMsg({ text: "Failed. Check API.", ok: false });
    } finally { setSaving(false); }
  }

  const STATUS_OPTS = [
    { value: "ACTIVE", label: "Active", desc: "Visible in the store catalog." },
    { value: "DRAFT", label: "Draft", desc: "Hidden from customers, editing in progress." },
    { value: "ARCHIVED", label: "Archived", desc: "Removed from store but data is kept." },
  ];

  return (
    <form onSubmit={save} className="space-y-5">
      {msg && <Msg text={msg.text} ok={msg.ok} />}
      <div>
        <p className={lbl}>Product Status</p>
        <div className="space-y-2">
          {STATUS_OPTS.map((opt) => (
            <label key={opt.value} className={`flex items-start gap-3 rounded-xl border p-4 cursor-pointer transition ${form.status === opt.value ? "border-teal-300 bg-teal-50" : "border-slate-200 bg-white hover:border-slate-300"}`}>
              <input type="radio" name="status" value={opt.value} checked={form.status === opt.value} onChange={() => setForm((f) => ({ ...f, status: opt.value }))} className="mt-0.5" />
              <div>
                <p className="font-semibold text-sm text-slate-900">{opt.label}</p>
                <p className="text-xs text-slate-500">{opt.desc}</p>
              </div>
            </label>
          ))}
        </div>
      </div>
      <div className="space-y-2 pt-2 border-t border-slate-200">
        <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 cursor-pointer hover:bg-slate-50">
          <input type="checkbox" checked={form.is_published} onChange={(e) => setForm((f) => ({ ...f, is_published: e.target.checked }))} className="h-4 w-4" />
          <div>
            <p className="text-sm font-semibold text-slate-900">Published</p>
            <p className="text-xs text-slate-500">Show on storefront (requires Active status).</p>
          </div>
        </label>
        <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 cursor-pointer hover:bg-slate-50">
          <input type="checkbox" checked={form.is_featured} onChange={(e) => setForm((f) => ({ ...f, is_featured: e.target.checked }))} className="h-4 w-4" />
          <div>
            <p className="text-sm font-semibold text-slate-900">Featured</p>
            <p className="text-xs text-slate-500">Show in homepage featured products section.</p>
          </div>
        </label>
      </div>
      <SaveBtn saving={saving} label="Save Status" />
    </form>
  );
}

// --- Root -------------------------------------------------------------------

export default function ProductTabs({
  productId,
  initialData,
}: {
  productId: string;
  initialData: Record<string, unknown>;
}) {
  const [activeTab, setActiveTab] = useState<TabId>("basic");
  const [aiData, setAiData] = useState<AiData | undefined>(undefined);

  const handleAiGenerated = useCallback((data: AiData) => {
    setAiData(data);
  }, []);

  return (
    <div>
      <AiGenerateBar
        productId={productId}
        productName={initialData.name as string | undefined}
        onGenerated={handleAiGenerated}
      />

      <div className="flex gap-1.5 flex-wrap mb-6">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-full border px-4 py-1.5 text-xs font-semibold transition ${
              activeTab === tab.id
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-400"
            }`}
          >
            {tab.label}
            {aiData && ["basic", "seo", "tags", "faq", "translations"].includes(tab.id) && (
              <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-violet-500 align-middle" title="AI content available" />
            )}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        {activeTab === "basic"        && <BasicTab       productId={productId} initial={initialData} aiData={aiData} />}
        {activeTab === "category"     && <CategoryTab    productId={productId} initial={initialData} />}
        {activeTab === "variants"     && <VariantsTab    productId={productId} productName={initialData.name as string | undefined} />}
        {activeTab === "price"        && <PriceTab       productId={productId} initial={initialData} />}
        {activeTab === "tags"         && <TagsTab        productId={productId} initial={initialData} aiData={aiData} />}
        {activeTab === "seo"          && <SeoTab         productId={productId} initial={initialData} aiData={aiData} />}
        {activeTab === "translations" && <TranslationTab productId={productId} aiData={aiData} />}
        {activeTab === "images"       && <ImagesTab      productId={productId} />}
        {activeTab === "videos"       && <VideosTab      productId={productId} />}
        {activeTab === "faq"          && <FaqTab         productId={productId} aiData={aiData} />}
        {activeTab === "reviews"      && <ReviewsTab     productId={productId} />}
        {activeTab === "status"       && <StatusTab      productId={productId} initial={initialData} />}
      </div>
    </div>
  );
}
