# Shared account projections

ParallelLines is the only identity source. Verify the main account once. The
New API, Open WebUI and Matrix use the same immutable main subject. Creating their
account records does not create browser sessions or grant extra roles. Open WebUI
still verifies its native single sign-on. Browsing tools and games remains anonymous.

## New sign-ups

With ACCOUNT_PROJECTION_ENABLED=true, email verification or completion of
verified phone registration queues one
project_verified_account job on account_projection in the same database
transaction. The normal background worker does not consume this private queue.
A host-local scheduler must run the reconciliation script with --drain and the
private queue bridge. The bridge leases one job at a time; the runner rechecks
main eligibility and invokes the same account adapters used by bulk preview.
Do not enable the flag until both adapters and the scheduled runner are verified.

### 统一注册与 $1 新客额度（显式开启）

- 保持 `ACCOUNT_PROJECTION_ENABLED=true`，再设置带时区的 `UNIFIED_SIGNUP_STARTS_AT`。不设置时间不发新客额度。主站账号**创建时间**不早于该值且验证成功，才在原事务的注册任务记入 `signup_v1`；邮箱和手机号使用相同规则。活动前待激活账号、历史队列、普通登录、人工补号及批量操作都不因此获赠。
- 先让现有私有调度器使用新版 runner 并提供三个适配器，再启用时间。三个命令都是服务端固定参数，不允许浏览器指定。新增 `--chat` 调用 Chat 仓库的 `deploy/provision-main-account.py`；`--new-api` 仍指向原有独立开户程序；`--tavern` 仍用现有 Synapse 适配器。不要启动第二套调度器。
- 每次按稳定主站 ID 核实激活状态。钱包先完成绑定，再在同一数据库事务登记一次已使用的注册赠券并增加 **$1 平台额度**。按钱包自身的 `QuotaPerUnit` 换算，原生普发 `QuotaForNewUser` 须为 0。若用户已抢先登录建钱包，同一注册任务仍能发一次，不按剩余余额判断是否领过。普通账号补齐继续按零额度创建。
- 三站分别确认。已完成的开户不会重做，钱包写后缓存失败可重新确认；停用、身份冲突和无法核实的资料不按邮箱合并。注册页只提交一次验证码，凭主站会话读取 `GET /api/v1/auth/signup-readiness`，不会为开户打开子站。最多自动查询三次，未完成可手动查询或先回主站。浏览器关闭后后台仍继续。已验证的同源聊天续接在注册页内执行原有的一次性审批，不改发行方、会话、客户端或加密设备验证规则。
- 需要观察的是专用队列的完成回执，不是主站 HTTP 200。恢复单个超限任务前先核对其原始 `signup_v1` 标记、主体及各端回执，再由授权运维在主站容器执行一次 `python -m app.account_projection_queue retry --job JOB_ID --subject SUBJECT`（仅给匹配的失败注册任务增加一次尝试，不重置历史次数）；不要用普通补号替代赠额重试，不给历史任务添加赠额标记。故障时可取消开始时间停止登记新的赠额，暂停原调度器停止已登记任务的执行。保留账号、赠券和已消费余额，不做反向扣款。
- 隔离环境验收顺序：只在主站注册；不打开子站，确认三端已有同一个主体及一份赠额；分别用同一浏览器登录；重试及换号后验证余额与身份隔离。FableSpace 的外部本地账号尚不在本仓库的可验收范围，不能拿主站访问权代替对端开户回执。

### Private signup diagnostics

The private queue stores a latest-attempt receipt in the existing job result:
`{"status":"retry","targets":{"chat":"confirmed","new_api":"confirmed","tavern":"retry"}}`.
The only target states are confirmed, conflict and retry. They report confirmed
provisioning, an eligibility/identity conflict, or an unconfirmed attempt.
A retry replaces the receipt when its lease holder finishes. No profile data,
provider output, or errors are stored. The browser still receives the aggregate
readiness state; these target results are for operators only.

Keep exactly one host scheduler. For a one-time handover, inspect the live task's
actual entry point and compare its script with the known-good release. Install
that same script as a root-owned, non-writable-by-group/others regular file at
`/usr/local/libexec/parallellines/reconcile_subsite_accounts.py`, then point only
the existing task at it. Keep its interpreter, arguments, environment, cadence,
and lock unchanged. Verify the task references that file; do not run a signup
job or create a second schedule just to test installation.

Subsequent main deployments compare the installed script against the target
commit. If it differs, the same deployment replaces it atomically after the
service steps; a script-only revision does not rebuild or restart services.
Without the managed file, Deploy leaves the existing scheduler alone. A main
revert uses the same path. An older runner still finishes jobs without target
results; a new runner probes capabilities once per drain containing signup jobs
and uses aggregate-only completion for older queues.

## Existing users

Provide trusted host command argv for the source and both adapters:

- Source: the fixed main API container executes
  python -B -m app.account_projection_inventory. The default output is canonical
  subjects of active non-persona accounts. Exact --subject verifies eligibility
  again; only an exact --subject --profile reads New API sync fields.
- New API: the audited local command accepts one private JSON record with
  subject, username and email (JSON null for a verified phone-only account).
  It must preserve preexisting bindings, roles and
  balances and grant no credits in ordinary reconciliation. Only a marked registration queue job can request the signup gift. No unauthenticated admin API.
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
ordinary reconciliation grants no quota, new-signup jobs grant exactly once, and neither grants admin status, verify the Matrix adapter is
private, ensure authenticated sessions still use the established provider
binding, and verify scheduled jobs drain. No production credentials, profiles,
account lists or email addresses belong in logs or source control. Stop the
scheduler and turn off ACCOUNT_PROJECTION_ENABLED to pause new writes; never
delete projected identities as rollback.
