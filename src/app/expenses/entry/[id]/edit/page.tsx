"use client";

import { useRouter } from "next/navigation";
import { use } from "react";
import { ExpenseForm, MachineForm, PurchaseForm, TransportForm } from "@/components/expenses/entry-forms";
import { WithSetup } from "@/components/expenses/frame";
import { ErrorBox, Page, Skeleton } from "@/components/expenses/ui";
import { type Entry, useLoad } from "@/lib/expenses";

const FORMS: Record<string, typeof PurchaseForm> = { expense: ExpenseForm, purchase: PurchaseForm, machine: MachineForm, transport: TransportForm };

export default function EditEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { data: e, error } = useLoad<Entry>(`/entries/${id}`);
  const back = { href: `/expenses/entry/${id}`, label: e?.expense_no ?? "Back" };
  return (
    <WithSetup title="Edit" need="edit">
      {(kit) => {
        const Form = e ? FORMS[e.kind] : undefined;
        return (
          <Page title={e ? `Edit ${e.name}` : "Edit"} sub="What changes is written in the history with your name. Payments are corrected on the entry itself." back={back}>
            {error && <ErrorBox>{error}</ErrorBox>}
            {!e && !error && <Skeleton rows={8} />}
            {e && (e.status === "void" || !Form) && <ErrorBox>This entry cannot be edited here.</ErrorBox>}
            {e && Form && e.status !== "void" && <Form {...kit} initial={e} canPay={false} onSaved={() => router.push(`/expenses/entry/${id}?saved=1`)} />}
          </Page>
        );
      }}
    </WithSetup>
  );
}
