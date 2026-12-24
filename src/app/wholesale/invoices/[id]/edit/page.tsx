"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import WholesaleInvoiceForm from "@/components/wholesale-invoice-form";
import { WInvoice, call } from "@/lib/wholesale";

export default function EditWholesaleInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [inv, setInv] = useState<WInvoice | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { call<WInvoice>(`/wholesale/invoices/${id}`).then(setInv).catch((e) => setError(e.message)); }, [id]);
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="rounded-2xl bg-slate-950 px-6 py-5 text-white">
          <Link href={`/wholesale/invoices/${id}`} className="text-xs text-teal-400 hover:text-teal-300">← Back to invoice</Link>
          <h1 className="mt-1 text-2xl font-semibold">Edit {inv?.invoice_number ?? "invoice"}</h1>
        </header>
        {error && <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</p>}
        {inv && inv.status === "cancelled" && <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm">This invoice is cancelled and cannot be edited.</p>}
        {inv && inv.status !== "cancelled" && <WholesaleInvoiceForm invoice={inv} />}
        {!inv && !error && <div className="h-64 animate-pulse rounded-2xl bg-slate-100" />}
      </div>
    </div>
  );
}
