"use client";

import {
  ArrowLeft,
  Clock,
  ExternalLink,
  FileSearch,
  History,
  Maximize2,
  MessageSquare,
  Minimize2,
  SendHorizontal,
  ShieldCheck,
  Square,
  SquarePen,
  Trash2,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

import { formatRelativeTimeId } from "@/lib/assistant/history-store";
import { quickChipsForPath } from "@/lib/assistant/knowledge";
import {
  matchBadgeMeta,
  safeOpportunityUrl,
  saveBedahPrefill,
  workModeLabel,
} from "@/lib/opportunities/format";

import { ActionLogCard } from "./action-log-card";
import { useAssistant } from "./assistant-context";
import { ConsultationExtras, ThinkingStatus } from "./consultation-panel";
import { MarkdownView } from "./markdown-view";

const WORKSPACE_PREFIXES = [
  "/beranda",
  "/bedah",
  "/lowongan",
  "/portofolio",
  "/hasil",
  "/kelayakan",
  "/peta",
  "/papan",
  "/latihan",
  "/akun",
];

function isWorkspaceRoute(pathname: string): boolean {
  return WORKSPACE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function AssistantShell() {
  const pathname = usePathname() ?? "/";
  const reduced = useReducedMotion();
  const {
    isOpen,
    mode,
    busy,
    streaming,
    messages,
    activeSessionId,
    savedSessions,
    close,
    toggleOpen,
    toggleMode,
    resetChat,
    selectSession,
    removeSession,
    clearHistory,
    stopStreaming,
    sendMessage,
    pickClarification,
    runSuggestedAction,
    sendFeedback,
    triggerUndo,
    applyPortfolioPreset,
    resolveConfirmation,
    navigateTo,
  } = useAssistant();

  const [draft, setDraft] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [clockTick, setClockTick] = useState<number>(0);
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const visible = isWorkspaceRoute(pathname);
  const isHasilRoute = pathname === "/hasil" || pathname.startsWith("/hasil/");
  const chips = quickChipsForPath(pathname);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = Math.min(el.scrollHeight, 140);
    el.style.height = `${Math.max(40, nextHeight)}px`;
  }, [draft, isOpen, mode, showHistory]);

  useEffect(() => {
    if (!isOpen) return;
    const interval = window.setInterval(() => {
      setClockTick(Date.now());
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (!showHistory) {
      inputRef.current?.focus();
    }
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (showHistory) {
          setShowHistory(false);
          return;
        }
        setShowHistory(false);
        close();
        launcherRef.current?.focus();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, showHistory, close]);

  useEffect(() => {
    if (!isOpen || showHistory) return;
    if (typeof feedEndRef.current?.scrollIntoView === "function") {
      feedEndRef.current.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "end",
      });
    }
  }, [messages, isOpen, showHistory, reduced]);

  if (!visible) return null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setDraft("");
    setShowHistory(false);
    setClockTick(Date.now());
    await sendMessage(text, pathname);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      const text = draft.trim();
      if (!text || busy) return;
      setDraft("");
      setShowHistory(false);
      setClockTick(Date.now());
      void sendMessage(text, pathname);
    }
  }

  const launcherOffsetClass = isHasilRoute
    ? "bottom-24 sm:bottom-24"
    : "bottom-20 sm:bottom-6";

  const panelClass =
    mode === "fullscreen"
      ? "fixed inset-3 sm:inset-6 z-50 flex flex-col overflow-hidden rounded-[28px] border border-line-strong bg-white shadow-float"
      : `fixed right-3 sm:right-5 z-50 ${launcherOffsetClass} flex h-[min(590px,calc(100dvh-8.5rem))] w-[min(400px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-[28px] border border-line-strong bg-white shadow-float`;

  return (
    <div className="pf-print-hide">
      {/* Full-screen dim backdrop */}
      <AnimatePresence>
        {isOpen && mode === "fullscreen" ? (
          <motion.div
            key="assistant-backdrop"
            initial={reduced ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reduced ? { duration: 0 } : { duration: 0.16 }}
            onClick={() => {
              setShowHistory(false);
              close();
            }}
            className="fixed inset-0 z-40 bg-navy/35"
            aria-hidden="true"
          />
        ) : null}
      </AnimatePresence>

      {/* Hybrid Popout / Full-Screen Panel */}
      <AnimatePresence>
        {isOpen ? (
          <motion.section
            key="assistant-panel"
            role="dialog"
            aria-modal={mode === "fullscreen"}
            aria-label="Asisten INTERNSYNC"
            data-testid="assistant-panel"
            data-mode={mode}
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
            transition={
              reduced ? { duration: 0 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
            }
            className={panelClass}
          >
            {/* Deep Navy Editorial Header */}
            <div className="flex items-center justify-between gap-1.5 bg-navy px-3.5 py-3 text-white sm:px-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="relative flex size-9 shrink-0 items-center justify-center rounded-2xl bg-white/10">
                  <Image
                    src={busy ? "/images/mascot/curious.webp" : "/images/mascot/happy.webp"}
                    alt=""
                    width={32}
                    height={32}
                    className="size-7 object-contain"
                  />
                  <span
                    className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-navy bg-ok"
                    aria-hidden="true"
                  />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate font-display text-sm font-semibold tracking-tight text-white">
                    {mode === "fullscreen" ? "Asisten INTERNSYNC" : "Asisten"}
                  </h2>
                  <p className="flex items-center gap-1 text-xs text-white/80">
                    <ShieldCheck className="size-3.5 shrink-0 text-sky" aria-hidden="true" />
                    <span className="truncate">
                      {mode === "fullscreen" ? "Profil aman · teman magangmu" : "Profil aman"}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setClockTick(Date.now());
                    setShowHistory((prev) => !prev);
                  }}
                  aria-label="Riwayat obrolan"
                  aria-pressed={showHistory}
                  title="Riwayat obrolan"
                  data-testid="assistant-history-toggle"
                  className={`relative inline-flex size-11 items-center justify-center rounded-full transition-colors ${
                    showHistory
                      ? "bg-white/20 text-white"
                      : "text-white/80 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <History className="size-4" aria-hidden="true" />
                  {savedSessions.length > 0 && !showHistory ? (
                    <span
                      className="absolute top-2 right-2 size-2 rounded-full bg-sky"
                      aria-hidden="true"
                    />
                  ) : null}
                </button>

                {messages.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      resetChat();
                      setShowHistory(false);
                    }}
                    aria-label="Mulai obrolan baru"
                    title="Obrolan baru"
                    data-testid="assistant-new-chat"
                    className="inline-flex size-11 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <SquarePen className="size-4" aria-hidden="true" />
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={toggleMode}
                  aria-label={
                    mode === "fullscreen"
                      ? "Kembali ke mode popout"
                      : "Perbesar ke layar penuh"
                  }
                  title={mode === "fullscreen" ? "Mode popout" : "Layar penuh"}
                  data-testid="assistant-mode-toggle"
                  className="inline-flex size-11 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10 hover:text-white"
                >
                  {mode === "fullscreen" ? (
                    <Minimize2 className="size-4" aria-hidden="true" />
                  ) : (
                    <Maximize2 className="size-4" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowHistory(false);
                    close();
                    launcherRef.current?.focus();
                  }}
                  aria-label="Tutup asisten"
                  title="Tutup (Esc)"
                  data-testid="assistant-close"
                  className="inline-flex size-11 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Body: Chat History Drawer OR Live Conversation Feed */}
            {showHistory ? (
              <div
                data-testid="assistant-history-view"
                className="flex flex-1 flex-col overflow-y-auto bg-cloud/55 px-4 py-4"
              >
                <div
                  className={
                    mode === "fullscreen"
                      ? "mx-auto w-full max-w-3xl space-y-3"
                      : "space-y-3"
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setShowHistory(false)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-pill px-2.5 text-xs font-semibold text-navy transition-colors hover:bg-white"
                    >
                      <ArrowLeft className="size-4" aria-hidden="true" />
                      <span>Kembali ke obrolan</span>
                    </button>

                    {savedSessions.length > 0 ? (
                      <button
                        type="button"
                        onClick={clearHistory}
                        className="min-h-11 rounded-pill px-3 text-xs font-medium text-ink-muted transition-colors hover:bg-white hover:text-err"
                      >
                        Hapus semua
                      </button>
                    ) : null}
                  </div>

                  <p className="px-1 text-xs text-ink-muted">
                    Riwayat disimpan lokal di browsermu saja (tidak dikirim ke server atau AI).
                  </p>

                  {savedSessions.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-line-strong bg-white/80 px-4 py-8 text-center">
                      <MessageSquare
                        className="mx-auto size-6 text-ink-muted"
                        aria-hidden="true"
                      />
                      <p className="mt-2 text-sm font-medium text-navy">
                        Belum ada riwayat obrolan
                      </p>
                      <p className="mt-1 text-xs text-ink-muted">
                        Obrolan yang kamu mulai bakal otomatis tersimpan di sini biar gampang dibuka lagi.
                      </p>
                    </div>
                  ) : (
                    <ul className="space-y-2" aria-label="Daftar riwayat obrolan">
                      {savedSessions.map((sess) => {
                        const isCurrent = sess.id === activeSessionId;
                        return (
                          <li
                            key={sess.id}
                            className={`flex items-center gap-2 rounded-2xl border bg-white p-2 transition-colors ${
                              isCurrent
                                ? "border-action bg-sky-soft/25"
                                : "border-line hover:border-line-strong"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                selectSession(sess.id);
                                setShowHistory(false);
                              }}
                              className="min-h-11 min-w-0 flex-1 px-2 py-1 text-left"
                            >
                              <p className="truncate text-sm font-medium text-navy">
                                {sess.title}
                              </p>
                              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-muted">
                                <Clock className="size-3 shrink-0" aria-hidden="true" />
                                <span>
                                  {formatRelativeTimeId(
                                    sess.updatedAt,
                                    clockTick || undefined,
                                  )}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{sess.messages.length} pesan</span>
                              </p>
                            </button>

                            <button
                              type="button"
                              onClick={() => removeSession(sess.id)}
                              aria-label={`Hapus obrolan ${sess.title}`}
                              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-err-soft hover:text-err"
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            ) : (
              <div
                role="log"
                aria-live="polite"
                aria-relevant="additions text"
                className="flex-1 overflow-y-auto bg-cloud/55 px-4 py-4"
              >
                <div
                  className={
                    mode === "fullscreen"
                      ? "mx-auto w-full max-w-3xl space-y-4"
                      : "space-y-4"
                  }
                >
                  {messages.length === 0 ? (
                    <div className="mx-auto flex max-w-md flex-col items-center py-4 text-center">
                      <Image
                        src="/images/mascot/cheerful.webp"
                        alt="Maskot Asisten INTERNSYNC"
                        width={84}
                        height={84}
                        className="size-20 object-contain"
                      />
                      <h3 className="mt-3 font-display text-base font-semibold text-navy">
                        Halo! Mau ngobrol atau dibantu apa hari ini?
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                        Cerita santai aja pakai bahasamu sendiri. Kamu bisa curhat atau tanya apa
                        pun soal magang, CV, dan wawancara, minta review profilmu, atau langsung
                        suruh aku rapikan profil dan papan lamaran.
                      </p>

                      <div className="mt-4 flex w-full flex-wrap justify-center gap-2">
                        {chips.map((chip) => (
                          <button
                            key={chip.label}
                            type="button"
                            disabled={busy}
                            onClick={() => void sendMessage(chip.prompt, pathname)}
                            className="min-h-11 rounded-pill border border-line-strong bg-white px-3.5 py-2 text-xs font-medium text-navy transition-colors hover:border-action hover:text-action disabled:opacity-50"
                          >
                            {chip.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const timeLabel = formatRelativeTimeId(
                        msg.createdAt,
                        clockTick || undefined,
                      );
                      return (
                        <div
                          key={msg.id}
                          className={
                            msg.role === "user"
                              ? "flex flex-col items-end"
                              : "flex items-start gap-2.5"
                          }
                        >
                          {msg.role === "assistant" ? (
                            <div className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-xl border border-line bg-white">
                              <Image
                                src={
                                  msg.isBusy
                                    ? "/images/mascot/curious.webp"
                                    : "/images/mascot/happy.webp"
                                }
                                alt=""
                                width={24}
                                height={24}
                                className="size-6 object-contain"
                              />
                            </div>
                          ) : null}

                          <div
                            className={
                              msg.role === "user"
                                ? "flex max-w-[85%] flex-col items-end"
                                : "min-w-0 max-w-[88%] flex-1"
                            }
                          >
                            <div
                              className={
                                msg.role === "user"
                                  ? "rounded-2xl rounded-br-sm bg-navy px-4 py-2.5 text-sm leading-relaxed text-white"
                                  : "rounded-2xl rounded-bl-sm border border-line bg-white px-4 py-3 text-sm leading-relaxed text-ink"
                              }
                            >
                              {msg.role === "assistant" && msg.isConsultation ? (
                                <ThinkingStatus
                                  streaming={msg.isStreaming}
                                  thinkingStartedAt={msg.thinkingStartedAt}
                                  thinkingDurationMs={msg.thinkingDurationMs}
                                />
                              ) : null}

                              {msg.role === "assistant" ? (
                                <MarkdownView
                                  text={msg.text}
                                  streaming={msg.isStreaming}
                                  onNavigate={navigateTo}
                                />
                              ) : (
                                <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                              )}

                              {msg.role === "assistant" && msg.isConsultation ? (
                                <ConsultationExtras
                                  sources={msg.sources}
                                  suggestedActions={msg.suggestedActions}
                                  executedActionIndexes={msg.executedActionIndexes}
                                  fallbackMode={msg.fallbackMode}
                                  usedLlm={msg.usedLlm}
                                  streaming={msg.isStreaming}
                                  feedbackChoice={msg.feedbackChoice}
                                  feedbackNote={msg.feedbackNote}
                                  disabled={busy}
                                  onRunSuggestedAction={(idx) =>
                                    void runSuggestedAction(msg.id, idx, pathname)
                                  }
                                  onFeedback={(helpful) => void sendFeedback(msg.id, helpful)}
                                />
                              ) : null}

                              {msg.role === "assistant" &&
                              msg.opportunities &&
                              msg.opportunities.length > 0 ? (
                                <div
                                  className="mt-3 flex flex-col gap-2"
                                  data-testid="assistant-opportunities-list"
                                >
                                  {msg.opportunities.map((opp) => {
                                    const badge = opp.match
                                      ? matchBadgeMeta(opp.match)
                                      : null;
                                    const safeUrl = safeOpportunityUrl(
                                      opp.source_url,
                                    );
                                    return (
                                      <div
                                        key={opp.id}
                                        data-testid="assistant-opportunity-card"
                                        className="rounded-xl border border-line bg-cloud/35 p-3"
                                      >
                                        <div className="flex items-start justify-between gap-2">
                                          <div className="min-w-0">
                                            <p className="font-head text-xs font-bold text-navy">
                                              {opp.title}
                                            </p>
                                            <p className="truncate font-body text-xs text-ink-muted">
                                              {opp.company} · {opp.location} ·{" "}
                                              {workModeLabel(opp.work_mode)}
                                            </p>
                                          </div>
                                          {badge ? (
                                            <span
                                              className={`shrink-0 rounded-pill px-2 py-0.5 font-mono text-xs font-semibold ${badge.className}`}
                                            >
                                              {opp.match?.score}%
                                            </span>
                                          ) : null}
                                        </div>
                                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              saveBedahPrefill(opp);
                                              if (mode === "fullscreen") close();
                                              navigateTo("/bedah");
                                            }}
                                            className="inline-flex min-h-11 items-center gap-1 rounded-pill bg-action px-3 font-body text-xs font-semibold text-white transition-colors hover:bg-action-hover"
                                          >
                                            <FileSearch
                                              className="size-3.5"
                                              aria-hidden="true"
                                            />
                                            Bedah &amp; Cek Kelayakan
                                          </button>
                                          {safeUrl ? (
                                            <a
                                              href={safeUrl}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="inline-flex min-h-11 items-center gap-1 rounded-pill border border-line bg-white px-3 font-body text-xs font-semibold text-navy hover:bg-cloud"
                                            >
                                              Sumber
                                              <ExternalLink
                                                className="size-3"
                                                aria-hidden="true"
                                              />
                                            </a>
                                          ) : null}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : null}

                              {msg.role === "assistant" &&
                              msg.portfolioPresets &&
                              msg.portfolioPresets.length > 0 ? (
                                <div
                                  className="mt-3 flex flex-col gap-2"
                                  data-testid="assistant-portfolio-presets"
                                >
                                  {msg.portfolioPresets.map((preset) => {
                                    const isApplied = msg.appliedPresetId === preset.id;
                                    const isRecommended = msg.recommendedPresetId === preset.id;
                                    return (
                                      <div
                                        key={preset.id}
                                        data-testid="assistant-portfolio-preset-card"
                                        className={`rounded-xl border p-3 transition-colors ${
                                          isApplied
                                            ? "border-action bg-tint/60"
                                            : isRecommended
                                              ? "border-action/50 bg-cloud/40"
                                              : "border-line bg-cloud/35"
                                        }`}
                                      >
                                        <div className="flex items-start justify-between gap-2">
                                          <div className="min-w-0">
                                            <p className="font-head text-xs font-bold text-navy">
                                              {preset.label}
                                            </p>
                                            <p className="mt-0.5 font-body text-xs leading-snug text-ink-muted">
                                              {preset.tagline}
                                            </p>
                                            <p className="mt-1 font-mono text-[10px] text-ink-muted">
                                              Cocok: {preset.bestFor}
                                            </p>
                                          </div>
                                          {isRecommended ? (
                                            <span className="shrink-0 rounded-pill bg-tint px-2 py-0.5 font-mono text-[10px] font-semibold text-action">
                                              Cocok
                                            </span>
                                          ) : null}
                                        </div>
                                        <div className="mt-2.5">
                                          <button
                                            type="button"
                                            disabled={busy}
                                            onClick={() => {
                                              applyPortfolioPreset(msg.id, preset.id, pathname);
                                              if (mode === "fullscreen") close();
                                            }}
                                            className={`inline-flex min-h-11 items-center rounded-pill px-3.5 font-body text-xs font-semibold transition-colors ${
                                              isApplied
                                                ? "border border-action bg-white text-action"
                                                : "bg-action text-white hover:bg-action-hover"
                                            }`}
                                          >
                                            {isApplied ? "Diterapkan di pratinjau" : "Terapkan gaya ini"}
                                          </button>
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : null}

                              {msg.role === "assistant" ? (
                                <ActionLogCard
                                  steps={msg.steps}
                                  chips={msg.chips}
                                  targetLink={msg.targetLink}
                                  undo={msg.undo}
                                  undone={msg.undone}
                                  confirmation={msg.confirmation}
                                  confirmationResolved={msg.confirmationResolved}
                                  clarificationOptions={msg.clarificationOptions}
                                  disabled={busy}
                                  onNavigate={navigateTo}
                                  onUndo={() => void triggerUndo(msg.id)}
                                  onConfirm={(approved) =>
                                    void resolveConfirmation(msg.id, approved)
                                  }
                                  onClarify={(intent) =>
                                    void pickClarification(msg.id, intent, pathname)
                                  }
                                />
                              ) : null}
                            </div>

                            {timeLabel && !msg.isStreaming ? (
                              <time
                                dateTime={msg.createdAt}
                                className="mt-1 px-1 text-xs text-ink-muted"
                              >
                                {timeLabel}
                              </time>
                            ) : null}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={feedEndRef} />
                </div>
              </div>
            )}

            {/* Context Quick Chips Strip (auto-folds while typing for spacious auto-grow composer) */}
            {!showHistory && messages.length > 0 && draft.trim().length === 0 ? (
              <div className="border-t border-line bg-white px-3.5 py-2">
                <div
                  className={
                    mode === "fullscreen"
                      ? "scrollbar-none mx-auto flex w-full max-w-3xl gap-1.5 overflow-x-auto"
                      : "scrollbar-none flex gap-1.5 overflow-x-auto"
                  }
                >
                  {chips.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      disabled={busy}
                      onClick={() => void sendMessage(chip.prompt, pathname)}
                      className="min-h-11 shrink-0 rounded-pill border border-line bg-cloud/70 px-3 py-1.5 text-xs font-medium text-ink transition-colors hover:border-action hover:text-action disabled:opacity-50"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Unified Auto-Grow Composer (ChatGPT / Gemini style) */}
            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="border-t border-line bg-white px-3.5 pt-2.5 pb-3"
            >
              <div className={mode === "fullscreen" ? "mx-auto w-full max-w-3xl" : ""}>
                <div className="flex items-end gap-1.5 rounded-[24px] border border-line-strong bg-cloud/45 py-1.5 pr-1.5 pl-3.5 transition-colors focus-within:border-action focus-within:bg-white focus-within:shadow-focus">
                  <textarea
                    ref={inputRef}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={handleKeyDown}
                    rows={1}
                    spellCheck={false}
                    placeholder="Tanya magang atau ketik perintah..."
                    aria-label="Ketik pesan untuk Asisten INTERNSYNC"
                    data-testid="assistant-input"
                    className="scrollbar-none max-h-[140px] min-h-[40px] flex-1 resize-none overflow-y-auto bg-transparent py-2 text-sm leading-relaxed text-ink placeholder:text-ink-muted focus:outline-none focus-visible:shadow-none"
                  />
                  {streaming ? (
                    <button
                      type="button"
                      onClick={stopStreaming}
                      aria-label="Hentikan jawaban"
                      data-testid="assistant-stop"
                      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-navy text-white transition-colors hover:bg-navy/90"
                    >
                      <Square className="size-4 fill-current" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={busy || draft.trim().length === 0}
                      aria-label="Kirim pesan"
                      data-testid="assistant-send"
                      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-action text-white transition-colors hover:bg-action-hover disabled:opacity-45"
                    >
                      <SendHorizontal className="size-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
                <p className="mt-1.5 px-1 text-xs text-ink-muted">
                  Enter kirim · Shift+Enter baris baru · Profil aman
                </p>
              </div>
            </form>
          </motion.section>
        ) : null}
      </AnimatePresence>

      {/* Floating Mascot Launcher (Bottom-Right) */}
      {!isOpen ? (
        <motion.button
          ref={launcherRef}
          type="button"
          onClick={toggleOpen}
          aria-label="Buka Asisten INTERNSYNC"
          data-testid="assistant-launcher"
          data-tour-target="assistant-launcher"
          initial={reduced ? false : { opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={reduced ? { duration: 0 } : { duration: 0.18 }}
          className={`fixed right-4 z-40 ${launcherOffsetClass} inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-pill border border-white/15 bg-navy p-2 text-sm font-semibold text-white shadow-float transition-transform hover:scale-[1.02] active:scale-[0.98] sm:py-1.5 sm:pr-4 sm:pl-2`}
        >
          <span className="relative flex size-9 items-center justify-center rounded-full bg-white/10">
            <Image
              src="/images/mascot/cheerful.webp"
              alt=""
              width={32}
              height={32}
              className="size-8 object-contain"
            />
            <span
              className="absolute right-0 bottom-0 size-2.5 rounded-full border-2 border-navy bg-ok"
              aria-hidden="true"
            />
          </span>
          <span className="hidden sm:inline">Asisten</span>
        </motion.button>
      ) : null}
    </div>
  );
}
