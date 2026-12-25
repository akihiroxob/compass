# Compass

Projectの方向と実行を管理するアプリケーションです。HumanはWeb UI、AgentはMCPから操作します。

```mermaid
flowchart LR
  H[Human] --> UI[Web UI]
  UI --> S[Compass Server]
  O[Orchestrator] -->|MCPで現在状態を取得| S
  O -->|専門Roleを起動| A[Agent]
  R[Ralph] -->|Worker・Reviewerを起動| A
  A -->|MCP| S
```

## ドキュメント

- [文書一覧](docs/README.md)
- [確定した統合アーキテクチャ](compass-codex-architecture-handoff.md)
- [現在の実装状況](docs/implementation-status.md)
- [Wacha向け移行計画](docs/architecture-migration-plan.md)
- [Orchestrator](orchestrator/README.md)
- [Ralph](ralph/README.md)

以下は現在の実装の利用方法です。

npm workspacesの`server/`がWeb UI・API・MCPを提供し、`packages/organization`・`packages/direction`・`packages/work`・`packages/access`・`packages/activity`・`packages/shared`の業務コードを配線します。`packages/organization`はWorkspace・Projectを所有します。

Workspaceの公開入口はHuman向けWeb APIの作成・参照・更新・既存WorkspaceへのProject追加・archiveと、それを使うWeb UIのWorkspace Selector・Shell・作成/編集/Project追加/archiveの導線です。Mission等はWorkspace administratorがWorkspaceの更新で変更し、Projectの更新では受け取りません。Projectのarchiveは所属Workspaceの状態を変えません。

`orchestrator/`はProject横断の現在状態から専門RoleのAgentを起動する独立したBatchで、ServerとはMCPだけで接続します。`ralph/`はWorker / ReviewerのAgentを1 Taskずつ起動する独立したLoopで、同じくMCPだけで接続します。

`manager`の名前は維持します。実装変更はWacha経由で行います。

## 起動

```bash
npm install
COMPASS_AUTH_MODE=trusted-local COMPASS_COOKIE_SECURE=false COMPASS_INITIAL_OWNER_EMAIL=you@example.com npm start
```

`npm start`はWeb UI（`server/src/web`）を`server/public/`へbuildしてから、repo rootをcwdとしてHono server（`server/src/main.ts`）を起動します。同じportで以下を提供します。

| 接続先 | URL |
| --- | --- |
| Web UI | http://localhost:51800/ |
| Web API | http://localhost:51800/api |
| MCP | http://localhost:51800/mcp |
| Health | http://localhost:51800/health |

ブラウザで`/login`を開き、初期ownerのemailでログインします。trusted-localはloopback限定の開発用で、emailの本人確認を行いません。`NODE_ENV=production`では起動を拒否します。

設定項目は [.env.example](.env.example) を参照してください。

`COMPASS_DEPLOY_REVISION`にデプロイしたCompassの40桁のGit SHAを指定すると、Role・Skillの取得結果とAgent管理画面へ参考情報として表示します。未設定または不正な値は不明として扱います。

起動ディレクトリに`.env`があればserverが読み込みます。`.env.example`自体は読み込みません。`PORT`は`.env`読込前に確定するため、シェルの環境変数として渡してください。

既定portは51800、`COMPASS_DB_PATH`はSQLiteの保存先、`COMPASS_CLAIM_TTL_MS`はClaim有効期間（既定30分）です。Server・CLIは必要なschemaが準備済みであることを前提に動作します。

保守用のGrant CLIは`cli/`、DBのマイグレーションツールとSQLは`database/`に置きます。CLIは既存packageのUse Caseを呼び、Serverには依存しません。

CLIの単体テストは`cli/tests/`、DBツールは`database/tests/`に置き、`npm run test:tools`で実行します。実行単位をまたぐテストは`tests/integration/`に置き、`npm run test:integration`で実行します。`npm test`は各workspaceとこれらのテストを実行します。Serverの型チェックは`server/`内を対象とし、CLI・DBツール・結合テストは`npm run typecheck:tools`で確認します。

SQLite DBの準備には`COMPASS_DB_PATH=/path/to/compass.db npm run db:migrate`で`database/migrations/`のSQLを適用します。Server・CLIの起動はマイグレーションを実行しません。適用履歴は`compass_schema_migration`に保存され、再実行時は未適用分だけを適用します。履歴がない既存DBは自動的に初期化済みと判断せず、内容を保持してエラーにします。

D1向けの配布SQLは`npm run db:prepare:d1`で`database/.generated/d1-migrations/`へ生成します。共通SQL（`database/migrations/`）とD1専用SQL（`database/d1/migrations/`）の内容・ファイル名を維持し、同名の衝突はエラーにします。このコマンドはDBへ適用しません。生成物はGit管理せず、SQLの正本を直接編集します。

WorkersでのWeb UI・API・MCPの起動、D1への明示migration、Google認証、mainへのPushによる配置設定は[Cloudflareへの配置](docs/cloudflare-deployment.md)を参照してください。`npm run worker:build`でアップロードせず配布物を検査できます。

ローカルのWorkers開発は`npm run worker:dev`で起動します。ソースの変更を検知して再ビルドし、成功するとブラウザを自動で再読み込みします。開発用の配信ファイルは通常のbuildと分けるため、起動中に`npm run build`を実行しても削除されません。更新はページ全体の再読込です。

リリース前の開発DBは再作成できます。マイグレーション履歴がない既存DBは自動変更しません。必要なデータを確認したうえで、新しいDBへマイグレーションを適用してください。

portが使用中なら既存プロセスを停止せず、同じ認証設定に`PORT=52000`等を加えて起動します。開発用の`npm run dev`はserverとViteを起動します。Viteの画面を使う場合は、そのoriginを`COMPASS_PUBLIC_ORIGIN`へ指定してください。

## remote mode

既定の認証modeはremoteです。GoogleのOIDC clientを用意し、redirect URIに`${COMPASS_PUBLIC_ORIGIN}/auth/google/callback`を登録します。scopeは`openid`・`email`・`profile`を使用します。

```bash
COMPASS_AUTH_MODE=remote \
COMPASS_PUBLIC_ORIGIN=https://compass.example.com \
COMPASS_GOOGLE_CLIENT_ID=<client ID> \
COMPASS_GOOGLE_CLIENT_SECRET=<secret管理機構から渡す> \
COMPASS_INITIAL_OWNER_EMAIL=owner@example.com \
npm start
```

Secure Cookieは認証モードに関係なく既定で有効になり、公開originはHTTPSを指定します。TLSは前段のproxy等で終端します。HTTPで開発する場合は`COMPASS_COOKIE_SECURE=false`を明示します。proxyはOriginとCookieを転送してください。必須設定が欠けると起動を拒否します。

登録は招待制です。

1. 初期ownerがログインします。
2. Workspaceのownerが、Workspaceの「設定」の招待欄から招待を発行します。
3. 表示されたリンクを相手へ渡します。メール送信は行いません。
4. 相手が招待先emailのGoogleアカウントでログインします。そのWorkspaceのMemberになって、配下のすべてのProjectを招待のRoleで利用します。

MemberのRole変更・除外はWorkspaceの「設定」で行います。platform ownerにWorkspace Membershipを迂回する権限はありません。

Sessionは発行から7日または無操作24時間で失効します。secretはリポジトリへ保存しません。認証・権限・Cookie・CSRFの詳細は [認証仕様](docs/step-6-human-auth-design.md) を参照してください。

## Humanの操作

- Workspace Selectorから、Workspaceを作成・切り替える。WorkspaceにMission・Vision・Principles・Constraintsを登録し、「Project」から所属Projectを追加する（name・説明・Repositories・Resources）。
- Workspaceの「概要」「方向」で現在地・要対応・Intent・Outcome・Target別のWork・Evidence・Evaluation・Direction Decisionを確認する。Intent・Outcome・固定成功条件の登録・編集画面は所属Projectの画面（`/projects/:projectId/intents/…`）から開き、保存先は所属Workspaceになる。Target ProjectはStrategistがMCPで設定し、Web UIは参照だけを提供する。
- Workspaceの「記録」でDirectionの判断の履歴、Projectの「記録」でStory・Task等の履歴を確認する。
- Projectのeditor以上はStory / Taskの手動起票・編集、Taskの受入・差戻し・取消・Commentを行う。Outcome handoff管理下のStory / Taskは直接編集できない。編集は変更前後とともにChange Logへ残り、「最近の変更」で確認できる。
- Workspaceのadministrator以上は「Agent管理」で、WorkspaceとProjectのAgent登録・Role割当・Credentialを管理する。WorkspaceとProjectのGrantは互いに継承しない。外部接続用のAPI TokenはWorkspaceの「設定」で管理する。Memberの一覧はviewer以上が参照できる。
- Workspaceのownerは「Member管理」でHumanの招待・Role変更・除外を行う。同じRoleが配下の全Projectにも適用される。Workspace / ProjectのarchiveはWorkspaceのownerだけが行う。

archived Workspace / Projectは参照専用です。WorkspaceのarchiveはSelectorの一覧から外し、所属Projectをarchiveしません。Projectのarchiveは所属Workspaceを変えません。復帰・物理削除は提供していません。通常操作にCLIやDBの直接編集は使いません。

## Agentの接続

Workspaceの「Agent管理」でAgent名にRoleと担当範囲を割り当て、Agent詳細でCredentialを発行します。担当範囲に応じたMCP接続URL・Role・JSON設定例もAgent詳細で確認できます。発行直後に一度だけ表示されるtokenをMCP clientへ渡します。

```bash
export COMPASS_AGENT_TOKEN="cmp_agent.<id>.<secret>"
```

MCP endpointは`http://localhost:51800/mcp`、認証headerは`Authorization: Bearer <token>`です。`COMPASS_AGENT_TOKEN`はclient側の環境変数で、serverは読みません。tokenを設定ファイルへ直書きせず、clientが環境変数から読み込むよう設定してください。

現在のRoleは`strategist` / `researcher` / `manager` / `worker` / `reviewer` / `evaluator`。`get_role_instructions({ role, includeShared: true })`でInstructionを取得できます。Grant発行だけではAgentは起動しません。新規Project GrantはManager・Worker・Reviewerと、trusted-localのOrchestrator用`runtime`（CLI・Web API）だけを許可し、Direction Roleは400 `VALIDATION_ERROR`で拒否します。DirectionのWorkspace Grant（Strategist・Researcher・Evaluator）とWorkspace Credentialは、Web UIのWorkspace「設定」（`/workspaces/:workspaceId/settings`。Web API `/api/workspaces/:workspaceId/grants`・`/credentials`）で一覧・付与・取消・発行し、WorkspaceのAgent画面でもGrant・Credential・Claimを区別して参照できます。付与・取消・発行はWorkspaceのadministrator以上で、Project Roleからは継承しません。Direction toolはWorkspace Grantを持つWorkspace Agent Credentialで認可し、Workspace CredentialはProjectのWorkに使えません。保存済みの旧Project Direction Grantは参照・取消できますが、WorkのTask・Story・Comment・Change Log参照には使えません。

Intent/Outcome/Research/Decision/Evaluation/Runtime eventの保存と応答はWorkspace所有（`workspaceId`）です。Direction（Intent/Outcome/Research/Decision/ADR/Evaluation/Runtime event）のWeb APIは`/api/workspaces/:workspaceId/…`、MCP toolは`workspaceId`を受け取り、Workspace Membership（Human）・Workspace Role Grant（Agent）・Workspace Runtime Credential（Runtime event）で認可します。Project配下の旧経路と`projectId`入力は無く、Project IDをWorkspace IDとして渡すことはできません。Project画面はProjectの所属Workspaceを解決してDirectionを表示します。ADR依頼/参照もWorkspace所有で、対象artifactのProject/Repository参照を保持します。Execution Summary/Evidenceは`workspaceId`と発生元`projectId`を返し、Outcome・Projectごとに還流状態を保持します。Runtime eventはversion 2で`workspaceId`を返し、`projectId`は持ちません。配送結果にも`workspaceId`を含めます。Outcomeの評価は全Target ProjectのSummary・Evidenceから行い、全Targetが還流し`incomplete`が無い場合だけ評価可能です。旧Project scopeのDirection schemaは変換せず、開発DBを再作成して起動します。テストは`COMPASS_DB_PATH=:memory: npm test`でローカルDBから隔離できます。

Role・Skill・Knowledge・Policyはrepo直下の`roles/`・`skills/`・`knowledge/`・`policies/`にGit管理し、MCPから必要時に取得します。起動時はProject Role（manager / worker / reviewer）が`get_role_context({ projectId, role })`（ProjectのそのRoleのGrantが必要）でRole Definition・共通Policy・Roleがfrontmatterの`skills`で参照するSkillのmetadata・Project情報・所属Workspaceの要約（Mission / Vision / Principles / Constraints）・そのProjectがTargetのactiveなOutcome（Success Criteriaと関連Storyの`correlationId`）を、Workspace Role（strategist / researcher / evaluator）が`get_workspace_role_context({ workspaceId, role })`（WorkspaceのそのRoleのGrantが必要）で同じRole資産とWorkspaceのMission / Vision / Principles / Constraints・activeなProjectの要約（purposeとRepository / Resourceの参照。Story / Taskは含まない）を取得し、作業に入るときに`get_skill_context({ name })`でSkill本文とrequiredKnowledgeを取得します。`list_skills`はmetadataの一覧です。応答の`source.revision`は資産を読んだGit commit、`source.dirty`は未commit変更の有無です。Skillは認可を担わず、Roleとの対応はRole Definitionの`skills`だけで表します。Role Contextの`activity`は最近のActivityのsummaryとrefs（本文なし）で、Project向けはProject Activity、Workspace向けはWorkspace Activityだけです。

Activityは後から経緯を辿るための履歴です。Agentは`record_activity`で調査結果・判断理由・引き継ぎ等を記録し（`summary`必須、`body`は任意のMarkdown、`refs`で成果物の所在を参照）、`list_activities` / `get_activity`で参照します。いずれもProjectのGrantが必要です。応答には所属`workspaceId`が含まれます。Workspace Role（strategist / researcher / evaluator）はWorkspaceの調査・判断の経緯を`record_workspace_activity`で記録し、`list_workspace_activities` / `get_workspace_activity`で参照します（WorkspaceのRole Grantが必要。`refs`の`project_resource`は所属ProjectのRepository / Resource）。Story・Taskの重要な状態変更（起票・完了・レビュー・受入・差戻し・取消）、Directionの重要な状態変更（Intentの作成・放棄、Outcomeの確定・取消、Researchの依頼・終了、Direction Decision・Outcome Evaluationの記録）、Projectのarchiveはserverが同じtransactionで自動的に記録します。Work・Project archive・明示記録はProject Activity、Directionの自動記録はWorkspace Activityです。HumanはWeb UIの「記録」で、WorkspaceではWorkspace Activity（Directionの判断の履歴）、ProjectではProject Activity（Story・Task等のWorkとProjectの履歴）をscope別に確認できます（Web APIは`GET /api/workspaces/:workspaceId/activities`・`GET /api/projects/:projectId/activities`）。どちらも所属WorkspaceのMembershipで読み、互いの一覧に混ぜません。種別で絞り込め（URLの`?type=`）、参照のRepository・Resource・URLから外部の正本へ移動できます。Change Log・運用ログは表示しません。Workspace ActivityはWorkspace Role Contextにも最近のsummaryとして含まれます。Activityはworkflow checkpointではなく、Change Log（`list_changes`）とも別です。

Agentは既存の要件・方針・権限で決められない要件の不足・矛盾や、Agent間で解消できない構造・技術の選択を、決定対象を所有するscopeの相談としてHumanへ問えます（`create_consultation`に`projectId`または`workspaceId`。質問・進めない理由・選択肢・推奨・影響・参照）。通常の実行許可・既存方針内の判断は相談にしません。HumanはWeb UIの横断「判断待ち（すべて）」（`/consultations`）またはProject / Workspaceの「判断待ち」で読み、返信（editor以上）・明示決定・取消（administrator以上）を行います。Project相談も所属WorkspaceのMembershipのRoleで扱います。Humanの返信はOrchestratorが入力版ごとにProject相談ではManager、Workspace相談ではStrategistを起動し、起動されたAgentが`acquire_consultation_lease`で応答leaseを取り、`reply_consultation`で追加質問するか`resolve_consultation`でHumanの返信を根拠に結論を保存します（`expectedRevision`・`requestId`が必要）。Humanの明示決定はWeb UI専用です。

継続不能なTaskは、現在Claimの担当が成果物とContextを保存して`wait_for_consultation`でProject相談を待ち、Claimだけを解放します。待機中のTaskは候補一覧にも直接Claimにも現れません。結論が成立すると製品Ralphが`list_consultation_resumptions`・`resume_consultation_task`で元の段階から再開し、手動の`ralph resume`は不要です（[Ralph](ralph/README.md)）。結論を仕様・Policy・ADRへ残す場合は、反映担当ProjectのManagerが`request_consultation_followup`で文書反映Taskを起票し、通常のReview・受入後に受入成果物と一致するRepository・path・commit・PRを`record_consultation_artifact`で登録します。詳細は[相談](docs/consultation-design.md)を参照してください。

1回の実行で使うRoleは`X-Compass-Active-Role: <role>` headerで固定できます（MCP・Runtime向けAPI）。指定時はそのRoleのGrantだけで認可し、同じAgent名の他Grantは合算しません。trusted-local modeでも、指定時はProject参照・一覧（`get_project`・`list_projects`等）がそのRoleのGrantを持つProjectに限られます。Agent名（Bearer）なしでの指定はProject scopeのtool（Project参照・`update_project`・Intent管理・Work操作等）で`UNAUTHENTICATED`です。ただしtrusted-localの`create_project`はProject作成前の操作でGrantの対象外のため、activeRoleの指定に関係なく実行できます。Grantの無いRole・別Roleのtoolは`FORBIDDEN`、未知の値は400です。同じ`requestId`を別のactiveRoleで再送すると`IDEMPOTENCY_CONFLICT`になります。headerなしは従来どおり操作ごとに必要Roleを検査します。Worker / Reviewerは別Agent名・別Credentialで接続し、Role切替で自己レビュー・自己受入禁止を回避できません。

remote modeでは有効なCredentialが必要で、Project / IntentのHuman用変更toolは公開しません。trusted-localでは開発用にAgent名そのもののBearerも使用できます。

## Runtimeの接続

OrchestratorやCIなどの外部プログラムには、HTTP API・MCPで共通して使うAPI Tokenを発行します。Workspaceの「設定」の発行フォームで、対象のWorkspaceまたはProject・Token名・許可する操作・有効期限を指定します。発行済みTokenの一覧には発行先を併記し、フォームの対象選択と切り離して表示します。tokenは発行したWorkspaceまたはProjectだけで使え、互いに転用できません。発行・更新・取消は同じ画面で行います。内部の種別は`runtime`、形式は`cmp_runtime.<id>.<secret>`で、既存の接続契約を維持しています。

| 用途 | MCP | Credential |
| --- | --- | --- |
| event取得・ack | `fetch_runtime_events` / `ack_runtime_event` | Workspace Runtime Credential（`runtime:event:read` / `runtime:event:ack`） |
| Executionの変更取得 | `list_changes` | Project Agent Credential、またはProject Runtime Credential（`execution:change:read`） |
| Evidence還流・結果参照 | `record_execution_evidence` / `get_outcome_execution_summary` | Project Runtime Credential（`execution:evidence:write` / `execution:summary:read`） |
| 公開確認の記録 | `record_publication`（Web API `POST /api/projects/:projectId/publications`） | Project Runtime Credential（`publication:write`） |
| Orchestrator向けの現在状態 | `get_workspace_orchestration_state` | Workspace Runtime Credential（`runtime:state:read`） |

eventの`nextCursor`はページ送り専用で、再開位置には使いません。再開は`resumeCursor`または0から行います。

配送はat-least-onceで、ack再送には同じ`attemptId`を使います。Task受入をOutcome達成として扱わず、Evidenceを評価へ渡します。

Orchestrator（[orchestrator/README.md](orchestrator/README.md)）はWorkspace Runtime Credentialで読む`get_workspace_orchestration_state`の現在状態から起動を判断し（Workspace RoleはWorkspace、managerはTarget Projectを対象に、scopeごとのAgent Credential設定で起動する）、Activity cursorやRuntime eventのcursorをworkflow checkpointにしません。Intent作成時にResearch Requestは自動で作られず、OrchestratorがStrategistを起動してResearchの要否を判断させます。実Agentを起動した運用・Lv6自律運転は未検証です。

## 検証

Managerの専用プレビューは[ブラウザ検証データの準備手順](docs/browser-verification.md)に従い、対象Worktreeのschema・use caseで検証専用DBを作成します。

```bash
COMPASS_DB_PATH=:memory: npm test
npm run typecheck
npm run lint
npm run check:ui
npm run build
```

rootの`test`・`typecheck`・`lint`は各workspaceへ、`build`は`server` workspaceへ委譲します。テストは`server/tests/`（結合・API・MCP・Web UI・認証）、`packages/work/tests/`（Workの規則）、`packages/organization/tests/`（Workspace・Project）、`packages/activity/tests/`（Activity）、`orchestrator/tests/`（起動判断・重複抑止、ServerとのプロセスをまたぐOrchestratorの結合）、`ralph/tests/`（ServerとのプロセスをまたぐRalphの結合）にあり、cwdは各workspaceです。`orchestrator`の`build`は型検査、`ralph`の`build`はshell scriptの構文検査で、`npm run build --workspace orchestrator` / `ralph`で独立して実行します。`lint`はTypeScriptの型チェックと`check:ui`です（`server`の`lint`が`check:ui`を続けて実行し、`npm test`も同じ検査を含みます）。`check:ui`はweb全体のUI構造検査（依存方向、基本部品の利用と操作列のsize契約、SCSSのclassの所有・上書き、Sassの入口と出力の重複）で、検査範囲と機械的に保証しない範囲は[Web UIの構成](docs/web-ui.md)に記します。実HTTPの認証テストはテスト用OIDC providerを使い、実Googleへの接続検証ではありません。fixtureによる閉ループ検証と実Agentの自律運転を区別します。Workspace移行の実ブラウザ・独立起動での受入結果は[実装状況](docs/implementation-status.md#workspace移行の受入検証)に記録しています。
