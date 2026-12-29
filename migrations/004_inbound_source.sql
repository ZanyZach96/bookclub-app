alter table inbound_emails add column if not exists source text;
alter table inbound_emails add column if not exists thread_id text;

update inbound_emails
set source = 'resend'
where source is null or source = '';

create index if not exists inbound_emails_source_idx
  on inbound_emails (source);
create unique index if not exists inbound_emails_id_uidx
  on inbound_emails (resend_email_id);
