"use client";

import { zodResolver } from "@hookform/resolvers/zod";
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
      <div className="flex w-full max-w-md flex-col gap-3 rounded-md border border-line bg-white p-5">
        <h2 className="font-head text-xl text-navy">{authCopy.sentTitle}</h2>
        <p className="font-body text-sm text-ink-muted" aria-live="polite">
          {authCopy.sentBody} <span className="text-navy">{sentTo}</span>
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            className="min-h-11 rounded-sm bg-action px-4 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover disabled:opacity-60"
            type="button"
            disabled={sending || seconds > 0}
            onClick={() => sendLink(sentTo)}
          >
            {seconds > 0 ? authCopy.resendIn(seconds) : authCopy.resend}
          </button>
          <button
            className="min-h-11 rounded-sm px-2 font-body text-sm text-ink-muted underline-offset-4 hover:underline"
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
      className="flex w-full max-w-md flex-col gap-4 rounded-md border border-line bg-white p-5"
      onSubmit={handleSubmit((values) => sendLink(values.email))}
      noValidate
    >
      <div className="flex flex-col gap-1">
        <label className="font-body text-sm font-medium text-navy" htmlFor="email">
          {authCopy.emailLabel}
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder={authCopy.emailPlaceholder}
          className="min-h-11 rounded-sm border border-line bg-white px-3 font-body text-base text-navy outline-none focus-visible:shadow-[var(--focus)]"
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={errors.email ? "email-error" : undefined}
          {...register("email")}
        />
        {errors.email ? (
          <p id="email-error" className="font-body text-sm text-danger" role="alert">
            {errors.email.message}
          </p>
        ) : null}
      </div>

      {displayedError ? (
        <p className="font-body text-sm text-danger" role="alert">
          {displayedError}
        </p>
      ) : null}

      <button
        className="min-h-11 rounded-sm bg-action px-4 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover disabled:opacity-60"
        type="submit"
        disabled={sending}
      >
        {sending ? authCopy.submitting : authCopy.submit}
      </button>
    </form>
  );
}