"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  MailCheck,
  User,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";

import { triggerRouteTransition } from "@/components/layout/route-transition-loader";
import { isAdminUser } from "@/lib/auth/admin";
import {
  emailSchema,
  resetPasswordSchema,
  signInPasswordSchema,
  signUpPasswordSchema,
  type EmailForm,
  type ResetPasswordForm,
  type SignInPasswordForm,
  type SignUpPasswordForm,
} from "@/lib/auth/email";
import { safeNextPath } from "@/lib/auth/next-path";
import { authCopy } from "@/lib/copy/auth";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const RESEND_SECONDS = 60;
const EASE_AUTH: [number, number, number, number] = [0.22, 1, 0.36, 1];

type AuthTab = "signin" | "signup" | "magic";
type SubMode = "tabs" | "forgot" | "reset";
type SentKind = "magic" | "signup" | "reset";

const AUTH_TABS: readonly { key: AuthTab; label: string }[] = [
  { key: "signin", label: "Masuk" },
  { key: "signup", label: "Daftar" },
  { key: "magic", label: "Tautan email" },
];

function mapSupabaseAuthError(message: string, fallback: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return authCopy.errors.invalidCredentials;
  }
  if (lower.includes("email not confirmed")) {
    return authCopy.errors.emailNotConfirmed;
  }
  if (lower.includes("already registered") || lower.includes("user already")) {
    return authCopy.errors.alreadyRegistered;
  }
  if (lower.includes("rate limit") || lower.includes("too many")) {
    return authCopy.errors.rateLimited;
  }
  return fallback;
}

export function MasukForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reduced = useReducedMotion();

  const rawNext = searchParams.get("next");
  const nextPath = safeNextPath(rawNext, "/beranda");
  const initialReset = searchParams.get("mode") === "reset";
  const initialTab: AuthTab =
    searchParams.get("tab") === "signup"
      ? "signup"
      : searchParams.get("tab") === "magic"
        ? "magic"
        : "signin";
  const linkError =
    searchParams.get("error") === "link_tidak_valid"
      ? authCopy.errors.linkInvalid
      : null;

  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [subMode, setSubMode] = useState<SubMode>(
    initialReset ? "reset" : "tabs",
  );
  const [sentState, setSentState] = useState<{
    email: string;
    kind: SentKind;
  } | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPass, setShowPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);

  const displayedError = error ?? linkError;

  const signInForm = useForm<SignInPasswordForm>({
    resolver: zodResolver(signInPasswordSchema),
    defaultValues: { email: "", password: "" },
  });

  const signUpForm = useForm<SignUpPasswordForm>({
    resolver: zodResolver(signUpPasswordSchema),
    defaultValues: { fullName: "", email: "", password: "", confirmPassword: "" },
  });

  const emailOnlyForm = useForm<EmailForm>({
    resolver: zodResolver(emailSchema),
    defaultValues: { email: "" },
  });

  const resetForm = useForm<ResetPasswordForm>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  useEffect(() => {
    if (seconds === 0) return;
    const timer = setTimeout(() => setSeconds((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  const springTransition = reduced
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 420, damping: 34 };

  function callbackUrlForAuth(): string {
    if (rawNext && nextPath !== "/beranda") {
      return `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
    }
    return `${window.location.origin}/auth/callback`;
  }

  async function redirectAfterSession(
    user: { id?: string; app_metadata?: Record<string, unknown> } | null | undefined,
  ) {
    let destination = nextPath;
    const isDefaultHome = !rawNext || nextPath === "/beranda";
    if (isAdminUser(user)) {
      destination = isDefaultHome ? "/admin" : nextPath;
    } else if (isDefaultHome && user?.id) {
      const supabase = createClient();
      const { data: profile } = await supabase
        .from("profiles")
        .select("user_id")
        .eq("user_id", user.id)
        .maybeSingle();
      if (!profile) {
        destination = "/mulai";
      }
    }
    triggerRouteTransition();
    router.push(destination);
    router.refresh();
  }

  async function handlePasswordSignIn(values: SignInPasswordForm) {
    setSubmitting(true);
    setError(null);
    const supabase = createClient();
    const { data, error: signInError } = await supabase.auth.signInWithPassword(
      {
        email: values.email,
        password: values.password,
      },
    );
    setSubmitting(false);

    if (signInError) {
      setError(
        mapSupabaseAuthError(
          signInError.message,
          authCopy.errors.invalidCredentials,
        ),
      );
      return;
    }

    await redirectAfterSession(data.user);
  }

  async function handlePasswordSignUp(values: SignUpPasswordForm) {
    setSubmitting(true);
    setError(null);
    const trimmedName = (values.fullName ?? "").trim();
    const supabase = createClient();
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
      options: {
        emailRedirectTo: callbackUrlForAuth(),
        data: trimmedName ? { full_name: trimmedName } : undefined,
      },
    });
    setSubmitting(false);

    if (signUpError) {
      setError(
        mapSupabaseAuthError(signUpError.message, authCopy.errors.signUpFailed),
      );
      return;
    }

    if (data.session) {
      await redirectAfterSession(data.user);
      return;
    }

    setSentState({ email: values.email, kind: "signup" });
    setSeconds(RESEND_SECONDS);
  }

  async function sendMagicLink(email: string) {
    setSubmitting(true);
    setError(null);
    const supabase = createClient();
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: callbackUrlForAuth(),
      },
    });
    setSubmitting(false);

    if (otpError) {
      setError(
        mapSupabaseAuthError(otpError.message, authCopy.errors.sendFailed),
      );
      return;
    }

    setSentState({ email, kind: "magic" });
    setSeconds(RESEND_SECONDS);
  }

  async function sendPasswordReset(email: string) {
    setSubmitting(true);
    setError(null);
    const supabase = createClient();
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(
      email,
      {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent("/masuk?mode=reset")}`,
      },
    );
    setSubmitting(false);

    if (resetError) {
      setError(
        mapSupabaseAuthError(resetError.message, authCopy.errors.sendFailed),
      );
      return;
    }

    setSentState({ email, kind: "reset" });
    setSeconds(RESEND_SECONDS);
  }

  async function handleUpdatePassword(values: ResetPasswordForm) {
    setSubmitting(true);
    setError(null);
    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({
      password: values.password,
    });
    setSubmitting(false);

    if (updateError) {
      setError(
        mapSupabaseAuthError(
          updateError.message,
          authCopy.errors.resetFailed,
        ),
      );
      return;
    }

    triggerRouteTransition();
    router.push("/beranda");
    router.refresh();
  }

  function handleResend() {
    if (!sentState) return;
    if (sentState.kind === "reset") {
      void sendPasswordReset(sentState.email);
      return;
    }
    void sendMagicLink(sentState.email);
  }

  if (sentState) {
    const title =
      sentState.kind === "signup"
        ? authCopy.signUpVerifyTitle
        : sentState.kind === "reset"
          ? authCopy.resetSentTitle
          : authCopy.sentTitle;
    const body =
      sentState.kind === "signup"
        ? authCopy.signUpVerifyBody
        : sentState.kind === "reset"
          ? authCopy.resetSentBody
          : authCopy.sentBody;

    return (
      <motion.div
        key="auth-sent"
        initial={reduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reduced ? { duration: 0 } : { duration: 0.25, ease: EASE_AUTH }}
        className="flex w-full flex-col gap-4"
      >
        <span className="flex size-12 items-center justify-center rounded-2xl bg-ok-bg text-ok">
          <MailCheck className="size-6" aria-hidden="true" />
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="font-head text-2xl font-bold tracking-tight text-navy">
            {title}
          </h2>
          <p
            className="font-body text-sm leading-relaxed text-ink-muted"
            aria-live="polite"
          >
            {body}{" "}
            <span className="font-semibold text-navy">{sentState.email}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            className="inline-flex min-h-11 items-center rounded-pill bg-action px-5 font-body text-sm font-semibold text-white transition-colors hover:bg-action-hover disabled:opacity-60"
            type="button"
            disabled={submitting || seconds > 0}
            onClick={handleResend}
          >
            {seconds > 0 ? authCopy.resendIn(seconds) : authCopy.resend}
          </button>
          <button
            className="inline-flex min-h-11 items-center rounded-pill px-4 font-body text-sm font-medium text-ink-muted transition-colors hover:bg-cloud hover:text-navy"
            type="button"
            onClick={() => {
              setSentState(null);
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
      </motion.div>
    );
  }

  if (subMode === "reset") {
    return (
      <form
        className="flex w-full flex-col gap-4"
        onSubmit={resetForm.handleSubmit(handleUpdatePassword)}
        noValidate
      >
        <div className="flex flex-col gap-1">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-pill bg-cloud px-3 py-1 font-mono text-xs text-action">
            <KeyRound className="size-3.5" aria-hidden="true" />
            Atur ulang kata sandi
          </span>
          <h2 className="mt-1 font-head text-2xl font-bold tracking-tight text-navy">
            Buat kata sandi baru
          </h2>
          <p className="font-body text-sm text-ink-muted">
            Pilih kata sandi baru minimal 8 karakter untuk akun INTERNSYNC-mu.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            className="font-body text-sm font-medium text-navy"
            htmlFor="reset-password"
          >
            Kata sandi baru
          </label>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              id="reset-password"
              type={showPass ? "text" : "password"}
              autoComplete="new-password"
              placeholder={authCopy.passwordPlaceholder}
              className="min-h-11 w-full rounded-xl border border-line bg-cloud/35 pr-11 pl-10 font-body text-base text-navy transition-colors focus:border-action focus:bg-white"
              aria-invalid={resetForm.formState.errors.password ? true : undefined}
              {...resetForm.register("password")}
            />
            <button
              type="button"
              aria-label={showPass ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              onClick={() => setShowPass((v) => !v)}
              className="absolute top-1/2 right-1 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-pill text-ink-muted hover:text-navy"
            >
              {showPass ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
          {resetForm.formState.errors.password ? (
            <p className="font-body text-xs text-danger" role="alert">
              {resetForm.formState.errors.password.message}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            className="font-body text-sm font-medium text-navy"
            htmlFor="reset-confirm-password"
          >
            {authCopy.confirmPasswordLabel}
          </label>
          <div className="relative">
            <Lock
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              id="reset-confirm-password"
              type={showConfirmPass ? "text" : "password"}
              autoComplete="new-password"
              placeholder={authCopy.confirmPasswordPlaceholder}
              className="min-h-11 w-full rounded-xl border border-line bg-cloud/35 pr-11 pl-10 font-body text-base text-navy transition-colors focus:border-action focus:bg-white"
              aria-invalid={
                resetForm.formState.errors.confirmPassword ? true : undefined
              }
              {...resetForm.register("confirmPassword")}
            />
            <button
              type="button"
              aria-label={
                showConfirmPass
                  ? "Sembunyikan konfirmasi kata sandi"
                  : "Tampilkan konfirmasi kata sandi"
              }
              onClick={() => setShowConfirmPass((v) => !v)}
              className="absolute top-1/2 right-1 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-pill text-ink-muted hover:text-navy"
            >
              {showConfirmPass ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </button>
          </div>
          {resetForm.formState.errors.confirmPassword ? (
            <p className="font-body text-xs text-danger" role="alert">
              {resetForm.formState.errors.confirmPassword.message}
            </p>
          ) : null}
        </div>

        {displayedError ? (
          <p className="font-body text-sm text-danger" role="alert">
            {displayedError}
          </p>
        ) : null}

        <button
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-pill bg-action px-5 font-body text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-action-hover active:translate-y-0 disabled:opacity-60"
          type="submit"
          disabled={submitting}
        >
          {submitting ? authCopy.updatingPassword : authCopy.resetUpdateSubmit}
          {!submitting ? (
            <ArrowRight className="size-4" aria-hidden="true" />
          ) : null}
        </button>
      </form>
    );
  }

  if (subMode === "forgot") {
    return (
      <form
        className="flex w-full flex-col gap-4"
        onSubmit={emailOnlyForm.handleSubmit((values) =>
          sendPasswordReset(values.email),
        )}
        noValidate
      >
        <button
          type="button"
          onClick={() => {
            setSubMode("tabs");
            setError(null);
          }}
          className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-pill px-2.5 font-body text-xs font-semibold text-ink-muted transition-colors hover:bg-cloud hover:text-navy"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          {authCopy.backToSignIn}
        </button>

        <div className="flex flex-col gap-1">
          <h2 className="font-head text-2xl font-bold tracking-tight text-navy">
            Atur ulang kata sandi
          </h2>
          <p className="font-body text-sm text-ink-muted">
            Masukkan email akunmu. Kami akan kirim tautan untuk membuat kata
            sandi baru.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            className="font-body text-sm font-medium text-navy"
            htmlFor="forgot-email"
          >
            {authCopy.emailLabel}
          </label>
          <div className="relative">
            <Mail
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              id="forgot-email"
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder={authCopy.emailPlaceholder}
              className="min-h-11 w-full rounded-xl border border-line bg-cloud/35 pr-3.5 pl-10 font-body text-base text-navy transition-colors focus:border-action focus:bg-white"
              aria-invalid={
                emailOnlyForm.formState.errors.email ? true : undefined
              }
              {...emailOnlyForm.register("email")}
            />
          </div>
          {emailOnlyForm.formState.errors.email ? (
            <p className="font-body text-xs text-danger" role="alert">
              {emailOnlyForm.formState.errors.email.message}
            </p>
          ) : null}
        </div>

        {displayedError ? (
          <p className="font-body text-sm text-danger" role="alert">
            {displayedError}
          </p>
        ) : null}

        <button
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-pill bg-action px-5 font-body text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-action-hover active:translate-y-0 disabled:opacity-60"
          type="submit"
          disabled={submitting}
        >
          {submitting ? authCopy.submitting : authCopy.resetRequestSubmit}
          {!submitting ? (
            <ArrowRight className="size-4" aria-hidden="true" />
          ) : null}
        </button>
      </form>
    );
  }

  return (
    <div className="flex w-full flex-col gap-5">
      {/* Sculpted 3-way pill switcher with spring sliding active pill */}
      <div
        role="tablist"
        aria-label="Pilih cara masuk"
        className="grid grid-cols-3 gap-1 rounded-pill border border-line bg-cloud/75 p-1"
      >
        {AUTH_TABS.map((item) => {
          const isActive = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`auth-tab-${item.key}`}
              onClick={() => {
                setTab(item.key);
                setError(null);
              }}
              className={cn(
                "relative min-h-11 rounded-pill px-3 font-body text-xs font-semibold transition-colors sm:text-sm",
                isActive ? "text-white" : "text-ink-muted hover:text-navy",
              )}
            >
              {isActive ? (
                <motion.span
                  layoutId="masuk-mode-pill"
                  transition={springTransition}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-pill bg-navy shadow-card"
                />
              ) : null}
              <span className="relative z-10">{item.label}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {tab === "signin" ? (
          <motion.form
            key="tab-signin"
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 1 } : { opacity: 0, y: -6 }}
            transition={
              reduced ? { duration: 0 } : { duration: 0.2, ease: EASE_AUTH }
            }
            className="flex flex-col gap-4"
            onSubmit={signInForm.handleSubmit(handlePasswordSignIn)}
            noValidate
          >
            <div className="flex flex-col gap-1">
              <h2 className="font-head text-2xl font-bold tracking-tight text-navy">
                Masuk dengan kata sandi
              </h2>
              <p className="font-body text-sm text-ink-muted">
                Langsung masuk ke ruang kerjamu tanpa menunggu email masuk.
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                className="font-body text-sm font-medium text-navy"
                htmlFor="signin-email"
              >
                {authCopy.emailLabel}
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  id="signin-email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder={authCopy.emailPlaceholder}
                  className="min-h-11 w-full rounded-xl border border-line bg-cloud/35 pr-3.5 pl-10 font-body text-base text-navy transition-colors focus:border-action focus:bg-white"
                  aria-invalid={
                    signInForm.formState.errors.email ? true : undefined
                  }
                  {...signInForm.register("email")}
                />
              </div>
              {signInForm.formState.errors.email ? (
                <p className="font-body text-xs text-danger" role="alert">
                  {signInForm.formState.errors.email.message}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  className="font-body text-sm font-medium text-navy"
                  htmlFor="signin-password"
                >
                  {authCopy.passwordLabel}
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setSubMode("forgot");
                    setError(null);
                  }}
                  className="inline-flex min-h-11 items-center rounded-pill px-2 font-body text-xs font-semibold text-action hover:bg-cloud"
                >
                  {authCopy.forgotPassword}
                </button>
              </div>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  id="signin-password"
                  type={showPass ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Masukkan kata sandimu"
                  className="min-h-11 w-full rounded-xl border border-line bg-cloud/35 pr-11 pl-10 font-body text-base text-navy transition-colors focus:border-action focus:bg-white"
                  aria-invalid={
                    signInForm.formState.errors.password ? true : undefined
                  }
                  {...signInForm.register("password")}
                />
                <button
                  type="button"
                  aria-label={
                    showPass ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
                  }
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute top-1/2 right-1 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-pill text-ink-muted hover:text-navy"
                >
                  {showPass ? (
                    <EyeOff className="size-4" />
                  ) : (
                    <Eye className="size-4" />
                  )}
                </button>
              </div>
              {signInForm.formState.errors.password ? (
                <p className="font-body text-xs text-danger" role="alert">
                  {signInForm.formState.errors.password.message}
                </p>
              ) : null}
            </div>

            {displayedError ? (
              <p className="font-body text-sm text-danger" role="alert">
                {displayedError}
              </p>
            ) : null}

            <button
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-pill bg-action px-5 font-body text-sm font-semibold text-white shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:bg-action-hover active:translate-y-0 disabled:opacity-60"
              type="submit"
              disabled={submitting}
            >
              {submitting ? authCopy.signingIn : authCopy.signInSubmit}
              {!submitting ? (
                <ArrowRight className="size-4" aria-hidden="true" />
              ) : null}
            </button>
          </motion.form>
        ) : tab === "signup" ? (
          <motion.form
            key="tab-signup"
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 1 } : { opacity: 0, y: -6 }}
            transition={
              reduced ? { duration: 0 } : { duration: 0.2, ease: EASE_AUTH }
            }
            className="flex flex-col gap-4"
            onSubmit={signUpForm.handleSubmit(handlePasswordSignUp)}
            noValidate
          >
            <div className="flex flex-col gap-1">
              <h2 className="font-head text-2xl font-bold tracking-tight text-navy">
                Buat akun baru
              </h2>
              <p className="font-body text-sm text-ink-muted">
                Simpan profil, hasil bedah lowongan, dan jadwal persiapanmu.
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                className="font-body text-sm font-medium text-navy"
                htmlFor="signup-name"
              >
                {authCopy.nameLabel}
              </label>
              <div className="relative">
                <User
                  className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  id="signup-name"
                  type="text"
                  autoComplete="name"
                  maxLength={80}
                  placeholder={authCopy.namePlaceholder}
                  className="min-h-11 w-full rounded-xl border border-line bg-cloud/35 pr-3.5 pl-10 font-body text-base text-navy transition-colors focus:border-action focus:bg-white"
                  {...signUpForm.register("fullName")}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                className="font-body text-sm font-medium text-navy"
                htmlFor="signup-email"
              >
                {authCopy.emailLabel}
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  id="signup-email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder={authCopy.emailPlaceholder}
                  className="min-h-11 w-full rounded-xl border border-line bg-cloud/35 pr-3.5 pl-10 font-body text-base text-navy transition-colors focus:border-action focus:bg-white"
                  aria-invalid={
                    signUpForm.formState.errors.email ? true : undefined
                  }
                  {...signUpForm.register("email")}
                />
              </div>
              {signUpForm.formState.errors.email ? (
                <p className="font-body text-xs text-danger" role="alert">
                  {signUpForm.formState.errors.email.message}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1.5">
                <label
                  className="font-body text-sm font-medium text-navy"
                  htmlFor="signup-password"
                >
                  {authCopy.passwordLabel}
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
                    aria-hidden="true"
                  />
                  <input
                    id="signup-password"
                    type={showPass ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder={authCopy.passwordPlaceholder}
                    className="min-h-11 w-full rounded-xl border border-line bg-cloud/35 pr-11 pl-10 font-body text-base text-navy transition-colors focus:border-action focus:bg-white"
                    aria-invalid={
                      signUpForm.formState.errors.password ? true : undefined
                    }
                    {...signUpForm.register("password")}
                  />
                  <button
                    type="button"
                    aria-label={
                      showPass
                        ? "Sembunyikan kata sandi"
                        : "Tampilkan kata sandi"
                    }
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute top-1/2 right-1 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-pill text-ink-muted hover:text-navy"
                  >
                    {showPass ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
                {signUpForm.formState.errors.password ? (
                  <p className="font-body text-xs text-danger" role="alert">
                    {signUpForm.formState.errors.password.message}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  className="font-body text-sm font-medium text-navy"
                  htmlFor="signup-confirm-password"
                >
                  {authCopy.confirmPasswordLabel}
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
                    aria-hidden="true"
                  />
                  <input
                    id="signup-confirm-password"
                    type={showConfirmPass ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder={authCopy.confirmPasswordPlaceholder}
                    className="min-h-11 w-full rounded-xl border border-line bg-cloud/35 pr-11 pl-10 font-body text-base text-navy transition-colors focus:border-action focus:bg-white"
                    aria-invalid={
                      signUpForm.formState.errors.confirmPassword
                        ? true
                        : undefined
                    }
                    {...signUpForm.register("confirmPassword")}
                  />
                  <button
                    type="button"
                    aria-label={
                      showConfirmPass
                        ? "Sembunyikan konfirmasi kata sandi"
                        : "Tampilkan konfirmasi kata sandi"
                    }
                    onClick={() => setShowConfirmPass((v) => !v)}
                    className="absolute top-1/2 right-1 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-pill text-ink-muted hover:text-navy"
                  >
                    {showConfirmPass ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
                {signUpForm.formState.errors.confirmPassword ? (
                  <p className="font-body text-xs text-danger" role="alert">
                    {signUpForm.formState.errors.confirmPassword.message}
                  </p>
                ) : null}
              </div>
            </div>

            {displayedError ? (
              <p className="font-body text-sm text-danger" role="alert">
                {displayedError}
              </p>
            ) : null}

            <button
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-pill bg-action px-5 font-body text-sm font-semibold text-white shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:bg-action-hover active:translate-y-0 disabled:opacity-60"
              type="submit"
              disabled={submitting}
            >
              {submitting ? authCopy.signingUp : authCopy.signUpSubmit}
              {!submitting ? (
                <ArrowRight className="size-4" aria-hidden="true" />
              ) : null}
            </button>
          </motion.form>
        ) : (
          <motion.form
            key="tab-magic"
            initial={reduced ? { opacity: 1 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 1 } : { opacity: 0, y: -6 }}
            transition={
              reduced ? { duration: 0 } : { duration: 0.2, ease: EASE_AUTH }
            }
            className="flex flex-col gap-4"
            onSubmit={emailOnlyForm.handleSubmit((values) =>
              sendMagicLink(values.email),
            )}
            noValidate
          >
            <div className="flex flex-col gap-1">
              <h2 className="font-head text-2xl font-bold tracking-tight text-navy">
                Kirim tautan masuk
              </h2>
              <p className="font-body text-sm text-ink-muted">
                Tanpa kata sandi. Masukkan email aktifmu untuk menerima tautan
                sekali klik.
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                className="font-body text-sm font-medium text-navy"
                htmlFor="magic-email"
              >
                {authCopy.emailLabel}
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-muted"
                  aria-hidden="true"
                />
                <input
                  id="magic-email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder={authCopy.emailPlaceholder}
                  className="min-h-11 w-full rounded-xl border border-line bg-cloud/35 pr-3.5 pl-10 font-body text-base text-navy transition-colors focus:border-action focus:bg-white"
                  aria-invalid={
                    emailOnlyForm.formState.errors.email ? true : undefined
                  }
                  {...emailOnlyForm.register("email")}
                />
              </div>
              {emailOnlyForm.formState.errors.email ? (
                <p className="font-body text-xs text-danger" role="alert">
                  {emailOnlyForm.formState.errors.email.message}
                </p>
              ) : null}
            </div>

            {displayedError ? (
              <p className="font-body text-sm text-danger" role="alert">
                {displayedError}
              </p>
            ) : null}

            <button
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-pill bg-action px-5 font-body text-sm font-semibold text-white shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:bg-action-hover active:translate-y-0 disabled:opacity-60"
              type="submit"
              disabled={submitting}
            >
              {submitting ? authCopy.submitting : authCopy.submit}
              {!submitting ? (
                <ArrowRight className="size-4" aria-hidden="true" />
              ) : null}
            </button>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
