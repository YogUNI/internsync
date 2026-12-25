"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Mail, MailCheck } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";

import { emailSchema, type EmailForm } from "@/lib/auth/email";
import { safeNextPath } from "@/lib/auth/next-path";
import { authCopy } from "@/lib/copy/auth";
import { createClient } from "@/lib/supabase/client";

const RESEND_SECONDS = 60;

export function MasukForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));
  const linkError =
    searchParams.get("error") === "link_tidak_valid"
      ? authCopy.errors.linkInvalid
      : null;
  const displayedError = error ?? linkError;
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<EmailForm>({
    resolver: zodResolver(emailSchema),
    defaultValues: { email: "" },
  });

  useEffect(() => {
    if (seconds === 0) {
      return;
    }
    const timer = setTimeout(() => setSeconds((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  async function sendLink(email: string) {
    setSending(true);
    setError(null);
    const supabase = createClient();
    const { error: signInError } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
      },
    });
    setSending(false);

    if (signInError) {
      setError(authCopy.errors.sendFailed);
      return;
    }

    setSentTo(email);
    setSeconds(RESEND_SECONDS);
  }

  if (sentTo) {
    return (
      <div className="flex w-full flex-col gap-4">
        <span className="flex size-12 items-center justify-center rounded-md bg-ok-bg text-ok">
          <MailCheck className="size-6" aria-hidden="true" />
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="font-head text-xl text-navy">{authCopy.sentTitle}</h2>
          <p
            className="font-body text-sm leading-relaxed text-ink-muted"
            aria-live="polite"
          >
            {authCopy.sentBody}{" "}
            <span className="font-semibold text-navy">{sentTo}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            className="inline-flex min-h-11 items-center rounded-sm bg-action px-4 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover disabled:opacity-60"
            type="button"
            disabled={sending || seconds > 0}
            onClick={() => sendLink(sentTo)}
          >
            {seconds > 0 ? authCopy.resendIn(seconds) : authCopy.resend}
          </button>
          <button
            className="inline-flex min-h-11 items-center rounded-sm px-3 font-body text-sm font-medium text-ink-muted transition-colors hover:bg-cloud hover:text-navy"
            type="button"
            onClick={() => {
              setSentTo(null);
              setError(null);
            }}
          >
            {authCopy.changeEmail}
          </button>
        </div>
        {displayedError ? (
          <p className="font-body text-sm text-danger" role="alert">
            {displayedError}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <form
      className="flex w-full flex-col gap-4"
      onSubmit={handleSubmit((values) => sendLink(values.email))}
      noValidate
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-head text-xl text-navy">Kirim tautan masuk</h2>
        <p className="font-body text-sm text-ink-muted">
          Masukkan email aktifmu. Tautan berlaku satu kali untuk masuk langsung.
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <label
          className="font-body text-sm font-medium text-navy"
          htmlFor="email"
        >
          {authCopy.emailLabel}
        </label>
        <div className="relative">
          <Mail
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
            aria-hidden="true"
          />
          <input
            id="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder={authCopy.emailPlaceholder}
            className="min-h-11 w-full rounded-sm border border-line bg-white pr-3 pl-9 font-body text-base text-navy"
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? "email-error" : undefined}
            {...register("email")}
          />
        </div>
        {errors.email ? (
          <p
            id="email-error"
            className="font-body text-sm text-danger"
            role="alert"
          >
            {errors.email.message}
          </p>
        ) : null}
      </div>

      {displayedError ? (
        <p
          className="rounded-sm border border-danger/30 bg-danger-bg px-3 py-2 font-body text-sm text-danger"
          role="alert"
        >
          {displayedError}
        </p>
      ) : null}

      <button
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-sm bg-action px-4 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover disabled:opacity-60"
        type="submit"
        disabled={sending}
      >
        {sending ? authCopy.submitting : authCopy.submit}
        {!sending ? <ArrowRight className="size-4" aria-hidden="true" /> : null}
      </button>
    </form>
  );
}
