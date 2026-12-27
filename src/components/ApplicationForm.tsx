"use client";

import { FormEvent, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CHECK_SIZES,
  ROUND_OPTIONS,
  SECTOR_OPTIONS,
} from "@/lib/investor-profile";

function toggleValue(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export function ApplicationForm({ preview }: { preview: boolean }) {
  const searchParams = useSearchParams();
  const canceled = searchParams.get("canceled") === "1";
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [checkSize, setCheckSize] = useState("");
  const [rounds, setRounds] = useState<string[]>([]);
  const [sectors, setSectors] = useState<string[]>([]);
  const [sectorsOther, setSectorsOther] = useState("");

  function toggleSector(value: string) {
    setSectors((current) => {
      if (value === "Sector Agnostic") {
        return current.includes(value) ? [] : ["Sector Agnostic"];
      }
      const withoutAgnostic = current.filter((item) => item !== "Sector Agnostic");
      return toggleValue(withoutAgnostic, value);
    });
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!checkSize) {
      setError("Please select your average check size.");
      return;
    }
    if (rounds.length === 0) {
      setError("Please select at least one preferred round or stage.");
      return;
    }
    if (sectors.length === 0) {
      setError("Please select at least one preferred sector.");
      return;
    }
    if (sectors.includes("Other / specify") && sectorsOther.trim().length < 2) {
      setError("Please specify the other sector.");
      return;
    }
    setPending(true);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/apply", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          fullName: form.get("fullName"),
          email: form.get("email"),
          phone: form.get("phone"),
          linkedinOrWebsite: form.get("linkedinOrWebsite"),
          roleOrganization: form.get("roleOrganization"),
          referral: form.get("referral"),
          accreditedConfirmed: form.get("accreditedConfirmed") === "on",
          note: form.get("note"),
          companyWebsite: form.get("companyWebsite"),
          averageCheckSize: checkSize,
          preferredRounds: rounds,
          preferredSectors: sectors,
          preferredSectorsOther: sectorsOther,
        }),
      });
      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        throw new Error(data.error || "Unable to submit the application.");
      }
      window.location.href = data.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit the application.");
      setPending(false);
    }
  }

  return (
    <section className="form-panel">
      {preview ? (
        <div className="banner">
          Sandbox Preview Mode is on. Stripe is not connected yet, so payment setup
          is simulated and no charge is made. You can still complete the full
          application and review flow.
        </div>
      ) : null}
      {canceled ? (
        <div className="banner">
          Payment setup was canceled. Your application is saved, and you can submit
          again when you are ready to place a payment method on file.
        </div>
      ) : null}
      <form onSubmit={onSubmit}>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="fullName">Full Name</label>
            <input id="fullName" name="fullName" required autoComplete="name" />
          </div>
          <div className="field">
            <label htmlFor="email">Email Address</label>
            <input id="email" name="email" type="email" required autoComplete="email" />
          </div>
          <div className="field">
            <label htmlFor="phone">Phone Number (optional)</label>
            <input id="phone" name="phone" type="tel" autoComplete="tel" />
          </div>
          <div className="field">
            <label htmlFor="linkedinOrWebsite">LinkedIn Profile or Website</label>
            <input id="linkedinOrWebsite" name="linkedinOrWebsite" required />
          </div>
          <div className="field full">
            <label htmlFor="roleOrganization">Role / Organization / Fund</label>
            <input id="roleOrganization" name="roleOrganization" required />
          </div>
          <div className="field full">
            <label htmlFor="referral">Who referred you? / How did you hear about BookClub? (optional)</label>
            <input id="referral" name="referral" />
          </div>
          <div className="field full">
            <span className="field-label" id="check-size-label">Average Check Size</span>
            <div className="pill-group" role="radiogroup" aria-labelledby="check-size-label">
              {CHECK_SIZES.map((size) => (
                <button
                  key={size}
                  type="button"
                  className={`pill ${checkSize === size ? "active" : ""}`}
                  aria-pressed={checkSize === size}
                  onClick={() => setCheckSize(size)}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>
          <div className="field full">
            <span className="field-label" id="rounds-label">Preferred Rounds / Stages</span>
            <div className="pill-group" role="group" aria-labelledby="rounds-label">
              {ROUND_OPTIONS.map((round) => (
                <button
                  key={round}
                  type="button"
                  className={`pill ${rounds.includes(round) ? "active" : ""}`}
                  aria-pressed={rounds.includes(round)}
                  onClick={() => setRounds((current) => toggleValue(current, round))}
                >
                  {round}
                </button>
              ))}
            </div>
          </div>
          <div className="field full">
            <span className="field-label" id="sectors-label">Preferred Sectors</span>
            <div className="pill-group" role="group" aria-labelledby="sectors-label">
              {SECTOR_OPTIONS.map((sector) => (
                <button
                  key={sector}
                  type="button"
                  className={`pill ${sectors.includes(sector) ? "active" : ""}`}
                  aria-pressed={sectors.includes(sector)}
                  onClick={() => toggleSector(sector)}
                >
                  {sector}
                </button>
              ))}
            </div>
            {sectors.includes("Other / specify") ? (
              <input
                id="preferredSectorsOther"
                name="preferredSectorsOther"
                value={sectorsOther}
                onChange={(event) => setSectorsOther(event.target.value)}
                placeholder="Specify the other sector"
                aria-label="Other sector"
              />
            ) : null}
          </div>
          <div className="field full">
            <label className="check">
              <input id="accreditedConfirmed" name="accreditedConfirmed" type="checkbox" required />
              <span>I confirm I am an accredited investor or qualified purchaser</span>
            </label>
            <p className="fine-print">
              BookClub membership alone does not constitute an offer to invest in any
              fund or SPV.
            </p>
          </div>
          <div className="field full">
            <label htmlFor="note">What do you hope to bring to and get from BookClub? (optional)</label>
            <textarea id="note" name="note" />
          </div>
          <div className="hp" aria-hidden="true">
            <label htmlFor="companyWebsite">Company website</label>
            <input id="companyWebsite" name="companyWebsite" tabIndex={-1} autoComplete="off" />
          </div>
        </div>
        <p className="disclosure">
          Next, you&apos;ll save your card or bank account securely with Stripe ($0
          charged today). You will only be charged $25,000/year if your membership is
          approved.
        </p>
        {error ? <p className="error">{error}</p> : null}
        <div className="actions">
          <button className="button" type="submit" disabled={pending}>
            {pending ? "Saving application…" : "Continue to Payment Setup"}
          </button>
        </div>
      </form>
    </section>
  );
}
