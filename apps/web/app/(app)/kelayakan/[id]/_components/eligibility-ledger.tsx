"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { EligibilityBanner } from "@/components/domain/eligibility-banner";
import { CriterionRow } from "@/components/domain/criterion-row";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Progress } from "@/components/ui/progress";
import type { EligibilityRun } from "@/lib/api/client";
import {
  banner,
  criteriaView,
  matchPercent,
  skillRows,
  skillScorePercent,
} from "@/lib/eligibility/view";

const STATUS_LABEL = {
  pass: "Terpenuhi",
  fail: "Belum terpenuhi",
  unknown: "Belum bisa dicek",
  not_applicable: "Tidak berlaku",
} as const;

export function EligibilityLedger({
  run,
  postingId,
}: {
  run: EligibilityRun;
  postingId: string;
}) {
  const summary = banner(run);
  const criteria = criteriaView(run, postingId);
  const skills = skillRows(run);
  const passCount = criteria.filter((item) => item.status === "pass").length;

  return (
    <section className="flex flex-col gap-5 pb-10" data-testid="eligibility-ledger">
      <EligibilityBanner
        tone={summary.tone}
        title={summary.title}
        description={summary.description}
      />

      <div className="flex flex-col gap-1">
        <p className="font-body text-sm text-ink">
          {passCount} dari {criteria.length} syarat terpenuhi
        </p>
        <Progress
          value={criteria.length ? (passCount / criteria.length) * 100 : 0}
          aria-label="Syarat terpenuhi"
        />
      </div>

      <div className="rounded-lg border border-line bg-white px-4">
        <h2 className="sr-only">Rincian syarat</h2>
        {criteria.map((item) => (
          <div key={item.key} data-status={item.status}>
            <CriterionRow
              tone={item.tone}
              title={
                item.status === "not_applicable"
                  ? `${item.title} · ${STATUS_LABEL.not_applicable}`
                  : item.title
              }
              reason={item.reason}
              action={item.action ?? undefined}
            />
          </div>
        ))}
      </div>

      <Accordion type="single" collapsible>
        <AccordionItem value="how">
          <AccordionTrigger>Bagaimana ini dihitung?</AccordionTrigger>
          <AccordionContent>
            <div className="flex flex-col gap-4 pt-1">
              <p className="max-w-prose">
                Syarat wajib diperiksa satu per satu oleh program, bukan dikira-kira.
                Skor keterampilan di bawah hanya untuk melihat kedekatan, bukan
                penentu kelayakan.
              </p>

              <div className="flex flex-col gap-2">
                <p className="font-body text-xs uppercase tracking-wide text-ink-muted">
                  Syarat yang dibaca
                </p>
                <ul className="flex flex-col gap-1">
                  {criteria.map((item) => (
                    <li key={item.key} className="font-body text-sm text-ink">
                      <span className="font-semibold">{item.title}</span>
                      {": "}
                      {STATUS_LABEL[item.status]}
                      {item.requirement ? ` · ${item.requirement}` : ""}
                      {item.profileValue ? ` · punyamu ${item.profileValue}` : ""}
                    </li>
                  ))}
                </ul>
              </div>

              {skills.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <p className="font-body text-xs uppercase tracking-wide text-ink-muted">
                    Skor keterampilan · {skillScorePercent(run.skill_score)}%
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-80 border-collapse font-body text-sm">
                      <caption className="sr-only">
                        Bobot dan kecocokan tiap keterampilan
                      </caption>
                      <thead>
                        <tr className="text-left text-ink-muted">
                          <th scope="col" className="py-1 pr-3 font-medium">
                            Yang diminta
                          </th>
                          <th scope="col" className="py-1 pr-3 font-medium">
                            Bobot
                          </th>
                          <th scope="col" className="py-1 pr-3 font-medium">
                            Kecocokan
                          </th>
                          <th scope="col" className="py-1 font-medium">
                            Cara cocok
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {skills.map((item) => (
                          <tr key={item.skill} className="border-t border-line">
                            <td className="py-1.5 pr-3 text-ink">{item.skill}</td>
                            <td className="py-1.5 pr-3 font-mono text-ink-muted">
                              {item.weight.toFixed(2)}
                            </td>
                            <td className="py-1.5 pr-3 font-mono text-ink-muted">
                              {matchPercent(item.match)}%
                            </td>
                            <td className="py-1.5 text-ink-muted">
                              {item.viaLabel || item.via}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-xs">
                    Skor = jumlah (bobot × kecocokan) dibagi jumlah bobot. Versi
                    mesin {run.engine_version}.
                  </p>
                </div>
              ) : (
                <p>Lowongan ini tidak menyebut keterampilan khusus.</p>
              )}
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>

      <Link
        href={`/peta/${postingId}`}
        prefetch={false}
        className="inline-flex min-h-11 w-fit items-center gap-1 rounded-md bg-action px-4 font-body text-sm font-semibold text-white hover:bg-action-hover"
      >
        Lihat peta persiapan
        <ChevronRight className="size-4" aria-hidden="true" />
      </Link>
    </section>
  );
}