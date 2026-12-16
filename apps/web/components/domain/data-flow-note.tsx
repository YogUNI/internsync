import { ShieldCheck } from "lucide-react";

import { accountCopy } from "@/lib/copy/account";

export function DataFlowNote() {
  return (
    <section className="rounded-lg bg-navy p-5 text-white sm:p-6">
      <div className="flex items-center gap-2">
        <ShieldCheck className="size-5 text-sky" strokeWidth={1.75} aria-hidden="true" />
        <h2 className="font-head text-lg">{accountCopy.dataFlow.heading}</h2>
      </div>
      <p className="mt-3 font-body text-sm text-white/80">
        {accountCopy.dataFlow.intro}
      </p>
      <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 font-body text-sm text-white/90">
        {accountCopy.dataFlow.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <p className="mt-3 border-t border-white/20 pt-3 font-body text-sm font-semibold">
        {accountCopy.dataFlow.never}
      </p>
    </section>
  );
}