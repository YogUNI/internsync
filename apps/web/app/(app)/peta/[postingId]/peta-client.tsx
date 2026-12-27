"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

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
import { useAccessToken } from "@/lib/auth/use-access-token";
import { isUrgent } from "@/lib/plan/view";
import { createClient } from "@/lib/supabase/client";

import { PetaSkeleton } from "./_components/peta-skeleton";
import { PetaView } from "./_components/peta-view";

export function PetaClient({ postingId }: { postingId: string }) {
  const { token, ready } = useAccessToken();
  const queryClient = useQueryClient();
  const { show } = useToast();

  const [postingMeta, setPostingMeta] = useState<{
    title: string | null;
    company: string | null;
    deadline: string | null;
    jobType: string;
  }>({ title: null, company: null, deadline: null, jobType: "tidak_jelas" });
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
      .select("title, company, deadline, job_type")
      .eq("id", postingId)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled && data) {
          setPostingMeta({
            title: data.title ?? null,
            company: data.company ?? null,
            deadline: data.deadline ?? null,
            jobType: data.job_type ?? "tidak_jelas",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [postingId, ready, token]);

  const plan = query.data;
  const tasks = useMemo(() => plan?.tasks ?? [], [plan]);
  const today = useMemo(() => new Date(), []);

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
    },
    onError: (error, _variables, context) => {
      if (context?.before) {
        setTasks(() => context.before);
      }
      show(problemMessage(error));
      void query.refetch();
    },
  });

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
    show("Tugas dihapus.");
  }

  async function updateDeadline(nextDeadline: string) {
    if (!plan || !token) return;
    setUpdatingSettings(true);
    try {
      const supabase = createClient();
      const normalized = nextDeadline.trim() || null;
      const { error } = await supabase
        .from("applications")
        .update({ deadline: normalized })
        .eq("id", plan.application_id);
      if (error) throw error;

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
      show("Tenggat dan jadwal tugas diperbarui.");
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
      show("Jalur magang diperbarui.");
    } catch (error) {
      show(problemMessage(error));
    } finally {
      setUpdatingSettings(false);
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
        <Image
          src="/images/mascot/owl-vault.jpg"
          alt="Maskot menjaga akses peta persiapan akun"
          width={112}
          height={112}
          className="size-28 rounded-lg border border-line object-cover"
        />
        <div className="flex flex-col gap-1.5">
          <h1 className="font-head text-xl text-navy">Masuk dulu, ya</h1>
          <p className="font-body text-sm leading-relaxed text-ink-muted">
            Peta persiapan tersimpan di akunmu. Masuk untuk membuka dan
            mengubahnya.
          </p>
        </div>
        <Link
          href={`/masuk?next=${encodeURIComponent(`/peta/${postingId}`)}`}
          className="inline-flex min-h-11 items-center rounded-sm bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover"
        >
          Masuk ke akun
        </Link>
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
    <>
      <PetaView
        postingId={postingId}
        title={postingMeta.title}
        company={postingMeta.company}
        deadline={plan.deadline ?? postingMeta.deadline ?? null}
        jobType={postingMeta.jobType}
        tasks={tasks}
        today={today}
        adding={adding}
        updatingSettings={updatingSettings}
        onToggle={(task, checked) => toggle.mutate({ task, checked })}
        onChangeDue={(task, value) => void changeDue(task, value)}
        onEditTask={(task, nextTitle) => void editTask(task, nextTitle)}
        onDeleteTask={(task) => void deleteTask(task)}
        onUpdateDeadline={(nextDeadline) => void updateDeadline(nextDeadline)}
        onChangeJobType={(nextJobType) => void changeJobType(nextJobType)}
        onAddTask={(titleText, dueDate) => void addTask(titleText, dueDate)}
        onOpenGuide={() => setGuideOpen(true)}
      />

      <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Tempel panduan magang</DialogTitle>
            <DialogDescription>
              Panduan hanya dipakai untuk membaca langkah. Teksnya tidak
              disimpan; yang tersimpan hanya langkah yang kamu pilih sebagai
              tugas.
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
                  <li key={index}>
                    <label
                      htmlFor={`guide-step-${index}`}
                      className="flex min-h-11 cursor-pointer items-start gap-3 rounded-sm border border-line bg-cloud/40 px-3 py-2.5 transition-colors hover:bg-cloud"
                    >
                      <input
                        id={`guide-step-${index}`}
                        type="checkbox"
                        className="mt-1 size-4 shrink-0"
                        checked={chosen.includes(index)}
                        onChange={(event) =>
                          setChosen((current) =>
                            event.target.checked
                              ? [...current, index]
                              : current.filter((item) => item !== index),
                          )
                        }
                      />
                      <span className="font-body text-sm text-ink">
                        {step.title}
                        {step.description ? (
                          <span className="block text-xs text-ink-muted">
                            {step.description}
                          </span>
                        ) : null}
                      </span>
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
    </>
  );
}
