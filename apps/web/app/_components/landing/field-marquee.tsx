import { EXTRACTION_FIELDS_17 } from "@/lib/copy/landing";

/**
 * The single marquee on the page: lists the 17 real fields defined in
 * schema/extraction.schema.json (honest product scope instead of a fake logo bar).
 */
export function FieldMarqueeStrip() {
  return (
    <section
      aria-label="Tujuh belas bidang yang dibaca INTERNSYNC"
      className="border-y border-line bg-white py-4"
    >
      <div className="mx-auto flex max-w-[1200px] flex-col gap-3 px-4 sm:flex-row sm:items-center sm:gap-6 sm:px-8 lg:px-10">
        <div className="flex shrink-0 items-baseline gap-2">
          <span className="font-head text-lg text-navy">17</span>
          <span className="font-mono text-xs text-ink-muted">
            bidang dari skema ekstraksi
          </span>
        </div>

        <div className="relative min-w-0 flex-1 overflow-hidden">
          <div className="animate-internsync-marquee flex w-max items-center gap-2.5">
            {EXTRACTION_FIELDS_17.map((field) => (
              <span
                key={field}
                className="inline-flex shrink-0 items-center rounded-sm border border-line bg-cloud/60 px-3 py-1.5 font-mono text-xs text-navy"
              >
                {field}
              </span>
            ))}
            {EXTRACTION_FIELDS_17.map((field) => (
              <span
                key={`dup-${field}`}
                aria-hidden="true"
                className="inline-flex shrink-0 items-center rounded-sm border border-line bg-cloud/60 px-3 py-1.5 font-mono text-xs text-navy"
              >
                {field}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
