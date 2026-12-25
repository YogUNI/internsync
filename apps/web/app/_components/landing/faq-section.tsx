"use client";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { FAQ_ITEMS } from "@/lib/copy/landing";

/** Authentic FAQ drawn directly from real product constraints & docs/11 questions. */
export function FaqSection() {
  return (
    <section
      id="pertanyaan"
      aria-labelledby="heading-faq"
      className="border-t border-line bg-white py-20 sm:py-24"
    >
      <div className="mx-auto grid max-w-[1200px] gap-10 px-4 sm:px-8 lg:grid-cols-12 lg:px-10">
        <div className="lg:col-span-4">
          <h2
            id="heading-faq"
            className="text-balance font-head text-3xl leading-[1.15] text-navy sm:text-4xl"
          >
            Pertanyaan yang paling sering muncul.
          </h2>
          <p className="mt-3 font-body text-sm leading-relaxed text-ink-muted">
            Jawaban jujur soal cara kerja, batasan produk saat ini, dan
            perlakuan datamu.
          </p>
        </div>

        <div className="lg:col-span-8">
          <Accordion
            type="single"
            collapsible
            defaultValue={FAQ_ITEMS[0].id}
            className="rounded-lg border border-line bg-white px-5 py-1"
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
