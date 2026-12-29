"use client";

import {
  Maximize2,
  Minimize2,
  RotateCcw,
  SendHorizontal,
  ShieldCheck,
  Square,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

import { quickChipsForPath } from "@/lib/assistant/knowledge";

import { ActionLogCard } from "./action-log-card";
import { useAssistant } from "./assistant-context";
import { ConsultationExtras, ThinkingAccordion } from "./consultation-panel";
import { MarkdownView } from "./markdown-view";

const WORKSPACE_PREFIXES = [
  "/beranda",
  "/hasil",
  "/kelayakan",
  "/peta",
  "/papan",
  "/latihan",
  "/akun",
  "/mulai",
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
    close,
    toggleOpen,
    toggleMode,
    resetChat,
    stopStreaming,
    sendMessage,
    pickClarification,
    runSuggestedAction,
    sendFeedback,
    triggerUndo,
    resolveConfirmation,
    navigateTo,
  } = useAssistant();

  const [draft, setDraft] = useState("");
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const visible = isWorkspaceRoute(pathname);
  const isHasilRoute = pathname === "/hasil" || pathname.startsWith("/hasil/");
  const chips = quickChipsForPath(pathname);

  useEffect(() => {
    if (!isOpen) return;
    inputRef.current?.focus();
    function handleKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        launcherRef.current?.focus();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, close]);

  useEffect(() => {
    if (!isOpen) return;
    if (typeof feedEndRef.current?.scrollIntoView === "function") {
      feedEndRef.current.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "end",
      });
    }
  }, [messages, isOpen, reduced]);

  if (!visible) return null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setDraft("");
    await sendMessage(text, pathname);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      const text = draft.trim();
      if (!text || busy) return;
      setDraft("");
      void sendMessage(text, pathname);
    }
  }

  const launcherOffsetClass = isHasilRoute
    ? "bottom-24 sm:bottom-24"
    : "bottom-20 sm:bottom-6";

  const panelClass =
    mode === "fullscreen"
      ? "fixed inset-3 sm:inset-6 z-50 flex flex-col overflow-hidden rounded-[28px] border border-line-strong bg-white shadow-float"
      : `fixed right-3 sm:right-5 z-50 ${launcherOffsetClass} flex h-[min(580px,calc(100dvh-8.5rem))] w-[min(400px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-[28px] border border-line-strong bg-white shadow-float`;

  return (
    <>
      {/* Full-screen dim backdrop */}
      <AnimatePresence>
        {isOpen && mode === "fullscreen" ? (
          <motion.div
            key="assistant-backdrop"
            initial={reduced ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reduced ? { duration: 0 } : { duration: 0.16 }}
            onClick={close}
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
            <header className="flex items-center justify-between gap-1.5 bg-navy px-3.5 py-3 text-white sm:px-4">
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
                    Asisten INTERNSYNC
                  </h2>
                  <p className="flex items-center gap-1 text-xs text-white/80">
                    <ShieldCheck className="size-3.5 shrink-0 text-sky" aria-hidden="true" />
                    <span className="truncate">Lokal · profil aman</span>
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-0.5">
                {messages.length > 0 ? (
                  <button
                    type="button"
                    onClick={resetChat}
                    aria-label="Mulai obrolan baru"
                    title="Mulai obrolan baru"
                    className="inline-flex size-11 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <RotateCcw className="size-4" aria-hidden="true" />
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
            </header>

            {/* Message Feed */}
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
                    Ketik bebas aja pakai bahasamu sendiri. Kamu bisa curhat atau tanya apa pun
                    soal magang, CV, dan wawancara, atau langsung minta aku perbarui profil, cek
                    tenggat dekat, dan rapikan papan lamaran.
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
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={
                      msg.role === "user"
                        ? "flex justify-end"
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
                          ? "max-w-[85%] rounded-2xl rounded-br-sm bg-navy px-4 py-2.5 text-sm leading-relaxed text-white"
                          : "min-w-0 max-w-[88%] flex-1 rounded-2xl rounded-bl-sm border border-line bg-white px-4 py-3 text-sm leading-relaxed text-ink"
                      }
                    >
                      {msg.role === "assistant" &&
                      msg.thinkingStages &&
                      msg.thinkingStages.length > 0 ? (
                        <ThinkingAccordion
                          stages={msg.thinkingStages}
                          streaming={msg.isStreaming}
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

                      {msg.role === "assistant" ? (
                        <ActionLogCard
                          steps={msg.steps}
                          slangReplacements={msg.slangReplacements}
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
                          onConfirm={(approved) => void resolveConfirmation(msg.id, approved)}
                          onClarify={(intent) =>
                            void pickClarification(msg.id, intent, pathname)
                          }
                        />
                      ) : null}
                    </div>
                  </div>
                ))
              )}
              <div ref={feedEndRef} />
              </div>
            </div>

            {/* Context Quick Chips Strip when conversation already started */}
            {messages.length > 0 ? (
              <div className="border-t border-line bg-white px-3.5 py-2">
                <div
                  className={
                    mode === "fullscreen"
                      ? "mx-auto flex w-full max-w-3xl gap-1.5 overflow-x-auto"
                      : "flex gap-1.5 overflow-x-auto"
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

            {/* Composer */}
            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="border-t border-line bg-white px-3.5 pt-2.5 pb-3"
            >
              <div className={mode === "fullscreen" ? "mx-auto w-full max-w-3xl" : ""}>
                <div className="flex items-end gap-2">
                  <textarea
                    ref={inputRef}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={handleKeyDown}
                    rows={1}
                    placeholder="Tanya tips magang atau ketik perintah..."
                    aria-label="Ketik pesan untuk Asisten INTERNSYNC"
                    data-testid="assistant-input"
                    className="max-h-28 min-h-11 flex-1 resize-none rounded-2xl border border-line-strong bg-cloud/40 px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-action focus:bg-white focus-visible:ring-2 focus-visible:ring-focus"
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
                <p className="mt-1.5 text-xs text-ink-muted">
                  Enter untuk kirim · Profil & CV tidak pernah dikirim ke AI eksternal.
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
    </>
  );
}
