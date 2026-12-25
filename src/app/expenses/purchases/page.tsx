"use client";

import Link from "next/link";
import { EntryList } from "@/components/expenses/entry-list";
import { WithSetup } from "@/components/expenses/frame";
import { Page, headBtn, headPrimary } from "@/components/expenses/ui";

const BASE = { kind: "purchase" };

export default function PurchasesPage() {
  return (
    <WithSetup title="Raw Material Purchase">
      {(kit) => (
        <Page wide title="Raw Material Purchase" sub="What was bought is counted as purchase, not as material used in production."
          actions={<><Link className={headBtn} href="/expenses/reports?type=material">Material report</Link><Link className={headBtn} href="/expenses/reports?type=price_history">Price history</Link>{kit.can("add") && <Link className={headPrimary} href="/expenses/purchases/new">+ New purchase</Link>}</>}>
          <EntryList setup={kit.setup} can={kit.can} base={BASE} show={{ materials: true, employee: false }} />
        </Page>
      )}
    </WithSetup>
  );
}
