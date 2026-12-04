# Shared account projections

ParallelLines is the only identity source. Verify the main account once. The
New API and Matrix records are projections of the same immutable main subject;
they are not extra sign-ups, passwords, sessions, or grants. Open WebUI continues
to use its existing single sign-on. Browsing tools and games remains anonymous.

## New sign-ups

With ACCOUNT_PROJECTION_ENABLED=true, email verification or completion of
verified phone registration queues one
project_verified_account job on account_projection in the same database
transaction. The normal background worker does not consume this private queue.
A host-local scheduler must run the reconciliation script with --drain and the
private queue bridge. The bridge leases one job at a time; the runner rechecks
main eligibility and invokes the same account adapters used by bulk preview.
Do not enable the flag until both adapters and the scheduled runner are verified.

## Existing users

Provide trusted host command argv for the source and both adapters:

- Source: the fixed main API container executes
  python -B -m app.account_projection_inventory. The default output is canonical
  subjects of active non-persona accounts. Exact --subject verifies eligibility
  again; only an exact --subject --profile reads New API sync fields.
- New API: the audited local command accepts one private JSON record with
  subject, username and email (JSON null for a verified phone-only account).
  It must preserve preexisting bindings, roles and
  balances and grant no credits to a new projection. No unauthenticated admin API.
- Tavern: the pinned private Synapse adapter accepts subject only. It must
  create the native user and exact OIDC mapping atomically without any profile
  field write to existing users. Never replace the native account directory.
- Queue (when enabled): the fixed main API container executes
  python -B -m app.account_projection_queue. Run a single host scheduler.

Run reconcile_subsite_accounts.py with --source, --new-api and --tavern
first without --apply; it returns aggregate counts only. Review missing and
conflict counts, and only then re-run with --apply using the same fixed commands.
The script skips subjects with an unresolved conflict, prevents leakage of
provider output, and does not retry an uncertain write within an execution.
Run another preview after apply. To work on one subject, use --only-subject;
the same eligibility and conflict rules apply.

Before production: test native SSO against both exact existing projections with
synthetic subjects, verify pending or disabled subjects do not provision, ensure
new accounts do not receive quota or admin status, verify the Matrix adapter is
private, ensure authenticated sessions still use the established provider
binding, and verify scheduled jobs drain. No production credentials, profiles,
account lists or email addresses belong in logs or source control. Stop the
scheduler and turn off ACCOUNT_PROJECTION_ENABLED to pause new writes; never
delete projected identities as rollback.
