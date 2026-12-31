"use client";

import { Check } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

export type ApplicationStepKey = "bedah" | "kelayakan" | "peta";

type StepSpec = {
  key: ApplicationStepKey;
  num: number;
  label: string;
  href: string | null;
};

/**
 * Interactive 3-step application workflow stepper shared across
 * `/hasil/[extractionId]`, `/kelayakan/[postingId]`, and `/peta/[postingId]` (docs/22).
 */
export function ApplicationStepper({
  current,
  postingId,
  extractionId,
}: {
  current: ApplicationStepKey;
  postingId?: string | null;
  extractionId?: string | null;
}) {
  const steps: StepSpec[] = [
    {
      key: "bedah",
      num: 1,
      label: "Lembar bedah",
      href: extractionId ? `/hasil/${extractionId}` : null,
    },
    {
      key: "kelayakan",
      num: 2,
      label: "Cek kelayakan",
      href: postingId ? `/kelayakan/${postingId}` : null,
    },
    {
      key: "peta",
      num: 3,
      label: "Peta persiapan",
      href: postingId ? `/peta/${postingId}` : null,
    },
  ];

  const currentIdx = steps.findIndex((step) => step.key === current);
  const currentStep = steps[currentIdx] ?? steps[0];

  return (
    <>
      <nav aria-label="Tahap persiapan lamaran" className="hidden sm:block">
        <ol className="flex items-center gap-1.5 font-body text-xs">
          {steps.map((step, idx) => {
            const isActive = step.key === current;
            const isCompleted = idx < currentIdx;

            const pillClass = cn(
              "inline-flex min-h-9 items-center gap-1.5 rounded-pill px-3 py-1.5 transition-colors",
              isActive
                ? "bg-navy font-semibold text-white"
                : isCompleted
                  ? "border border-ok/30 bg-ok-bg font-semibold text-ok hover:border-ok/60"
                  : "border border-line bg-white font-medium text-ink-muted hover:border-action/50 hover:text-navy",
            );

            const content = (
              <>
                {isCompleted ? (
                  <Check className="size-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <span
                    className={cn(
                      "font-mono",
                      isActive ? "text-sky" : "text-ink-muted",
                    )}
                  >
                    {step.num}
                  </span>
                )}
                <span>{step.label}</span>
              </>
            );

            return (
              <li key={step.key} className="flex items-center gap-1.5">
                {idx > 0 ? (
                  <span className="text-ink-muted" aria-hidden="true">
                    →
                  </span>
                ) : null}
                {isActive ? (
                  <span aria-current="step" className={pillClass}>
                    {content}
                  </span>
                ) : step.href ? (
                  <Link href={step.href} prefetch={false} className={pillClass}>
                    {content}
                  </Link>
                ) : (
                  <span
                    title="Lembar bedah tidak tersedia untuk lowongan ini"
                    className={cn(pillClass, "cursor-default opacity-65")}
                  >
                    {content}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Compact single-row mobile step badge with active stage name */}
      <span
        data-testid="mobile-step-badge"
        className="inline-flex items-center gap-1.5 rounded-pill bg-navy px-3 py-1 font-mono text-xs text-sky sm:hidden"
      >
        <span>
          {currentStep.num}/3
        </span>
        <span aria-hidden="true" className="text-white/40">
          ·
        </span>
        <span className="font-body font-semibold text-white">
          {currentStep.label}
        </span>
      </span>
    </>
  );
}
