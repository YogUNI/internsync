"use client";

import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from "motion/react";
import Image from "next/image";
import { useRef } from "react";

import { Mascot } from "@/components/brand/mascot";

const EASE_EDITORIAL: [number, number, number, number] = [0.22, 1, 0.36, 1];

const CORE_PILLARS = [
  {
    number: "01",
    title: "Syarat jelas beserta kutipannya",
    body: "Setiap syarat yang terbaca selalu menunjuk kalimat asli dari lowongan. Bila tidak tertulis, ditandai belum disebutkan.",
  },
  {
    number: "02",
    title: "Kelayakan dihitung aturan pasti",
    body: "Semester, jurusan, IPK, dan dokumen dicocokkan oleh kode deterministik yang konsisten, bukan tebakan AI.",
  },
  {
    number: "03",
    title: "Profil dan CV tetap di tanganmu",
    body: "CV PDF dibaca langsung di browser. Data pribadimu tidak pernah dikirim ke penyedia AI dan bisa dihapus kapan saja.",
  },
] as const;

/**
 * Asymmetric editorial section explaining what INTERNSYNC does:
 * - Sora weight contrast headline
 * - Interactive 01 / 02 / 03 hairline rows with animated accent rule on hover/focus
 * - Sculpted real-office window photo with gentle scroll parallax and peeking mascot reveal
 */
export function AboutEditorialSection() {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const reduced = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: frameRef,
    offset: ["start end", "end start"],
  });

  const photoY = useTransform(scrollYProgress, [0, 1], ["-5%", "5%"]);

  return (
    <section
      id="tentang"
      aria-labelledby="heading-tentang"
      className="scroll-mt-24 bg-white py-14 sm:py-20"
    >
      <div className="mx-auto grid max-w-[1120px] items-center gap-10 px-4 sm:px-8 lg:grid-cols-12 lg:gap-12">
        <div className="flex flex-col gap-6 lg:col-span-6">
          <motion.div
            initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={
              reduced
                ? { duration: 0 }
                : { duration: 0.55, ease: EASE_EDITORIAL }
            }
            className="flex flex-col gap-3"
          >
            <h2
              id="heading-tentang"
              className="text-balance font-head text-3xl leading-[1.15] tracking-tight text-navy sm:text-4xl"
            >
              <span className="font-bold">Satu ruang rapi supaya kamu </span>
              <span className="font-normal text-action">
                tidak salah melamar.
              </span>
            </h2>
            <p className="font-body text-base leading-relaxed text-ink-muted">
              Lowongan magang sering panjang dan syaratnya tersebar di caption
              atau poster. INTERNSYNC membantu kamu memahami syarat sebelum
              melamar dan menyiapkan berkas tepat waktu.
            </p>
          </motion.div>

          <ol className="border-t border-b border-line">
            {CORE_PILLARS.map((pillar, idx) => (
              <motion.li
                key={pillar.number}
                initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={
                  reduced
                    ? { duration: 0 }
                    : {
                        duration: 0.45,
                        delay: idx * 0.08,
                        ease: EASE_EDITORIAL,
                      }
                }
                className="group relative border-t border-line first:border-t-0"
              >
                {/* Animated blue hairline expands across the top edge on hover */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-px left-0 h-[2px] w-full origin-left scale-x-0 bg-action transition-transform duration-300 ease-out group-hover:scale-x-100 motion-reduce:transition-none"
                />

                <div className="grid grid-cols-[2.75rem_1fr] items-start gap-3 py-4 transition-colors duration-200 group-hover:bg-cloud/35 sm:px-2">
                  <span className="inline-flex h-8 w-10 items-center justify-center rounded-pill bg-cloud/70 font-mono text-xs font-medium text-action transition-colors duration-200 group-hover:bg-action group-hover:text-white">
                    {pillar.number}
                  </span>
                  <div className="flex flex-col gap-1 transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none">
                    <h3 className="font-head text-base font-semibold text-navy transition-colors duration-200 group-hover:text-action">
                      {pillar.title}
                    </h3>
                    <p className="font-body text-sm leading-relaxed text-ink-muted">
                      {pillar.body}
                    </p>
                  </div>
                </div>
              </motion.li>
            ))}
          </ol>
        </div>

        {/* Sculpted asymmetric real photo frame with scroll parallax + peeking mascot */}
        <div ref={frameRef} className="relative lg:col-span-6">
          <div className="overflow-hidden rounded-[32px] rounded-tr-md border border-line bg-cloud shadow-float">
            <motion.div
              style={reduced ? undefined : { y: photoY }}
              className="scale-[1.08] will-change-transform"
            >
              <Image
                src="/images/photos/office-window.webp"
                alt="Meja kerja modern di dekat jendela kaca tinggi untuk menyiapkan lamaran magang"
                width={1200}
                height={800}
                loading="eager"
                className="aspect-[4/3] w-full object-cover"
              />
            </motion.div>
          </div>

          <motion.div
            initial={
              reduced ? { opacity: 1, y: 0, rotate: 0 } : { opacity: 0, y: 20, rotate: -3 }
            }
            whileInView={{ opacity: 1, y: 0, rotate: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={
              reduced
                ? { duration: 0 }
                : { duration: 0.6, delay: 0.15, ease: EASE_EDITORIAL }
            }
            className="pointer-events-none absolute -bottom-6 -left-4 hidden sm:block"
          >
            <Mascot
              pose="holding-document"
              alt="Maskot INTERNSYNC membawa papan syarat magang"
              size={152}
              className="w-32 lg:w-36"
            />
          </motion.div>

          <div className="mt-4 flex flex-wrap items-center justify-end gap-2 sm:mt-3">
            <span className="rounded-pill border border-line bg-cloud px-3.5 py-1.5 font-body text-xs font-medium text-navy">
              17 bidang syarat terstruktur
            </span>
            <span className="rounded-pill border border-line bg-cloud px-3.5 py-1.5 font-body text-xs font-medium text-navy">
              Dukung teks, tautan & poster
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

