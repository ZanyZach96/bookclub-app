"use client";

import { FormEvent, useMemo, useState } from "react";
import { AdminNav } from "@/components/AdminNav";
import { formatProfileList, parseStoredList } from "@/lib/investor-profile";

type Mode = "preview" | "test" | "live";

type SessionState = {
  authenticated: boolean;
  adminConfigured: boolean;
  mode: Mode;
  label: string;
  detail: string;
};

type Application = {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  linkedin_or_website: string;
  role_organization: string;
  referral: string | null;
  accredited_confirmed: boolean;
  average_check_size: string | null;
  preferred_rounds: string | null;
  preferred_sectors: string | null;
  preferred_sectors_other: string | null;
  note: string | null;
  status: string;
  stripe_customer_id: string | null;
  payment_method_summary: string | null;
  stripe_subscription_id: string | null;
  charge_status: string | null;
  is_sample: boolean;
  created_at: string;
  profileUrl: string | null;
  stripeCustomerUrl: string;
};

type ListResponse = {
  counts: {
    awaitingPaymentSetup: number;
    pendingReview: number;
    approved: number;
    declined: number;
  };
  applications: Application[];
};

function formatTime(value: string) {
  return new Date(value).toLocaleString();
}

function statusLabel(status: string) {
  switch (status) {
    case "pending_review":
      return "[PENDING]";
    case "approved":
      return "[APPROVED]";
    case "declined":
      return "[DECLINED]";
    case "awaiting_payment_setup":
      return "[AWAITING SETUP]";
    default:
      return `[${status.replaceAll("_", " ").toUpperCase()}]`;
  }
}

export function AdminApp({
  initialSession,
  initialData,
  storageWarning,
}: {
  initialSession: SessionState;
  initialData: ListResponse | null;
  storageWarning?: string | null;
}) {
  const [session, setSession] = useState<SessionState>(initialSession);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [data, setData] = useState<ListResponse | null>(initialData);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");

  async function loadSession() {
    const response = await fetch("/api/admin/session");
    const next = (await response.json()) as SessionState;
    setSession(next);
    return next;
  }

  async function loadApplications() {
    const response = await fetch("/api/admin/applications");
    if (!response.ok) {
      setData(null);
      return;
    }
    setData((await response.json()) as ListResponse);
  }

  async function onLogin(event: FormEvent) {
    event.preventDefault();
    setError("");
    const response = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const body = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(body.error || "Unable to sign in.");
      return;
    }
    setPassword("");
    const next = await loadSession();
    if (next.authenticated) await loadApplications();
  }

  async function onLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setData(null);
    await loadSession();
  }

  async function act(id: string, action: "approve" | "decline") {
    const application = data?.applications.find((item) => item.id === id);
    if (!application) return;
    const live = session?.mode === "live";
    const preview = session?.mode === "preview";
    const confirmText =
      action === "approve"
        ? preview
          ? `Approve ${application.full_name} in Preview Mode? No real charge will be made.`
          : live
            ? `Approve ${application.full_name} and charge $25,000 now?`
            : `Approve ${application.full_name} and create a Stripe test subscription for $25,000?`
        : `Decline ${application.full_name}? No charge will be made.`;
    if (!window.confirm(confirmText)) return;
    setBusyId(id);
    setError("");
    const response = await fetch(`/api/admin/applications/${id}/${action}`, {
      method: "POST",
    });
    const body = (await response.json()) as { error?: string };
    if (!response.ok) setError(body.error || "Action failed.");
    await loadApplications();
    setBusyId(null);
  }

  const visible = useMemo(() => {
    if (!data) return [];
    if (filter === "all") return data.applications;
    return data.applications.filter((item) => item.status === filter);
  }, [data, filter]);

  if (!session.authenticated) {
    return (
      <section className="login-panel">
        <h1 className="display">Review applications</h1>
        {!session.adminConfigured ? (
          <p>
            Admin access is locked until the admin password is configured. The public
            application page remains open.
          </p>
        ) : (
          <form onSubmit={onLogin}>
            <div className="field">
              <label htmlFor="password">Admin password</label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
              />
            </div>
            {error ? <p className="error">{error}</p> : null}
            <div className="actions">
              <button className="button" type="submit">
                Sign in
              </button>
            </div>
          </form>
        )}
      </section>
    );
  }

  return (
    <section className="admin-wrap">
      <div className={`mode-banner ${session.mode}`}>
        <strong>{session.label}</strong>
        {session.detail}
      </div>
      {storageWarning ? <p className="banner">{storageWarning}</p> : null}
      <AdminNav current="applications" />
      <div className="admin-head">
        <div>
          <h1 className="display">Applications</h1>
        </div>
        <button className="button secondary" type="button" onClick={onLogout}>
          Sign out
        </button>
      </div>
      {data ? (
        <div className="counts">
          <div className="count">
            <b>{data.counts.pendingReview}</b>
            <span>Pending Review</span>
          </div>
          <div className="count">
            <b>{data.counts.approved}</b>
            <span>Approved</span>
          </div>
          <div className="count">
            <b>{data.counts.declined}</b>
            <span>Declined</span>
          </div>
          <div className="count">
            <b>{data.counts.awaitingPaymentSetup}</b>
            <span>Awaiting Setup</span>
          </div>
        </div>
      ) : null}
      <div className="filters">
        {[
          ["all", "All"],
          ["pending_review", "Pending"],
          ["approved", "Approved"],
          ["declined", "Declined"],
          ["awaiting_payment_setup", "Awaiting Setup"],
        ].map(([value, label]) => (
          <button
            key={value}
            className={`pill ${filter === value ? "active" : ""}`}
            type="button"
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
      </div>
      {error ? <p className="error">{error}</p> : null}
      <div className="app-list">
        {visible.map((application) => (
          <article className="app-card" key={application.id}>
            <header>
              <div>
                <h2>
                  {application.full_name}
                  {application.is_sample ? " · Sample" : ""}
                </h2>
                <div className="meta">
                  {application.email} · {formatTime(application.created_at)}
                </div>
              </div>
              <div className="status-pill">{statusLabel(application.status)}</div>
            </header>
            <dl className="details">
              <div>
                <dt>Role / Organization / Fund</dt>
                <dd>{application.role_organization}</dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>{application.phone || "—"}</dd>
              </div>
              <div>
                <dt>LinkedIn or Website</dt>
                <dd>
                  {application.profileUrl ? (
                    <a href={application.profileUrl} target="_blank" rel="noreferrer">
                      {application.linkedin_or_website}
                    </a>
                  ) : (
                    application.linkedin_or_website
                  )}
                </dd>
              </div>
              <div>
                <dt>Referral</dt>
                <dd>{application.referral || "—"}</dd>
              </div>
              <div>
                <dt>Average check size</dt>
                <dd>{application.average_check_size || "—"}</dd>
              </div>
              <div>
                <dt>Preferred rounds / stages</dt>
                <dd>{formatProfileList(parseStoredList(application.preferred_rounds))}</dd>
              </div>
              <div>
                <dt>Preferred sectors</dt>
                <dd>
                  {formatProfileList(
                    parseStoredList(application.preferred_sectors),
                    application.preferred_sectors_other,
                  )}
                </dd>
              </div>
              <div>
                <dt>Accredited confirmation</dt>
                <dd>{application.accredited_confirmed ? "Confirmed" : "Not confirmed"}</dd>
              </div>
              <div>
                <dt>Payment method</dt>
                <dd>{application.payment_method_summary || "Not on file"}</dd>
              </div>
              <div>
                <dt>Stripe Customer</dt>
                <dd>
                  {application.stripeCustomerUrl ? (
                    <a href={application.stripeCustomerUrl} target="_blank" rel="noreferrer">
                      {application.stripe_customer_id}
                    </a>
                  ) : (
                    application.stripe_customer_id || "—"
                  )}
                </dd>
              </div>
              <div>
                <dt>Subscription</dt>
                <dd>{application.stripe_subscription_id || "—"}</dd>
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <dt>Note</dt>
                <dd>{application.note || "—"}</dd>
              </div>
            </dl>
            {application.status === "pending_review" ? (
              <div className="actions">
                <button
                  className="button"
                  type="button"
                  disabled={busyId === application.id}
                  onClick={() => act(application.id, "approve")}
                >
                  Approve & Charge ($25,000/yr)
                </button>
                <button
                  className="button danger"
                  type="button"
                  disabled={busyId === application.id}
                  onClick={() => act(application.id, "decline")}
                >
                  Decline
                </button>
              </div>
            ) : null}
          </article>
        ))}
      </div>
    </section>
  );
}
