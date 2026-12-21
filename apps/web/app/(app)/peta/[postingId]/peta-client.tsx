"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { ArrowLeft, CalendarPlus, FileText, Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { EmptyState } from "@/components/domain/empty-state";
import { ErrorState } from "@/components/domain/error-state";
import { PasteBox } from "@/components/domain/paste-box";
import { RouteTimeline } from "@/components/domain/route-timeline";
import { TaskItem } from "@/components/domain/task-item";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import {
  buildPlan,
  extractGuide,
  type Plan,
  type PlanTask,
} from "@/lib/api/client";
import { problemMessage } from "@/lib/api/problem";
import { useAccessToken } from "@/lib/auth/use-access-token";
import {
  formatDue,
  isUrgent,
  progressOf,
  sourceLabel,
  timelineFor,
} from "@/lib/plan/view";
import { createClient } from "@/lib/supabase/client";

const STATUS_LABEL: Record<string, string> = {
  todo: "Belum",
  doing: "Sedang dikerjakan",
  done: "Selesai",
};

export function PetaClient({ postingId }: { postingId: string }) {
  const { token, ready } = useAccessToken();
  const queryClient = useQueryClient();
  const { show } = useToast();

  const [title, setTitle] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [newDue, setNewDue] = useState("");
  const [adding, setAdding] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [guideText, setGuideText] = useState("");
  const [guideId, setGuideId] = useState<string | null>(null);
  const [guideSteps, setGuideSteps] = useState<
    { title: string; description: string | null; kind: string }[]
  >([]);
  const [chosen, setChosen] = useState<number[]>([]);
  const [guideError, setGuideError] = useState<string | null>(null);
  const [readingGuide, setReadingGuide] = useState(false);

  const query = useQuery({
    queryKey: ["plan", postingId, token],
    queryFn: ({ signal }) => buildPlan(postingId, {}, token as string, signal),
    enabled: ready && Boolean(token),
    retry: false,
    staleTime: 0,
  });

  useEffect(() => {
    if (!ready || !token) return;
    let cancelled = false;
    const supabase = createClient();
    void supabase
      .from("postings")
      .select("title")
      .eq("id", postingId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled && data?.title) setTitle(data.title);
      });
    return () => {
      cancelled = true;
    };
  }, [postingId, ready, token]);

  const plan = query.data;
  const tasks = useMemo(() => plan?.tasks ?? [], [plan]);
  const today = useMemo(() => new Date(), []);
  const progress = progressOf(tasks);
  const timeline = useMemo(
    () => timelineFor(tasks, plan?.deadline ?? null, today),
    [tasks, plan?.deadline, today],
  );

  function setTasks(updater: (current: PlanTask[]) => PlanTask[]) {
    queryClient.setQueryData<Plan>(["plan", postingId, token], (current) =>
      current ? { ...current, tasks: updater(current.tasks) } : current,
    );
  }

  const toggle = useMutation({
    mutationFn: async ({ task, checked }: { task: PlanTask; checked: boolean }) => {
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
        current.map((item) =>
          item.id === task.id
            ? { ...item, status: checked ? "done" : "todo" }
            : item,
        ),
      );
      return { before };
    },
    onError: (error) => {
      show(problemMessage(error));
      void query.refetch();
    },
  });

  async function addTask() {
    const titleText = newTitle.trim();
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
          due_date: newDue || null,
          status: "todo",
          source: "user",
          template_key: null,
          sort_order: nextOrder,
        })
        .select()
        .single();
      if (error) throw error;
      setTasks((current) => [
        ...current,
        {
          id: data.id,
          title: data.title,
          description: data.description ?? null,
          due_date: data.due_date ?? null,
          status: (data.status ?? "todo") as PlanTask["status"],
          source: "user",
          template_key: null,
          sort_order: data.sort_order ?? nextOrder,
          urgent: false,
        },
      ]);
      setNewTitle("");
      setNewDue("");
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
      current.map((item) =>
        item.id === task.id ? { ...item, due_date: value || null } : item,
      ),
    );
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
      show("Langkah dari panduan masuk ke peta.");
    },
    onError: (error) => setGuideError(problemMessage(error)),
  });

  if (!ready) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-8 w-60" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (!token) {
    return (
      <ErrorState
        title="Masuk dulu, ya"
        description="Peta persiapan tersimpan di akunmu. Masuk untuk membuka dan mengubahnya."
        action={
          <Link
            href={`/masuk?next=${encodeURIComponent(`/peta/${postingId}`)}`}
            className="inline-flex min-h-11 items-center rounded-md bg-action px-4 font-body text-sm font-semibold text-white hover:bg-action-hover"
          >
            Masuk
          </Link>
        }
      />
    );
  }

  if (query.isLoading) {
    return (
      <div className="flex flex-col gap-3" aria-live="polite">
        <Skeleton className="h-8 w-60" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-40 w-full" />
        <p className="font-body text-sm text-ink-muted">Menyusun peta…</p>
      </div>
    );
  }

  if (query.error) {
    return (
      <ErrorState
        title="Belum bisa membuka peta"
        description={problemMessage(query.error)}
        action={
          <Button type="button" variant="outline" onClick={() => query.refetch()}>
            Coba lagi
          </Button>
        }
      />
    );
  }

  if (!plan) return null;

  return (
    <section className="flex flex-col gap-5 pb-10" data-testid="peta">
      <header className="flex flex-col gap-1">
        <Link
          href={`/kelayakan/${postingId}`}
          className="inline-flex min-h-11 w-fit items-center gap-1 font-body text-sm font-semibold text-action hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Kembali ke kelayakan
        </Link>
        <p className="font-mono text-xs tracking-wide text-ink-muted">
          Peta persiapan
        </p>
        <h1 className="font-head text-3xl text-navy">
          {title ?? "Peta persiapanmu"}
        </h1>
        <p className="font-body text-sm text-ink-muted">
          {plan.deadline
            ? `Tenggat lamaran ${formatDue(plan.deadline)}.`
            : "Lowongan ini tidak punya tenggat di data yang terbaca — tanggal tugas dibiarkan kosong."}
        </p>
      </header>

      <div className="flex flex-col gap-2" data-testid="plan-progress">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-body text-sm text-ink">
            {progress.done} dari {progress.total} selesai
          </p>
          <p className="font-mono text-xs text-ink-muted">{progress.percent}%</p>
        </div>
        <Progress value={progress.percent} aria-label="Progres peta persiapan" />
      </div>

      <div className="rounded-lg border border-line bg-white p-4">
        <div className="hidden md:block">
          <RouteTimeline items={timeline} orientation="horizontal" />
        </div>
        <div className="md:hidden">
          <RouteTimeline items={timeline} orientation="vertical" />
        </div>
      </div>

      <div className="rounded-lg border border-line bg-white px-4">
        {tasks.length === 0 ? (
          <div className="py-6">
            <EmptyState
              icon={CalendarPlus}
              title="Belum ada tugas"
              description="Tambahkan tugas sendiri atau tempel panduan magang dari kampusmu."
            />
          </div>
        ) : (
          <ul className="flex flex-col">
            {tasks.map((task) => (
              <li key={task.id} data-testid="plan-task">
                <TaskItem
                  title={task.title}
                  due={formatDue(task.due_date)}
                  urgent={task.urgent || isUrgent(task, today)}
                  source={sourceLabel(task.source)}
                  checked={task.status === "done"}
                  onCheckedChange={(checked) => toggle.mutate({ task, checked })}
                />
                <div className="flex flex-wrap items-center gap-2 pb-2 pl-14">
                  <label
                    htmlFor={`due-${task.id}`}
                    className="font-body text-xs text-ink-muted"
                  >
                    Tanggal
                  </label>
                  <Input
                    id={`due-${task.id}`}
                    type="date"
                    value={task.due_date ?? ""}
                    onChange={(event) => void changeDue(task, event.target.value)}
                    className="h-9 w-40"
                    aria-label={`Tanggal ${task.title}`}
                  />
                  {task.status === "doing" ? (
                    <span className="font-body text-xs text-ink-muted">
                      {STATUS_LABEL.doing}
                    </span>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-lg border border-line bg-white p-4">
        <h2 className="font-head text-lg text-navy">Tambah tugas sendiri</h2>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex flex-1 flex-col gap-1">
            <label htmlFor="new-task" className="font-body text-sm text-ink">
              Judul tugas
            </label>
            <Input
              id="new-task"
              value={newTitle}
              onChange={(event) => setNewTitle(event.target.value)}
              placeholder="Contoh: minta tanda tangan dosen pembimbing"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="new-due" className="font-body text-sm text-ink">
              Tanggal (opsional)
            </label>
            <Input
              id="new-due"
              type="date"
              value={newDue}
              onChange={(event) => setNewDue(event.target.value)}
              className="w-44"
            />
          </div>
          <Button type="button" onClick={() => void addTask()} disabled={adding || !newTitle.trim()}>
            <Plus className="size-4" aria-hidden="true" />
            Tambah
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-2 rounded-lg border border-line bg-cloud p-4">
        <h2 className="font-head text-lg text-navy">
          Punya panduan magang dari kampusmu?
        </h2>
        <p className="max-w-prose font-body text-sm text-ink-muted">
          Tempel panduannya; kami baca langkahnya lalu kamu pilih mana yang dipakai.
          Kami tidak menghubungi kampusmu.
        </p>
        <Button
          type="button"
          variant="outline"
          className="w-fit"
          onClick={() => setGuideOpen(true)}
        >
          <FileText className="size-4" aria-hidden="true" />
          Tempel panduan
        </Button>
      </div>

      <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Tempel panduan magang</DialogTitle>
            <DialogDescription>
              Panduan hanya dipakai untuk membaca langkah. Teksnya tidak disimpan;
              yang tersimpan hanya langkah yang kamu pilih sebagai tugas.
            </DialogDescription>
          </DialogHeader>

          {guideSteps.length === 0 ? (
            <>
              <PasteBox
                value={guideText}
                onChange={setGuideText}
                maxLength={20000}
                placeholder="Tempel teks panduan magang kampusmu di sini…"
                label="Teks panduan"
                id="guide-paste"
              />
              {guideError ? (
                <p role="alert" className="font-body text-sm text-danger">
                  {guideError}
                </p>
              ) : null}
              <DialogFooter>
                <Button
                  type="button"
                  onClick={() => void readGuide()}
                  disabled={readingGuide || !guideText.trim()}
                >
                  {readingGuide ? "Membaca panduan…" : "Baca panduan"}
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <p className="font-body text-sm text-ink">
                Pilih langkah yang mau masuk ke peta:
              </p>
              <ul className="flex flex-col gap-2">
                {guideSteps.map((step, index) => (
                  <li key={index} className="flex items-start gap-2">
                    <input
                      id={`guide-step-${index}`}
                      type="checkbox"
                      className="mt-1 size-4"
                      checked={chosen.includes(index)}
                      onChange={(event) =>
                        setChosen((current) =>
                          event.target.checked
                            ? [...current, index]
                            : current.filter((item) => item !== index),
                        )
                      }
                    />
                    <label
                      htmlFor={`guide-step-${index}`}
                      className="font-body text-sm text-ink"
                    >
                      {step.title}
                      {step.description ? (
                        <span className="block text-xs text-ink-muted">
                          {step.description}
                        </span>
                      ) : null}
                    </label>
                  </li>
                ))}
              </ul>
              {guideError ? (
                <p role="alert" className="font-body text-sm text-danger">
                  {guideError}
                </p>
              ) : null}
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setGuideSteps([]);
                    setGuideId(null);
                  }}
                >
                  Tempel ulang
                </Button>
                <Button
                  type="button"
                  onClick={() => applyGuide.mutate()}
                  disabled={chosen.length === 0 || applyGuide.isPending}
                >
                  {applyGuide.isPending ? "Menambahkan…" : "Tambahkan ke peta"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}