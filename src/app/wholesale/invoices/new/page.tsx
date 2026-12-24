"use client";

import Link from "next/link";
import WholesaleInvoiceForm from "@/components/wholesale-invoice-form";

export default function NewWholesaleInvoicePage() {
  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="rounded-2xl bg-slate-950 px-6 py-5 text-white">
          <Link href="/wholesale/invoices" className="text-xs text-teal-400 hover:text-teal-300">← All invoices</Link>
          <h1 className="mt-1 text-2xl font-semibold">Generate Wholesale Invoice</h1>
        </header>
        <WholesaleInvoiceForm />
      </div>
    </div>
  );
}
