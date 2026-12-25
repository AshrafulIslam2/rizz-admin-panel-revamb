"use client";

import Link from "next/link";
import { EntryList } from "@/components/expenses/entry-list";
import { WithSetup } from "@/components/expenses/frame";
import { Page, headBtn, headPrimary } from "@/components/expenses/ui";

const BASE = { kind: "transport" };

export default function TransportPage() {
  return (
    <WithSetup title="Transport Expenses">
      {(kit) => (
        <Page wide title="Transport Expenses" sub="Dhaka to Chattogram, then from the counter to the factory. One receipt can carry several purchases."
          actions={<><Link className={headBtn} href="/expenses/reports?type=transport">Report and landed cost</Link>{kit.can("add") && <Link className={headPrimary} href="/expenses/transport/new">+ New transport</Link>}</>}>
          <EntryList setup={kit.setup} can={kit.can} base={BASE} show={{ employee: false }} />
        </Page>
      )}
    </WithSetup>
  );
}
