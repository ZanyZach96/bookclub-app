"use client";

import { FormEvent, useMemo, useState } from "react";
import { AdminNav } from "@/components/AdminNav";

type Mode = "preview" | "test" | "live";

type SessionState = {
  authenticated: boolean;
  adminConfigured: boolean;
  mode: Mode;
  label: string;
  detail: string;
};

type MemberSummary = {
  id: string;
  name: string;
  email: string;
  roleOrganization: string;
  statusLabel: string;
  emailsReceived: number;
  emailsOpened: number;
  joinedAt: string | null;
  nextBillingLabel: string;
  replyCount: number;
  isSample: boolean;
};

type MemberEmail = {
  resend_email_id: string;
  subject: string | null;
  status: string | null;
  sent_at: string | null;
  opened_at: string | null;
  open_count: number;
  last_event: string | null;
  opened: boolean;
};

type MemberResponse = {
  resend_email_id: string;
  subject: string | null;
  to_emails: string;
  received_at: string | null;
  body: string;
};

type MemberDetail = MemberSummary & {
  emails: MemberEmail[];
  responses: MemberResponse[];
};

type MembersResponse = {
  kpis: {
    activeMembers: number;
    emailsSent: number;
    averageOpenRate: number;
    inboundReplies: number;
  };
  members: MemberSummary[];
  sync?: {
    configured: boolean;
    warning: string | null;
    syncedAt: string | null;
  };
};

function formatTime(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString();
}

export function MembersApp({
  initialSession,
  initialData,
  storageWarning,
}: {
  initialSession: SessionState;
  initialData: MembersResponse | null;
  storageWarning?: string | null;
}) {
  const [session, setSession] = useState<SessionState>(initialSession);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [data, setData] = useState<MembersResponse | null>(initialData);
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [detail, setDetail] = useState<MemberDetail | null>(null);
  const [emailFilter, setEmailFilter] = useState<"all" | "opened" | "unopened">(
    "all",
  );
  const [syncing, setSyncing] = useState(false);

  async function loadSession() {
    const response = await fetch("/api/admin/session");
    const next = (await response.json()) as SessionState;
    setSession(next);
    return next;
  }

  async function loadMembers() {
    const response = await fetch("/api/admin/members");
    if (!response.ok) {
      setData(null);
      return;
    }
    setData((await response.json()) as MembersResponse);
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
    if (next.authenticated) await loadMembers();
  }

  async function onLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    setData(null);
    setDetail(null);
    setOpenId(null);
    await loadSession();
  }

  async function onSync() {
    setSyncing(true);
    setError("");
    const response = await fetch("/api/admin/members/sync", { method: "POST" });
    const body = (await response.json()) as MembersResponse & { error?: string };
    if (!response.ok) {
      setError(body.error || "Unable to sync members.");
    } else {
      setData(body);
      if (openId) await openMember(openId);
    }
    setSyncing(false);
  }

  async function openMember(id: string) {
    if (openId === id) {
      setOpenId(null);
      setDetail(null);
      return;
    }
    setOpenId(id);
    setEmailFilter("all");
    const response = await fetch(`/api/admin/members/${id}`);
    if (!response.ok) {
      setDetail(null);
      return;
    }
    const body = (await response.json()) as { member: MemberDetail };
    setDetail(body.member);
  }

  const visible = useMemo(() => {
    const members = data?.members ?? [];
    const needle = query.trim().toLowerCase();
    if (!needle) return members;
    return members.filter((member) =>
      [member.name, member.email, member.roleOrganization, member.statusLabel]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [data, query]);

  const visibleEmails = useMemo(() => {
    const emails = detail?.emails ?? [];
    if (emailFilter === "opened") return emails.filter((email) => email.opened);
    if (emailFilter === "unopened") return emails.filter((email) => !email.opened);
    return emails;
  }, [detail, emailFilter]);

  if (!session.authenticated) {
    return (
      <section className="login-panel">
        <h1 className="display">Current members</h1>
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
      <AdminNav current="members" />
      <div className="admin-head">
        <div>
          <h1 className="display">Members</h1>
        </div>
        <div className="admin-head-actions">
          <button
            className="button"
            type="button"
            disabled={syncing}
            onClick={onSync}
          >
            {syncing ? "Syncing…" : "Sync Now"}
          </button>
          <button className="button secondary" type="button" onClick={onLogout}>
            Sign out
          </button>
        </div>
      </div>
      {data ? (
        <div className="counts">
          <div className="count">
            <b>{data.kpis.activeMembers}</b>
            <span>Active Members</span>
          </div>
          <div className="count">
            <b>{data.kpis.emailsSent}</b>
            <span>Emails Sent</span>
          </div>
          <div className="count">
            <b>{data.kpis.averageOpenRate}%</b>
            <span>Average Open Rate</span>
          </div>
          <div className="count">
            <b>{data.kpis.inboundReplies}</b>
            <span>Inbound Replies</span>
          </div>
        </div>
      ) : null}
      <div className="member-toolbar">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search members"
          aria-label="Search members"
        />
      </div>
      {data?.sync?.warning ? <p className="fine-print">{data.sync.warning}</p> : null}
      {error ? <p className="error">{error}</p> : null}
      {visible.length === 0 ? (
        <p className="empty-state">No current members yet.</p>
      ) : (
        <div className="member-list">
          {visible.map((member) => (
            <article className="member-card" key={member.id}>
              <button
                className="member-row"
                type="button"
                onClick={() => openMember(member.id)}
              >
                <div>
                  <h2>
                    {member.name}
                    {member.isSample ? " · Sample" : ""}
                  </h2>
                  <div className="meta">
                    {member.email}
                    {member.roleOrganization ? ` · ${member.roleOrganization}` : ""}
                  </div>
                </div>
                <div className="member-stats">
                  <span className="status-pill">{member.statusLabel}</span>
                  <span>{member.emailsReceived} emails</span>
                  <span>{member.replyCount} replies</span>
                  <span>Joined {formatTime(member.joinedAt)}</span>
                  <span>{member.nextBillingLabel}</span>
                </div>
              </button>
              {openId === member.id && detail ? (
                <div className="member-detail">
                  <dl className="details">
                    <div>
                      <dt>Member</dt>
                      <dd>
                        {detail.name} · {detail.email}
                      </dd>
                    </div>
                    <div>
                      <dt>Role / Fund / Org</dt>
                      <dd>{detail.roleOrganization || "—"}</dd>
                    </div>
                    <div>
                      <dt>Became a member</dt>
                      <dd>{formatTime(detail.joinedAt)}</dd>
                    </div>
                    <div>
                      <dt>Next subscription bill</dt>
                      <dd>{detail.nextBillingLabel}</dd>
                    </div>
                  </dl>
                  <div className="filters">
                    {(
                      [
                        ["all", "All"],
                        ["opened", "Opened"],
                        ["unopened", "Not Opened"],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        className={`pill ${emailFilter === value ? "active" : ""}`}
                        type="button"
                        onClick={() => setEmailFilter(value)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {visibleEmails.length === 0 ? (
                    <p className="empty-state">No emails in this view.</p>
                  ) : (
                    <div className="mail-list">
                      {visibleEmails.map((email) => (
                        <div className="mail-row" key={email.resend_email_id}>
                          <strong>{email.subject || "Untitled"}</strong>
                          <span>{formatTime(email.sent_at)}</span>
                          <span>{email.status || email.last_event || "sent"}</span>
                          <span>
                            {email.opened
                              ? `Opened${email.open_count ? ` · ${email.open_count}` : ""}${
                                  email.opened_at ? ` · ${formatTime(email.opened_at)}` : ""
                                }`
                              : "Not Opened"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <h3 className="display responses-title">Responses (club@bookend.vc)</h3>
                  {detail.responses.length === 0 ? (
                    <p className="empty-state">No replies from this member yet.</p>
                  ) : (
                    <div className="mail-list">
                      {detail.responses.map((response) => (
                        <article className="response-card" key={response.resend_email_id}>
                          <strong>{response.subject || "Untitled"}</strong>
                          <div className="meta">
                            {formatTime(response.received_at)} · {response.to_emails}
                          </div>
                          <p>{response.body || "No message body."}</p>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
