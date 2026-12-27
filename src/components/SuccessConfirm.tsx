"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

export function SuccessConfirm() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session_id");
  const applicationId = searchParams.get("application_id");
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (sessionId) params.set("session_id", sessionId);
    if (applicationId) params.set("application_id", applicationId);
    fetch(`/api/stripe/verify-session?${params.toString()}`)
      .then(async (response) => {
        const data = (await response.json()) as {
          ok?: boolean;
          error?: string;
          paymentMethodSummary?: string | null;
        };
        if (!response.ok || !data.ok) {
          throw new Error(data.error || "Unable to confirm payment setup.");
        }
        setSummary(data.paymentMethodSummary ?? null);
        setReady(true);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Unable to confirm payment setup.");
      });
  }, [sessionId, applicationId]);

  return (
    <section className="confirm">
      <h1 className="display">Thank you.</h1>
      {error ? (
        <p className="error">{error}</p>
      ) : ready ? (
        <>
          <p>
            Application received. Your payment method is securely on file—$0 has been
            charged. Our team will review your application and follow up directly.
          </p>
          {summary ? <p>Saved payment method: {summary}</p> : null}
        </>
      ) : (
        <p>Confirming that your payment method is on file…</p>
      )}
    </section>
  );
}
