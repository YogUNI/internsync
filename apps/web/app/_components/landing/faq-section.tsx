"use client";

import { Mascot } from "@/components/brand/mascot";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { FAQ_ITEMS } from "@/lib/copy/landing";

/** Honest FAQ answering real student questions in plain Indonesian. */
export function FaqSection() {
  return (
    <section
      id="pertanyaan"
      aria-labelledby="heading-faq"
      className="bg-white py-14 sm:py-20"
    >
      <div className="mx-auto grid max-w-[1120px] gap-8 px-4 sm:px-8 lg:grid-cols-12">
        <div className="flex flex-col justify-between gap-6 lg:col-span-4">
          <div>
            <h2
              id="heading-faq"
              className="text-balance font-head text-3xl leading-[1.15] tracking-tight text-navy"
            >
              Pertanyaan yang sering ditanyakan.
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

        <div className="lg:col-span-8">
          <Accordion
            type="single"
            collapsible
            defaultValue={FAQ_ITEMS[0].id}
            className="rounded-2xl border border-line bg-cloud/35 px-5 py-1"
          >
            {FAQ_ITEMS.map((item) => (
              <AccordionItem key={item.id} value={item.id}>
                <AccordionTrigger className="py-4 text-base">
                  {item.question}
                </AccordionTrigger>
                <AccordionContent className="pb-4 text-sm leading-relaxed text-ink-muted">
                  {item.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </div>
    </section>
  );
}
