"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";

export function PreviewSetup() {
  const searchParams = useSearchParams();
  const applicationId = searchParams.get("application_id") ?? "";
  const [method, setMethod] = useState<"card" | "bank">("card");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const missing = useMemo(() => !applicationId, [applicationId]);

  async function complete() {
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/preview/complete-setup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ applicationId, method }),
      });
      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        throw new Error(data.error || "Unable to complete preview setup.");
      }
      window.location.href = data.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to complete preview setup.");
      setPending(false);
    }
  }

  return (
    <section className="confirm">
      <h1 className="display">Save a payment method</h1>
      <p>
        Stripe is not connected yet, so this step is simulated. $0 is charged today.
        Choose a sample card or bank account to place on file for review.
      </p>
      <div className="preview-card">
        {missing ? (
          <p className="error">This preview setup link is missing an application.</p>
        ) : (
          <>
            <div className="method-grid">
              <button
                type="button"
                className={`method ${method === "card" ? "active" : ""}`}
                onClick={() => setMethod("card")}
              >
                <strong>Visa •••• 4242</strong>
                <div className="meta">Sample card</div>
              </button>
              <button
                type="button"
                className={`method ${method === "bank" ? "active" : ""}`}
                onClick={() => setMethod("bank")}
              >
                <strong>Chase •••• 6789</strong>
                <div className="meta">Sample bank account</div>
              </button>
            </div>
            {error ? <p className="error">{error}</p> : null}
            <button className="button" type="button" onClick={complete} disabled={pending}>
              {pending ? "Saving…" : "Save payment method"}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
