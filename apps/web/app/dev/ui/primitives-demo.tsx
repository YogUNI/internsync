"use client";

import { useState } from "react";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { FileText } from "lucide-react";
import { CriterionRow } from "@/components/domain/criterion-row";
import { EligibilityBanner } from "@/components/domain/eligibility-banner";
import { EmptyState } from "@/components/domain/empty-state";
import { ErrorState } from "@/components/domain/error-state";
import { EvidenceText } from "@/components/domain/evidence-text";
import { FieldCard } from "@/components/domain/field-card";
import { MetricBar } from "@/components/domain/metric-bar";
import { PasteBox } from "@/components/domain/paste-box";
import { RouteTimeline } from "@/components/domain/route-timeline";
import { StatusChip } from "@/components/domain/status-chip";
import { TaskItem } from "@/components/domain/task-item";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-head text-xl text-navy">{title}</h2>
      {children}
    </section>
  );
}

const EVIDENCE_TEXT =
  "Kandidat minimal semester 5 dan IPK minimal 3,00. Portofolio wajib dilampirkan.";
const EVIDENCE_HIGHLIGHTS = [
  {
    id: "semester",
    start: EVIDENCE_TEXT.indexOf("semester 5"),
    end: EVIDENCE_TEXT.indexOf("semester 5") + "semester 5".length,
  },
  {
    id: "ipk",
    start: EVIDENCE_TEXT.indexOf("IPK"),
    end: EVIDENCE_TEXT.indexOf("IPK") + "IPK minimal 3,00".length,
  },
];

export default function GayaPage() {
  const [reminder, setReminder] = useState(true);
  const [taskChecked, setTaskChecked] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const { show } = useToast();

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-4 py-10 sm:px-6">
      <header className="flex flex-col gap-2">
        <p className="font-mono text-xs tracking-wide text-ink-muted">
          Sistem desain
        </p>
        <h1 className="font-head text-3xl text-navy">Primitif</h1>
        <p className="font-body text-sm text-ink-muted">
          Halaman contoh untuk memeriksa token, ukuran sentuh, dan keadaan
          komponen.
        </p>
      </header>

      <Section title="Tombol">
        <div className="flex flex-wrap items-center gap-2">
          <Button data-testid="btn-primary">Simpan</Button>
          <Button variant="outline" data-testid="btn-outline">
            Batal
          </Button>
          <Button variant="ghost" data-testid="btn-ghost">
            Lewati
          </Button>
          <Button variant="destructive" data-testid="btn-danger">
            Hapus
          </Button>
        </div>
      </Section>

      <Section title="Kolom isian">
        <div className="flex flex-col gap-3">
          <label
            htmlFor="contoh-email"
            className="font-body text-sm font-medium text-ink"
          >
            Email
          </label>
          <Input
            id="contoh-email"
            data-testid="input"
            placeholder="nama@kampus.ac.id"
          />
          <label
            htmlFor="contoh-catatan"
            className="font-body text-sm font-medium text-ink"
          >
            Catatan
          </label>
          <Textarea
            id="contoh-catatan"
            data-testid="textarea"
            placeholder="Tempel catatan di sini"
          />
        </div>
      </Section>

      <Section title="Saklar">
        <div className="flex items-center gap-3">
          <Switch
            data-testid="switch"
            aria-label="Pengingat tenggat"
            checked={reminder}
            onCheckedChange={setReminder}
          />
          <p className="font-body text-sm text-ink">
            Pengingat tenggat: {reminder ? "aktif" : "mati"}
          </p>
        </div>
      </Section>

      <Section title="Tab">
        <Tabs defaultValue="syarat">
          <TabsList aria-label="Contoh tab">
            <TabsTrigger value="syarat" data-testid="tab-syarat">
              Syarat
            </TabsTrigger>
            <TabsTrigger value="dokumen">Dokumen</TabsTrigger>
          </TabsList>
          <TabsContent value="syarat" className="pt-3">
            Minimal semester 5 dan IPK 3,00.
          </TabsContent>
          <TabsContent value="dokumen" className="pt-3">
            CV dan portofolio.
          </TabsContent>
        </Tabs>
      </Section>

      <Section title="Dialog dan sheet">
        <div className="flex flex-wrap gap-2">
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="outline" data-testid="dialog-open">
                Buka dialog
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Hapus lamaran?</DialogTitle>
                <DialogDescription>
                  Tindakan ini tidak bisa dibatalkan.
                </DialogDescription>
              </DialogHeader>
            </DialogContent>
          </Dialog>

          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" data-testid="sheet-open">
                Buka sheet
              </Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Transkrip latihan</SheetTitle>
                <SheetDescription>
                  Muncul dari bawah di layar ponsel.
                </SheetDescription>
              </SheetHeader>
            </SheetContent>
          </Sheet>
        </div>
      </Section>

      <Section title="Akordeon">
        <Accordion type="single" collapsible>
          <AccordionItem value="satu">
            <AccordionTrigger data-testid="accordion-trigger">
              Mengapa pengalaman tidak dihitung?
            </AccordionTrigger>
            <AccordionContent>
              Lowongan ini tidak menyebut pengalaman sebagai syarat.
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="dua">
            <AccordionTrigger>Apa arti tidak disebutkan?</AccordionTrigger>
            <AccordionContent>
              Bidang itu tidak ada di teks lowongan, jadi tidak ditebak.
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </Section>

      <Section title="Notifikasi">
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            data-testid="toast-trigger"
            onClick={() => show("Lowongan tersimpan.")}
          >
            Tampilkan toast
          </Button>
        </div>
      </Section>

      <Section title="Skeleton dan progres">
        <div className="flex flex-col gap-3">
          <Skeleton data-testid="skeleton" className="h-6 w-48" />
          <Progress data-testid="progress" value={60} aria-label="Progres" />
        </div>
      </Section>

      <Section title="Chip status">
        <div className="flex flex-wrap gap-2">
          <StatusChip tone="ok" />
          <StatusChip tone="warn" />
          <StatusChip tone="danger" />
          <StatusChip tone="neutral" />
        </div>
      </Section>

      <Section title="Kartu bidang">
        <div className="grid gap-3 sm:grid-cols-2">
          <FieldCard
            label="Minimal semester"
            value="Semester 5"
            tone="ok"
            quote="Mahasiswa minimal semester 5"
            onEdit={() => show("Mode ubah bidang belum aktif.")}
          />
          <FieldCard
            label="IPK minimal"
            value="Tidak disebutkan"
            tone="neutral"
          />
        </div>
      </Section>

      <Section title="Teks bukti">
        <EvidenceText
          text={EVIDENCE_TEXT}
          highlights={EVIDENCE_HIGHLIGHTS}
          activeId="semester"
        />
      </Section>

      <Section title="Baris kriteria">
        <div className="rounded-lg border border-line bg-white px-4">
          <CriterionRow
            tone="ok"
            title="Semester"
            reason="Semester 6 memenuhi minimal semester 5."
          />
          <CriterionRow
            tone="danger"
            title="IPK"
            reason="IPK 2,90 kurang 0,10 dari syarat 3,00."
            action={{ label: "Lihat cara menaikkan", href: "/beranda" }}
          />
        </div>
      </Section>

      <Section title="Banner kelayakan">
        <EligibilityBanner
          tone="warn"
          title="Hampir layak"
          description="Satu syarat perlu dibereskan sebelum melamar."
        />
      </Section>

      <Section title="Tugas">
        <div className="rounded-lg border border-line bg-white px-4">
          <TaskItem
            title="Perbarui CV"
            due="H-3 · 19 Des"
            urgent
            source="template"
            checked={taskChecked}
            onCheckedChange={setTaskChecked}
          />
          <TaskItem
            title="Minta surat pengantar"
            due="H-7 · 23 Des"
            source="gap"
            checked={false}
            onCheckedChange={() => show("Tugas kedua belum aktif.")}
          />
        </div>
      </Section>

      <Section title="Jalur tenggat">
        <RouteTimeline
          items={[
            { key: "today", label: "Hari ini", date: "16 Des", state: "now" },
            { key: "h7", label: "Siapkan berkas", date: "19 Des", state: "next" },
            { key: "send", label: "Kirim lamaran", date: "23 Des", state: "next" },
          ]}
        />
      </Section>

      <Section title="Bilah metrik">
        <div className="flex flex-col gap-4">
          <MetricBar label="Tempo bicara" value={72} display="142 kata/menit" hint="Ideal 120–160." />
          <MetricBar label="Kata pengisi" value={18} display="3 kali" hint="Kurangi kata pengisi." />
        </div>
      </Section>

      <Section title="Tempel lowongan">
        <PasteBox value={pasteText} onChange={setPasteText} maxLength={200} />
      </Section>

      <Section title="Keadaan kosong dan galat">
        <div className="grid gap-3 sm:grid-cols-2">
          <EmptyState
            icon={FileText}
            title="Belum ada lamaran"
            description="Tempel lowongan pertama untuk mulai menyusun peta persiapan."
          />
          <ErrorState
            title="Lowongan tidak bisa dibuka"
            description="Tempel teksnya saja, ya. Kami bantu bacakan syaratnya."
          />
        </div>
      </Section>
    </main>
  );
}