"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileUp, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ChangeEvent } from "react";

import { Mascot } from "@/components/brand/mascot";
import { ErrorState } from "@/components/domain/error-state";
import { PasteBox } from "@/components/domain/paste-box";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import {
  buildPlan,
  extractGuide,
  type Plan,
  type PlanTask,
} from "@/lib/api/client";
import { problemMessage } from "@/lib/api/problem";
import {
  canMove,
  statusLabel,
  type ApplicationStatus,
} from "@/lib/applications/status";
import { useAccessToken } from "@/lib/auth/use-access-token";
import { downloadPlanIcs } from "@/lib/plan/ics";
import { isUrgent } from "@/lib/plan/view";
import { createClient } from "@/lib/supabase/client";

import { PetaSkeleton } from "./_components/peta-skeleton";
import { PetaView } from "./_components/peta-view";

const MAX_GUIDE_CHARS = 20000;
const MAX_NOTES_CHARS = 2000;

export function PetaClient({ postingId }: { postingId: string }) {
  const router = useRouter();
  const { token, ready } = useAccessToken();
  const queryClient = useQueryClient();
  const { show } = useToast();

  const [postingMeta, setPostingMeta] = useState<{
    title: string | null;
    company: string | null;
    deadline: string | null;
    jobType: string;
    extractionId: string | null;
  }>({
    title: null,
    company: null,
    deadline: null,
    jobType: "tidak_jelas",
    extractionId: null,
  });
  const [appStatus, setAppStatus] = useState<ApplicationStatus>("preparing");
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [remindersEnabled, setRemindersEnabled] = useState<boolean | null>(null);
  const [adding, setAdding] = useState(false);
  const [updatingSettings, setUpdatingSettings] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideText, setGuideText] = useState("");
  const [guideId, setGuideId] = useState<string | null>(null);
  const [guideSteps, setGuideSteps] = useState<
    { title: string; description: string | null; kind: string }[]
  >([]);
  const [chosen, setChosen] = useState<number[]>([]);
  const [guideError, setGuideError] = useState<string | null>(null);
  const [readingGuide, setReadingGuide] = useState(false);
  const [readingPdf, setReadingPdf] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const [notes, setNotes] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);

  const query = useQuery({
    queryKey: ["plan", postingId, token],
    queryFn: ({ signal }) => buildPlan(postingId, {}, token as string, signal),
    enabled: ready && Boolean(token),
    retry: false,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (!ready || !token) return;
    let cancelled = false;
    const supabase = createClient();
    void supabase
      .from("postings")
      .select("title, company, deadline, job_type, extraction_id")
      .eq("id", postingId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled && data) {
          setPostingMeta({
            title: data.title ?? null,
            company: data.company ?? null,
            deadline: data.deadline ?? null,
            jobType: data.job_type ?? "tidak_jelas",
            extractionId: data.extraction_id ?? null,
          });
        }
      });

    void supabase
      .from("consents")
      .select("granted")
      .eq("purpose", "reminders")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) {
          setRemindersEnabled(Boolean(data?.granted));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [postingId, ready, token]);

  const plan = query.data;
  const tasks = useMemo(() => plan?.tasks ?? [], [plan]);
  const today = useMemo(() => new Date(), []);

  useEffect(() => {
    if (!ready || !token || !plan?.application_id) return;
    let cancelled = false;
    const supabase = createClient();
    void supabase
      .from("applications")
      .select("notes, status")
      .eq("id", plan.application_id)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled && data) {
          setNotes(data.notes ?? "");
          if (data.status) {
            setAppStatus(data.status as ApplicationStatus);
          }
        }
      });
    return () => {
      cancelled = true;
    };
  }, [plan?.application_id, ready, token]);

  function setTasks(updater: (current: PlanTask[]) => PlanTask[]) {
    queryClient.setQueryData<Plan>(["plan", postingId, token], (current) =>
      current ? { ...current, tasks: updater(current.tasks) } : current,
    );
  }

  const toggle = useMutation({
    mutationFn: async ({
      task,
      checked,
    }: {
      task: PlanTask;
      checked: boolean;
    }) => {
      const supabase = createClient();
      const { error } = await supabase
        .from("tasks")
        .update({ status: checked ? "done" : "todo" })
        .eq("id", task.id);
      if (error) throw error;
    },
    onMutate: ({ task, checked }) => {
      const before = tasks;
      setTasks((current) =>
        current.map((item) => {
          if (item.id !== task.id) return item;
          const next: PlanTask = {
            ...item,
            status: checked ? "done" : "todo",
          };
          return { ...next, urgent: isUrgent(next, today) };
        }),
      );
      return { before };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      router.refresh();
    },
    onError: (error, _variables, context) => {
      if (context?.before) {
        setTasks(() => context.before);
      }
      show(problemMessage(error));
      void query.refetch();
    },
  });

  async function changeApplicationStatus(
    targetStatus: ApplicationStatus,
    isUndo = false,
  ) {
    if (!plan || updatingStatus) return;
    const fromStatus = appStatus;
    if (!canMove(fromStatus, targetStatus)) return;
    setUpdatingStatus(true);
    setAppStatus(targetStatus);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("applications")
        .update({ status: targetStatus })
        .eq("id", plan.application_id);
      if (error) throw error;
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      router.refresh();
      const canUndo = !isUndo && canMove(targetStatus, fromStatus);
      show(`Status lamaran diperbarui ke ${statusLabel(targetStatus)}.`, {
        action: canUndo
          ? {
              label: "Urungkan",
              onClick: () => void changeApplicationStatus(fromStatus, true),
            }
          : undefined,
      });
    } catch {
      setAppStatus(fromStatus);
      show("Status lamaran belum berubah. Coba lagi, ya.");
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function addTask(titleText: string, dueDate: string) {
    if (!titleText || !plan) return;
    setAdding(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Masuk dulu, ya.");
      const nextOrder = tasks.length
        ? Math.max(...tasks.map((item) => item.sort_order)) + 1
        : 0;
      const { data, error } = await supabase
        .from("tasks")
        .insert({
          user_id: user.id,
          application_id: plan.application_id,
          title: titleText,
          description: null,
          due_date: dueDate || null,
          status: "todo",
          source: "user",
          template_key: null,
          sort_order: nextOrder,
        })
        .select()
        .single();
      if (error) throw error;
      const created: PlanTask = {
        id: data.id,
        title: data.title,
        description: data.description ?? null,
        due_date: data.due_date ?? null,
        status: (data.status ?? "todo") as PlanTask["status"],
        source: "user",
        template_key: null,
        sort_order: data.sort_order ?? nextOrder,
        urgent: false,
      };
      created.urgent = isUrgent(created, today);
      setTasks((current) => [...current, created]);
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      router.refresh();
      show("Tugas ditambahkan.");
    } catch (error) {
      show(problemMessage(error));
    } finally {
      setAdding(false);
    }
  }

  async function changeDue(task: PlanTask, value: string) {
    const supabase = createClient();
    const { error } = await supabase
      .from("tasks")
      .update({ due_date: value || null })
      .eq("id", task.id);
    if (error) {
      show("Tanggal belum berubah. Coba lagi.");
      return;
    }
    setTasks((current) =>
      current.map((item) => {
        if (item.id !== task.id) return item;
        const next: PlanTask = { ...item, due_date: value || null };
        return { ...next, urgent: isUrgent(next, today) };
      }),
    );
    show(value ? "Tanggal tugas diperbarui." : "Tanggal tugas dikosongkan.");
  }

  async function editTask(task: PlanTask, nextTitle: string) {
    const cleaned = nextTitle.trim();
    if (!cleaned || cleaned === task.title) return;
    const supabase = createClient();
    const { error } = await supabase
      .from("tasks")
      .update({ title: cleaned })
      .eq("id", task.id);
    if (error) {
      show("Judul tugas belum berubah. Coba lagi.");
      return;
    }
    setTasks((current) =>
      current.map((item) =>
        item.id === task.id ? { ...item, title: cleaned } : item,
      ),
    );
    show("Judul tugas diperbarui.");
  }

  async function deleteTask(task: PlanTask) {
    const supabase = createClient();
    const { error } = await supabase.from("tasks").delete().eq("id", task.id);
    if (error) {
      show("Tugas belum terhapus. Coba lagi.");
      return;
    }
    setTasks((current) => current.filter((item) => item.id !== task.id));
    void queryClient.invalidateQueries({ queryKey: ["applications"] });
    router.refresh();
    show(`Tugas “${task.title}” dihapus.`);
  }

  async function updateDeadline(nextDeadline: string) {
    if (!plan || !token) return;
    setUpdatingSettings(true);
    try {
      const supabase = createClient();
      const normalized = nextDeadline.trim() || null;
      const [{ error: appError }, { error: postingError }] = await Promise.all([
        supabase
          .from("applications")
          .update({ deadline: normalized })
          .eq("id", plan.application_id),
        supabase
          .from("postings")
          .update({ deadline: normalized })
          .eq("id", postingId),
      ]);
      if (appError) throw appError;
      if (postingError) throw postingError;

      setPostingMeta((current) => ({ ...current, deadline: normalized }));
      const rebuilt = await buildPlan(
        postingId,
        { job_type: postingMeta.jobType, regenerate: true },
        token,
      );
      queryClient.setQueryData<Plan>(["plan", postingId, token], {
        ...rebuilt,
        deadline: normalized,
      });
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      router.refresh();
      show(
        normalized
          ? "Tenggat dan jadwal tugas diperbarui."
          : "Tenggat dikosongkan dan jadwal tugas diperbarui.",
      );
    } catch (error) {
      show(problemMessage(error));
    } finally {
      setUpdatingSettings(false);
    }
  }

  async function changeJobType(nextJobType: string) {
    if (!plan || !token || nextJobType === postingMeta.jobType) return;
    setUpdatingSettings(true);
    try {
      const rebuilt = await buildPlan(
        postingId,
        { job_type: nextJobType, regenerate: true },
        token,
      );
      setPostingMeta((current) => ({ ...current, jobType: nextJobType }));
      queryClient.setQueryData<Plan>(["plan", postingId, token], rebuilt);
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      router.refresh();
      show("Jalur magang dan daftar tugas bawaan diperbarui.");
    } catch (error) {
      show(problemMessage(error));
    } finally {
      setUpdatingSettings(false);
    }
  }

  async function saveNotes(nextNotes: string): Promise<boolean> {
    if (!plan) return false;
    const cleaned = nextNotes.trim().slice(0, MAX_NOTES_CHARS);
    setSavingNotes(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("applications")
        .update({ notes: cleaned || null })
        .eq("id", plan.application_id);
      if (error) throw error;
      setNotes(cleaned);
      void queryClient.invalidateQueries({ queryKey: ["applications"] });
      router.refresh();
      show("Catatan lamaran tersimpan.");
      return true;
    } catch {
      show("Catatan belum tersimpan. Coba lagi.");
      return false;
    } finally {
      setSavingNotes(false);
    }
  }

  function handleExportIcs() {
    if (!plan) return;
    const exported = downloadPlanIcs({
      postingId,
      title: postingMeta.title,
      company: postingMeta.company,
      deadline: plan.deadline ?? null,
      tasks,
    });
    if (!exported) {
      show("Belum ada tenggat atau tugas bertanggal untuk disimpan ke kalender.");
      return;
    }
    show(
      `Jadwal kalender diunduh (${exported.eventCount} agenda). Buka berkasnya untuk memasukkan ke kalender HP atau laptopmu.`,
    );
  }

  async function handleGuidePdfChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setReadingPdf(true);
    setGuideError(null);
    setPdfNotice(null);
    try {
      const {
        extractPdfTextLocally,
        MAX_GUIDE_FILE_BYTES,
        MAX_GUIDE_PAGES,
        CvPdfError,
      } = await import("@/lib/profile/extract-pdf");
      try {
        const extracted = await extractPdfTextLocally(file, {
          maxBytes: MAX_GUIDE_FILE_BYTES,
          maxPages: MAX_GUIDE_PAGES,
          documentLabel: "panduan",
        });
        if (extracted.length > MAX_GUIDE_CHARS) {
          setGuideText(extracted.slice(0, MAX_GUIDE_CHARS));
          setPdfNotice(
            `PDF "${file.name}" terbaca di perangkatmu. Teks diringkas ke ${MAX_GUIDE_CHARS.toLocaleString("id-ID")} karakter pertama; cek lalu tekan Baca panduan.`,
          );
        } else {
          setGuideText(extracted);
          setPdfNotice(
            `PDF "${file.name}" terbaca di perangkatmu (${extracted.length.toLocaleString("id-ID")} karakter). Cek teks di bawah lalu tekan Baca panduan.`,
          );
        }
      } catch (error) {
        if (error instanceof CvPdfError) {
          setGuideError(error.message);
        } else {
          setGuideError(
            "PDF panduan belum bisa dibaca. Coba salin teksnya manual lalu tempel di bawah.",
          );
        }
      }
    } finally {
      setReadingPdf(false);
      event.target.value = "";
    }
  }

  async function readGuide() {
    if (!guideText.trim() || !token) return;
    setReadingGuide(true);
    setGuideError(null);
    try {
      const result = await extractGuide(guideText, token);
      const steps = result.result?.steps ?? [];
      setGuideId(result.id ?? null);
      setGuideSteps(
        steps.map((step) => ({
          title: step.title,
          description: step.description ?? null,
          kind: step.kind,
        })),
      );
      setChosen(steps.map((_, index) => index));
      if (steps.length === 0) {
        setGuideError("Tidak ada langkah yang terbaca dari panduan itu.");
      }
    } catch (error) {
      setGuideError(problemMessage(error));
    } finally {
      setReadingGuide(false);
    }
  }

  const applyGuide = useMutation({
    mutationFn: () =>
      buildPlan(
        postingId,
        {
          guide_extraction_id: guideId,
          guide_step_indexes: chosen,
          regenerate: true,
        },
        token as string,
      ),
    onSuccess: (next) => {
      queryClient.setQueryData<Plan>(["plan", postingId, token], next);
      setGuideOpen(false);
      setGuideText("");
      setGuideSteps([]);
      setGuideId(null);
      setPdfNotice(null);
      router.refresh();
      show("Langkah dari panduan masuk ke peta.");
    },
    onError: (error) => setGuideError(problemMessage(error)),
  });

  if (!ready || query.isLoading) {
    return <PetaSkeleton />;
  }

  if (!token) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-lg border border-line bg-white p-8 text-center shadow-card">
        <Mascot
          pose="kind"
          alt="Maskot INTERNSYNC menjaga akses peta persiapan akun"
          size={128}
          className="w-28"
        />
        <div className="flex flex-col gap-1.5">
          <h1 className="font-head text-xl text-navy">Masuk dulu, ya</h1>
          <p className="font-body text-sm leading-relaxed text-ink-muted">
            Peta persiapan tersimpan di akunmu. Masuk untuk membuka dan
            mengubahnya.
          </p>
        </div>
        <Button asChild variant="primary">
          <Link href={`/masuk?next=${encodeURIComponent(`/peta/${postingId}`)}`}>
            Masuk ke akun
          </Link>
        </Button>
      </div>
    );
  }

  if (query.error) {
    return (
      <ErrorState
        title="Belum bisa membuka peta"
        description={problemMessage(query.error)}
        action={
          <Button type="button" variant="outline" onClick={() => void query.refetch()}>
            Coba lagi
          </Button>
        }
      />
    );
  }

  if (!plan) return null;

  return (
    <>
      <PetaView
        postingId={postingId}
        extractionId={postingMeta.extractionId}
        title={postingMeta.title}
        company={postingMeta.company}
        deadline={plan.deadline ?? null}
        jobType={postingMeta.jobType}
        appStatus={appStatus}
        updatingStatus={updatingStatus}
        remindersEnabled={remindersEnabled}
        tasks={tasks}
        today={today}
        adding={adding}
        updatingSettings={updatingSettings}
        notes={notes}
        savingNotes={savingNotes}
        onToggle={(task, checked) => toggle.mutate({ task, checked })}
        onChangeDue={(task, value) => void changeDue(task, value)}
        onEditTask={(task, nextTitle) => void editTask(task, nextTitle)}
        onDeleteTask={(task) => void deleteTask(task)}
        onUpdateDeadline={(nextDeadline) => void updateDeadline(nextDeadline)}
        onChangeJobType={(nextJobType) => void changeJobType(nextJobType)}
        onChangeAppStatus={(nextStatus) => void changeApplicationStatus(nextStatus)}
        onAddTask={(titleText, dueDate) => void addTask(titleText, dueDate)}
        onOpenGuide={() => {
          setGuideError(null);
          setPdfNotice(null);
          setGuideOpen(true);
        }}
        onSaveNotes={saveNotes}
        onExportIcs={handleExportIcs}
      />

      <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Panduan magang kampus</DialogTitle>
            <DialogDescription>
              Unggah PDF panduan (diproses langsung di perangkatmu tanpa
              diunggah ke server) atau tempel teksnya langsung. Hanya langkah
              yang kamu pilih yang masuk sebagai tugas.
            </DialogDescription>
          </DialogHeader>

          {guideSteps.length === 0 ? (
            <>
              <div className="flex flex-col gap-2 rounded-2xl border border-dashed border-line-strong bg-cloud/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-head text-sm font-semibold text-navy">
                      Baca dari berkas PDF (di perangkatmu)
                    </p>
                    <p className="font-body text-xs text-ink-muted">
                      Maks 10 MB, 25 halaman pertama. File PDF tidak dikirim ke
                      server.
                    </p>
                  </div>
                  <div className="shrink-0">
                    <input
                      id="guide-pdf-upload"
                      type="file"
                      accept="application/pdf,.pdf"
                      onChange={(event) => void handleGuidePdfChange(event)}
                      disabled={readingPdf || readingGuide}
                      className="peer sr-only"
                    />
                    <label
                      htmlFor="guide-pdf-upload"
                      className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-pill border border-line-strong bg-white px-4 font-body text-xs font-semibold text-navy transition-colors hover:border-action hover:text-action peer-focus-visible:shadow-focus peer-disabled:cursor-not-allowed peer-disabled:opacity-60"
                    >
                      {readingPdf ? (
                        <>
                          <Loader2
                            className="size-3.5 animate-spin"
                            aria-hidden="true"
                          />
                          Membaca PDF…
                        </>
                      ) : (
                        <>
                          <FileUp className="size-3.5" aria-hidden="true" />
                          Pilih PDF panduan
                        </>
                      )}
                    </label>
                  </div>
                </div>
                {pdfNotice ? (
                  <p
                    role="status"
                    className="rounded-xl border border-ok/30 bg-ok-bg px-3 py-2 font-body text-xs text-ok"
                  >
                    {pdfNotice}
                  </p>
                ) : null}
              </div>

              <PasteBox
                label="Teks panduan magang"
                value={guideText}
                onChange={setGuideText}
                placeholder="Tempel alur pengajuan surat pengantar, syarat SKS, atau langkah pendaftaran dari panduan kampusmu…"
                maxLength={MAX_GUIDE_CHARS}
              />
              {guideError ? (
                <p
                  role="alert"
                  className="rounded-xl border border-danger/30 bg-danger-bg px-3 py-2 font-body text-xs text-danger"
                >
                  {guideError}
                </p>
              ) : null}
              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setGuideOpen(false)}
                >
                  Batal
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  disabled={!guideText.trim() || readingGuide || readingPdf}
                  onClick={() => void readGuide()}
                >
                  {readingGuide ? "Membaca panduan…" : "Baca panduan"}
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <p className="font-body text-xs text-ink-muted">
                Centang langkah dari panduan kampus yang ingin kamu masukkan ke
                daftar tugas persiapan:
              </p>
              <ul className="flex flex-col gap-2">
                {guideSteps.map((step, index) => {
                  const selected = chosen.includes(index);
                  return (
                    <li key={`${step.title}-${index}`}>
                      <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-line bg-white p-3 transition-colors hover:border-line-strong">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={(event) => {
                            if (event.target.checked) {
                              setChosen((current) => [...current, index]);
                            } else {
                              setChosen((current) =>
                                current.filter((item) => item !== index),
                              );
                            }
                          }}
                          className="mt-1 size-4 shrink-0 accent-action"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-body text-sm font-medium text-navy">
                            {step.title}
                          </p>
                          {step.description ? (
                            <p className="mt-0.5 font-body text-xs text-ink-muted">
                              {step.description}
                            </p>
                          ) : null}
                        </div>
                      </label>
                    </li>
                  );
                })}
              </ul>
              {guideError ? (
                <p
                  role="alert"
                  className="rounded-xl border border-danger/30 bg-danger-bg px-3 py-2 font-body text-xs text-danger"
                >
                  {guideError}
                </p>
              ) : null}
              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setGuideSteps([]);
                    setGuideId(null);
                  }}
                >
                  Kembali
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  disabled={chosen.length === 0 || applyGuide.isPending}
                  onClick={() => applyGuide.mutate()}
                >
                  {applyGuide.isPending
                    ? "Menambahkan…"
                    : `Tambahkan ${chosen.length} langkah`}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
