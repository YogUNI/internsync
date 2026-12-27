"use client";

import { ChevronDown } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";

import { Mascot } from "@/components/brand/mascot";
import { FAQ_ITEMS } from "@/lib/copy/landing";
import { cn } from "@/lib/utils";

const EASE_FAQ: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Honest FAQ answering real student questions in plain Indonesian,
 * with smooth height-animated accordion panels and accessible ARIA wiring.
 */
export function FaqSection() {
  const [openId, setOpenId] = useState<string | null>(FAQ_ITEMS[0]?.id ?? null);
  const reduced = useReducedMotion();

  return (
    <section
      id="pertanyaan"
      aria-labelledby="heading-faq"
      className="scroll-mt-24 bg-white py-14 sm:py-20"
    >
      <div className="mx-auto grid max-w-[1120px] gap-8 px-4 sm:px-8 lg:grid-cols-12">
        <div className="flex flex-col justify-between gap-6 lg:col-span-4">
          <div>
            <h2
              id="heading-faq"
              className="text-balance font-head text-3xl leading-[1.15] tracking-tight text-navy"
            >
              <span className="font-bold">Pertanyaan yang </span>
              <span className="font-normal text-ink-muted">
                sering ditanyakan.
              </span>
            </h2>
            <p className="mt-3 font-body text-sm leading-relaxed text-ink-muted sm:text-base">
              Jawaban jujur soal cara kerja, privasi data, dan batasan
              INTERNSYNC.
            </p>
          </div>
          <div className="hidden lg:block">
            <Mascot pose="curious" alt="" size={136} className="w-32" />
          </div>
        </div>

        <div className="flex flex-col gap-2.5 lg:col-span-8">
          {FAQ_ITEMS.map((item) => {
            const isOpen = openId === item.id;
            const panelId = `faq-panel-${item.id}`;
            const buttonId = `faq-trigger-${item.id}`;

            return (
              <div
                key={item.id}
                className={cn(
                  "overflow-hidden rounded-2xl border transition-colors duration-200",
                  isOpen
                    ? "border-line-strong bg-white shadow-card"
                    : "border-line bg-cloud/35 hover:border-line-strong/80 hover:bg-cloud/55",
                )}
              >
                <h3 className="flex">
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenId(isOpen ? null : item.id)}
                    className="flex min-h-12 w-full items-center justify-between gap-4 px-5 py-4 text-left font-body text-base font-semibold text-navy transition-colors hover:text-action"
                  >
                    <span>{item.question}</span>
                    <ChevronDown
                      aria-hidden="true"
                      className={cn(
                        "size-5 shrink-0 text-ink-muted transition-transform duration-300 motion-reduce:transition-none",
                        isOpen && "rotate-180 text-action",
                      )}
                    />
                  </button>
                </h3>

                <AnimatePresence initial={false}>
                  {isOpen ? (
                    <motion.div
                      id={panelId}
                      role="region"
                      aria-labelledby={buttonId}
                      initial={
                        reduced
                          ? { height: "auto", opacity: 1 }
                          : { height: 0, opacity: 0 }
                      }
                      animate={{ height: "auto", opacity: 1 }}
                      exit={
                        reduced
                          ? { height: 0, opacity: 0 }
                          : { height: 0, opacity: 0 }
                      }
                      transition={
                        reduced
                          ? { duration: 0 }
                          : { duration: 0.28, ease: EASE_FAQ }
                      }
                      className="overflow-hidden"
                    >
                      <p className="px-5 pb-5 font-body text-sm leading-relaxed text-ink-muted">
                        {item.answer}
                      </p>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
