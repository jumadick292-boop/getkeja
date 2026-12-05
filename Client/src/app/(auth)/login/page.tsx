"use client";

import Link from "next/link";
import Image from "next/image";
import { FormEvent, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { Brand } from "@/components/marketing-site";
import {
  firstCentralAdminRoute,
  resolveCentralAdminAccess,
} from "@/components/admin-workspace";
import { useAuth } from "@/providers/auth-provider";

export default function LoginPage() {
  const {
    login,
    startMfaEnrollment,
    verifyMfaEnrollment,
    requestMfaChallengeCode,
    verifyMfa,
    user,
    isAdmin,
    loading,
  } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [availableMethods, setAvailableMethods] = useState<string[]>([]);
  const [code, setCode] = useState("");
  const [methodType, setMethodType] = useState("totp");
  const [enrollmentToken, setEnrollmentToken] = useState("");
  const [enrollment, setEnrollment] = useState<{
    methodId: string;
    provisioningUri?: string;
    qrCodeDataUrl?: string;
    secret?: string;
  } | null>(null);
  const [enrollmentCode, setEnrollmentCode] = useState("");
  const [enrollmentComplete, setEnrollmentComplete] = useState(false);
  const [error, setError] = useState("");
  const [codeNotice, setCodeNotice] = useState("");
  const [mfa, setMfa] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (loading || !user) return;
    if (isAdmin) router.replace("/admin");
    else {
      const access = resolveCentralAdminAccess(
        user.globalRoles,
        user.permissions ?? [],
      );
      const destination = firstCentralAdminRoute(access);
      router.replace(destination ?? "/forbidden");
    }
  }, [isAdmin, loading, router, user]);

  const submitLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    const result = await login(email.trim(), password);
    if (result.status === "mfa_required") {
      if (!result.challengeId || !result.availableMethods?.length) {
        setSubmitting(false);
        setError("The server did not return a usable MFA challenge.");
        return;
      }
      setMfa(true);
      setChallengeId(result.challengeId);
      setAvailableMethods(result.availableMethods);
      setMethodType(result.availableMethods[0] ?? "");
      setCode("");
      setSubmitting(false);
      return;
    }
    if (result.status === "mfa_enrollment_required" && result.enrollmentToken) {
      setEnrollmentToken(result.enrollmentToken);
      setEnrollmentComplete(false);
      const start = await startMfaEnrollment(result.enrollmentToken);
      setSubmitting(false);
      if (start.ok && start.data?.methodId) {
        setEnrollment({
          methodId: start.data.methodId,
          provisioningUri: start.data.provisioningUri,
          qrCodeDataUrl: start.data.qrCodeDataUrl,
          secret: start.data.secret,
        });
      } else {
        setError(start.error ?? "Unable to start MFA enrollment.");
      }
      return;
    }
    setSubmitting(false);
    if (result.status !== "complete") {
      setError(
        result.error ?? "Unable to sign in. Check your details and try again.",
      );
    }
  };

  const submitEnrollmentVerification = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    const result = await verifyMfaEnrollment(
      enrollmentToken,
      enrollment?.methodId ?? "",
      enrollmentCode.trim(),
    );
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error ?? "MFA enrollment verification failed.");
      return;
    }
    setEnrollment(null);
    setEnrollmentToken("");
    setEnrollmentCode("");
    setEnrollmentComplete(true);
  };

  const retryMfaEnrollment = async () => {
    if (!enrollmentToken) {
      setError(
        "The MFA enrollment session expired. Restart sign-in to continue.",
      );
      return;
    }
    setSubmitting(true);
    setError("");
    const result = await startMfaEnrollment(enrollmentToken);
    setSubmitting(false);
    if (result.ok && result.data?.methodId) {
      setEnrollment({
        methodId: result.data.methodId,
        provisioningUri: result.data.provisioningUri,
        qrCodeDataUrl: result.data.qrCodeDataUrl,
        secret: result.data.secret,
      });
    } else {
      setError(result.error ?? "Unable to start MFA enrollment.");
    }
  };

  const continueAfterEnrollment = async () => {
    setSubmitting(true);
    setError("");
    const result = await login(email.trim(), password);
    setSubmitting(false);
    if (
      result.status === "mfa_required" &&
      result.challengeId &&
      result.availableMethods?.length
    ) {
      setAvailableMethods(result.availableMethods);
      setChallengeId(result.challengeId);
      setMethodType(result.availableMethods[0] ?? "");
      setCode("");
      setEnrollmentComplete(false);
      setMfa(true);
      setPassword("");
      return;
    }
    if (result.status !== "complete") {
      setError(
        result.error ??
          "MFA enrollment is complete. Sign in again to verify your new method.",
      );
      return;
    }
    setPassword("");
    setEnrollmentComplete(false);
  };

  const submitVerification = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    const result = await verifyMfa(challengeId, code.trim(), methodType);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error ?? "Verification failed. Try again.");
      return;
    }
    setCode("");
  };

  const sendChallengeCode = async () => {
    setSubmitting(true);
    setError("");
    setCodeNotice("");
    const result = await requestMfaChallengeCode(challengeId, methodType);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error ?? "Unable to send a verification code.");
      return;
    }
    setCodeNotice("A verification code was sent using your selected method.");
  };

  const restartSignIn = () => {
    setEnrollmentToken("");
    setEnrollment(null);
    setEnrollmentCode("");
    setEnrollmentComplete(false);
    setMfa(false);
    setCode("");
    setError("");
    setPassword("");
  };

  return (
    <main className="auth-page">
      <header className="auth-header">
        <Brand />
        <Link href="/" className="auth-back-link">
          <ArrowLeft size={15} aria-hidden="true" /> Back to Get Keja
        </Link>
      </header>
      <div className="auth-card">
        <div className="auth-card-icon">
          <ShieldCheck size={23} aria-hidden="true" />
        </div>
        <p className="eyebrow">Internal access</p>
        <h1>
          {enrollmentToken || enrollmentComplete
            ? enrollmentComplete
              ? "MFA setup complete"
              : "Set up multi-factor authentication"
            : mfa
              ? "Verify your identity"
              : "Sign in to your workspace"}
        </h1>
        <p className="auth-intro">
          {enrollmentToken || enrollmentComplete
            ? enrollmentComplete
              ? "Your authenticator is verified. Sign in again to complete the required MFA challenge."
              : "MFA enrollment is required for this account. Add this authenticator to your MFA app and verify its current code."
            : mfa
              ? "Enter the verification code using one of the methods enabled for your account."
              : "Administrator and moderator accounts only. Customer and provider accounts use the Get Keja mobile app."}
        </p>
        {enrollmentToken || enrollmentComplete ? (
          enrollmentComplete ? (
            <div className="auth-form">
              {error && (
                <p className="auth-error" role="alert">
                  {error}
                </p>
              )}
              <button
                className="button button-primary auth-submit"
                type="button"
                disabled={submitting || !password}
                onClick={() => void continueAfterEnrollment()}
              >
                {submitting ? "Continuing…" : "Continue to sign in"}
                <ArrowRight size={16} aria-hidden="true" />
              </button>
              <button
                className="auth-secondary-action"
                type="button"
                onClick={restartSignIn}
              >
                Return to sign in
              </button>
            </div>
          ) : (
            <form className="auth-form" onSubmit={submitEnrollmentVerification}>
              {error && (
                <p className="auth-error" role="alert">
                  {error}
                </p>
              )}
              {!enrollment ? (
                <button
                  className="button button-primary auth-submit"
                  type="button"
                  disabled={submitting || !enrollmentToken}
                  onClick={() => void retryMfaEnrollment()}
                >
                  Retry MFA setup
                </button>
              ) : (
                <>
                  {enrollment.qrCodeDataUrl && (
                    <Image
                      src={enrollment.qrCodeDataUrl}
                      alt="Authenticator setup QR code"
                      width={220}
                      height={220}
                      unoptimized
                    />
                  )}
                  {enrollment.secret && (
                    <label>
                      Setup key
                      <input readOnly value={enrollment.secret} />
                    </label>
                  )}
                  <label>
                    Authenticator code
                    <input
                      autoComplete="one-time-code"
                      inputMode="numeric"
                      required
                      value={enrollmentCode}
                      onChange={(event) =>
                        setEnrollmentCode(event.target.value)
                      }
                      placeholder="Enter the current 6-digit code"
                    />
                  </label>
                  <button
                    className="button button-primary auth-submit"
                    disabled={submitting}
                  >
                    {submitting ? "Verifying…" : "Verify authenticator"}
                  </button>
                </>
              )}
              <button
                className="auth-secondary-action"
                type="button"
                onClick={restartSignIn}
              >
                Restart sign-in
              </button>
            </form>
          )
        ) : mfa ? (
          <form className="auth-form" onSubmit={submitVerification}>
            <label>
              Verification method
              <select
                value={methodType}
                onChange={(event) => {
                  setMethodType(event.target.value);
                  setCode("");
                  setCodeNotice("");
                  setError("");
                }}
                required
              >
                {availableMethods.includes("totp") && (
                  <option value="totp">Authenticator code</option>
                )}
                {availableMethods.includes("recovery_codes") && (
                  <option value="recovery_codes">Recovery code</option>
                )}
                {availableMethods.includes("sms") && (
                  <option value="sms">SMS code</option>
                )}
                {availableMethods.includes("email") && (
                  <option value="email">Email code</option>
                )}
              </select>
            </label>
            {(methodType === "sms" || methodType === "email") && (
              <button
                className="auth-secondary-action"
                type="button"
                disabled={submitting}
                onClick={() => void sendChallengeCode()}
              >
                Send verification code
              </button>
            )}
            <label>
              {methodType === "recovery_codes"
                ? "Recovery code"
                : methodType === "totp"
                  ? "Authenticator code"
                  : "Verification code"}
              <input
                autoComplete={
                  methodType === "recovery_codes" ? "off" : "one-time-code"
                }
                inputMode={methodType === "totp" ? "numeric" : "text"}
                minLength={4}
                maxLength={methodType === "recovery_codes" ? 65 : 10}
                required
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder={
                  methodType === "recovery_codes"
                    ? "Enter a recovery code"
                    : "Enter your code"
                }
              />
            </label>
            {codeNotice && <p role="status">{codeNotice}</p>}
            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}
            <button
              className="button button-primary auth-submit"
              disabled={
                submitting ||
                !challengeId ||
                !methodType ||
                ((methodType === "sms" || methodType === "email") &&
                  !codeNotice)
              }
            >
              {submitting ? "Verifying…" : "Verify and continue"}
              <ArrowRight size={16} aria-hidden="true" />
            </button>
            <button
              className="auth-secondary-action"
              type="button"
              onClick={() => {
                setMfa(false);
                setAvailableMethods([]);
                setCode("");
                setError("");
              }}
            >
              Return to sign in
            </button>
          </form>
        ) : (
          <form className="auth-form" onSubmit={submitLogin}>
            <label>
              Work email
              <input
                autoComplete="username"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@company.com"
              />
            </label>
            <label>
              Password
              <input
                autoComplete="current-password"
                type="password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
              />
            </label>
            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}
            <button
              className="button button-primary auth-submit"
              disabled={submitting}
            >
              {submitting ? "Signing in…" : "Continue"}
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </form>
        )}
        <p className="auth-security-note">
          <ShieldCheck size={14} aria-hidden="true" />
          Protected access. Multi-factor authentication may be required.
        </p>
      </div>
      <footer className="auth-footer">
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <Link href="/contact">Support</Link>
      </footer>
    </main>
  );
}
