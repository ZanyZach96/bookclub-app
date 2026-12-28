create table if not exists member_emails (
  resend_email_id text primary key,
  recipient_email text not null,
  subject text,
  from_email text,
  status text,
  sent_at timestamptz,
  delivered_at timestamptz,
  opened_at timestamptz,
  open_count integer not null default 0,
  clicked_at timestamptz,
  last_event text,
  updated_at timestamptz not null default now()
);

create index if not exists member_emails_recipient_idx
  on member_emails (recipient_email);
create index if not exists member_emails_sent_idx
  on member_emails (sent_at desc);

create table if not exists inbound_emails (
  resend_email_id text primary key,
  from_email text not null,
  from_name text,
  to_emails text not null,
  subject text,
  text_body text,
  html_body text,
  received_at timestamptz,
  raw_json text,
  updated_at timestamptz not null default now()
);

create index if not exists inbound_emails_from_idx
  on inbound_emails (from_email);
create index if not exists inbound_emails_received_idx
  on inbound_emails (received_at desc);
