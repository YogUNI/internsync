"use client";

import { useState } from "react";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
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

export default function GayaPage() {
  const [reminder, setReminder] = useState(true);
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
    </main>
  );
}