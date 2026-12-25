# Human認証・Membership・Credentialの現行仕様

## 責務と入口

HumanはGoogle OIDCで認証し、CompassのWeb SessionでWeb UIを操作する。

| 操作主体 | 認可モデル |
| --- | --- |
| Human | Human Membership |
| Agent | Agent Role Grant |
| Runtime | Runtime scope |

これらは別の認可モデルとして扱う。

| 主体 | 資格情報 | 認可 |
| --- | --- | --- |
| Human | Web Session Cookie | Workspace Membership（配下のすべてのProjectに同じRoleを適用。[ADR 0003](adr/0003-workspace-human-membership.md)） |
| Agent | Agent CredentialのBearer | Credentialのscope（Workspace / Project）のRole Grant |
| Runtime | Runtime CredentialのBearer | Credentialのscope（Workspace / Project）と一致する操作対象・Runtime scope |

Google依存はinfrastructureのIdentity Providerに閉じ、applicationは検証済みIdentityを受け取る。Human ActorとAgent Principalを型で区別する。

## 設定

| 環境変数 | 規則 |
| --- | --- |
| `COMPASS_AUTH_MODE` | 既定remote。remote / trusted-local |
| `COMPASS_PUBLIC_ORIGIN` | remoteでは必須。Secure Cookieを使う場合はHTTPS origin |
| `COMPASS_COOKIE_SECURE` | `true` / `false`。認証モードに関係なく既定は`true`。HTTP利用時は`false`を明示 |
| `COMPASS_GOOGLE_CLIENT_ID` / `COMPASS_GOOGLE_CLIENT_SECRET` | remoteで必須 |
| `COMPASS_INITIAL_OWNER_EMAIL` | platform ownerが未作成なら必須 |
| `COMPASS_REGISTRATION_MODE` | closedのみ。既定closed |
| `COMPASS_HOST` | trusted-localではloopbackのみ、既定127.0.0.1 |

trusted-localは`NODE_ENV=production`で起動を拒否する。開発用の`POST /auth/local/login`はemailだけでログインするため、remoteでは公開しない。必要な設定が欠ける場合は起動時に拒否し、secretをエラーへ出さない。

Serverは起動ディレクトリの`.env`を読み込む。`PORT`はその前に確定するためシェルから渡す。テストがserverを子processで起動する場合も起動ディレクトリの影響を受ける。

## 登録・招待

本人識別の正本はprovider・issuer・subject。emailは表示と招待照合に使い、本人の一意識別には使わない。Googleの検証済みemailを要求する。

新規登録は初期owner、または有効な招待の宛先に限定する。初期ownerの作成後は設定emailをowner変更に使わない。platform ownerはMembershipを迂回する権限を持たない。owner不在のWorkspace（MCP・CLI等のActorなしで作られたWorkspace）へのowner Membership補完を、platform ownerのログイン時に行う。配下のProjectは補完したWorkspace Membershipで利用する。

招待はWorkspaceのWeb API（`/api/workspaces/:workspaceId/invitations`）からWorkspaceのownerが発行し、リンクを手渡す。メール送信はしない。受諾すると招待先WorkspaceのMembershipになり、配下のすべてのProjectを招待のRoleで利用する。既に同じWorkspaceのMemberなら`already_member`として受諾せず、Membershipを重複させない。有効期限は既定7日、1時間〜30日。同じ宛先の期限内pending招待の重複発行は409。期限切れpendingの再発行は古い招待を失効させる。招待先emailの検証、Membership作成、招待の受諾は同じtransactionで行う。ProjectがまだないWorkspaceでも招待・参加できる。Projectごとの招待・参加APIは設けない。

Workspace招待の公開契約（いずれもHuman専用、Workspace ownerのみ）:

| API | 結果 |
| --- | --- |
| `POST /api/workspaces/:workspaceId/invitations` | `email`・`role`・任意の`expiresInHours`で発行し、`201 { invitation, invitationUrl }`。リンクは発行直後だけ表示する |
| `GET /api/workspaces/:workspaceId/invitations` | `200 { invitations }`。`workspaceId`・宛先・Role・状態・期限を返し、tokenは返さない |
| `DELETE /api/workspaces/:workspaceId/invitations/:invitationId` | 期限内のpendingだけ取消し、`200 { invitation }`。別WorkspaceのIDは404、取消不可は409 |

受諾は`/invite#<token>`からログインし、`/auth/local/login`（trusted-local）またはOIDC callbackで行う。使用済み・取消済み・他人の招待ではMembershipを作らない。既存Humanの通常ログインは維持し、無効な招待を受諾成功として扱わない。

最後のWorkspace ownerを失うRole変更・除外は`409 LAST_OWNER`。archivedのWorkspaceでは招待の発行・取消・受諾を拒否し、archivedのWorkspaceではMembershipの変更を拒否する。owner不在Workspaceの補完は例外。

## Web Session・Cookie・CSRF・OIDCの契約

Sessionは発行から7日、無操作24時間で失効する。secretの平文は保存せずSHA-256を保存する。logoutと再ログイン時の旧Session失効を行う。

Secure有効時のCookie名は`__Host-compass_session`で、Secure・HttpOnly・SameSite=Lax・Path=/・Domainなし。Secure無効時は`compass_session`を使い、Secure属性を付けない。ログイン試行のCookieも同じ設定に従う。Cookieの発行・参照・削除はこの設定を共通で使い、環境名やリクエストのProtocolから切り替えない。

OIDCはstate / nonce / PKCEを検証し、ログイン試行の期限は10分。callbackは`${COMPASS_PUBLIC_ORIGIN}/auth/google/callback`。ログイン後のreturn先は同一originの相対pathのみ許可する。

Human向けWeb APIの変更操作はSession・一致するOrigin・`X-Compass-CSRF`を要求する。`GET /api/auth/session`がCSRF tokenとSession情報を返す。Session CookieをMCPやRuntime APIへ流用しない。

## 権限表（Human Role）

Role順序はowner > administrator > editor > viewer。Humanの所属とRoleはWorkspace Membershipだけで管理し、Project単位のMembership・Roleの上書きは持たない。Projectの操作は、Serverが対象Projectの所属Workspaceを解決し、そのWorkspace MembershipのRoleを次の権限表と比べる。クライアントが申告したWorkspaceは使わない。

| Project操作 | 最低Role（所属WorkspaceのRole） |
| --- | --- |
| Project作成（専用Workspaceと同時） | ログイン済み。作成者が専用Workspaceのownerになる |
| Project一覧 | 有効なWorkspace Membershipを持つWorkspaceのProjectのみ |
| Project・Execution・Execution Summary・Activity・相談・Grant参照 | viewer |
| Story / Task手動起票・編集、Task介入・Comment、相談への返信 | editor |
| Project更新、Agent Grant、Credential管理、相談の明示決定・取消 | administrator |
| archive | owner |

Human向けのWeb API（作成`POST /api/workspaces`、参照`GET /api/workspaces`・`GET /api/workspaces/:workspaceId`・`GET /api/workspaces/:workspaceId/projects`、更新`PATCH /api/workspaces/:workspaceId`、Project作成`POST /api/workspaces/:workspaceId/projects`、archive`POST /api/workspaces/:workspaceId/archive`）はWeb SessionとWorkspace Membershipによる認可まで接続済み。所属Project一覧ではpurpose・Repository・Resourceを参照でき、Project詳細・Workも同じWorkspace MembershipのRoleで操作する。新しく作ったProjectにも、追加操作なしで同じRoleが適用される。Projectの応答は所属`workspaceId`を含む。Web UIはWorkspace Selector・Shellと、Workspaceの作成・編集・Project追加・archiveの導線を接続し、Selectorは閲覧できるWorkspaceだけを出す。Projectの更新ではMission等を受け取らない。Workspace member管理のWeb API（一覧`GET /api/workspaces/:workspaceId/members`はviewer以上、Role変更`PATCH .../members/:membershipId`・除外`DELETE .../members/:membershipId`はowner）とWeb UIのWorkspace「設定」を接続済み。Role変更・除外は配下のすべてのProjectへの次の操作から反映する。Project単位のMember API・Project設定のMember一覧は無い。参加は招待の受諾とWorkspace作成で成立し、既存Humanを一覧から直接追加する入口は無い（emailでのHuman検索も公開しない）。Workspace管理のMCPは無い。

Intent・Outcome等のDirectionはWorkspace scopeで、参照・変更ともWorkspace Membershipで認可する。Workspace Direction（`/api/workspaces/:workspaceId/intents`配下のIntent・Outcome、Research Request・Direction Decision・ADR参照・Evaluation・Target、Activity）のWeb APIは接続済み。

以下はapplication層のWorkspace権限表で、すべてWeb API・Web UIに接続済み。

| Workspace操作 | 最低Role |
| --- | --- |
| Workspace作成 | ログイン済み。作成者がownerになる |
| Workspace一覧 | 有効なWorkspace Membershipを持つWorkspaceのみ |
| Workspace・所属Project一覧・Direction・Activity参照 | viewer |
| Member・Workspace Grant参照 | viewer |
| Direction（Intent・Outcome）変更 | editor |
| Workspace Direction Role Grantの付与・取消、Workspace scopeのAgent / Runtime Credential管理 | administrator |
| Mission等の更新、既存WorkspaceへのProject作成 | administrator |
| archive、MemberのRole変更・除外 | owner |

## 認可の順序と応答

Sessionなしは401。未所属・取消済みMembership・別WorkspaceのProject・存在しないProject / Workspaceは404で区別しない。MembershipのRole不足は403。その後に入力・対象・archive・業務状態を検査する。

Membershipはrequestごとに読み、除外・Role変更を同じSessionの次の操作へ反映する。Projectに保存済みのRoleやUIの保持する`myRole`で権限を維持できない。UIの表示制御に加えてserverが拒否を強制する。権限表の実装は [HumanAuth.ts](../packages/access/src/domain/HumanAuth.ts) にある。

## Agent・Runtime Credential

画面では外部接続用のRuntime Credentialを「API Token」と表示し、Workspaceの「設定」で管理する。発行フォームは対象（Workspace／Project）・Token名・許可する操作・有効期限を持ち、同じToken名ごとにイベント処理結果を記録する。発行済み一覧は対象の選択から独立し、各Tokenに発行先を併記する。HTTP API・MCPで同じtokenを使い、内部の種別・形式・認可規則は以下に従う。Agent CredentialはAgent詳細で管理する。

形式は`cmp_agent.<id>.<secret>` / `cmp_runtime.<id>.<secret>`。secretは256bit乱数で、DBはSHA-256だけを保持する。発行・rotation時に一度だけtokenを返す。期限切れ・取消・不正値は認証を拒否する。

Credentialはscope（`{ kind: workspace | project, id }`）を明示して発行し、応答・一覧は`scope`を返す。発行・rotation・取消・一覧はProject Credentialが`/api/projects/:projectId/credentials`（所属WorkspaceのMembershipのadministrator以上）、Workspace Credentialが`/api/workspaces/:workspaceId/credentials`（Workspace Membershipのadministrator以上）で行う。Human Membershipは管理権限だけで、Agent CredentialのscopeはWorkspaceとProjectの間で継承しない。別scopeのCredential IDは404。archivedのscopeでは発行・rotationを拒否し、取消はできる。

Runtime scopeは`runtime:event:read` / `runtime:event:ack` / `execution:change:read` / `execution:evidence:write` / `execution:summary:read` / `runtime:state:read` / `agent:run:write` / `publication:write`。`agent:run:write`は同じWorkspaceまたはProjectで、指定PrincipalのRole Grantを持つ実行の観測だけをMCP `record_agent_run`へ記録する（[実行観測](agent-run-observation.md)）。`RuntimeAuthorizationService`はCredentialのscopeと操作対象のscope（`requireScope`はProject、`requireWorkspaceScope`はWorkspace）の一致とRuntime scopeを検査し、WorkspaceとProjectの間で継承しない。Agent Grantとは混同しない。Project Runtime CredentialはExecution change・Evidence・Summaryと公開確認の記録（`publication:write`）に、Workspace Runtime CredentialはRuntime event（`fetch_runtime_events` / `ack_runtime_event`・`/api/workspaces/:workspaceId/runtime-events`）と`get_workspace_orchestration_state`に使い、OrchestratorはWorkspace Runtime CredentialでWorkspaceの状態を読む。

Agent CredentialのPrincipalは1つのscopeに束縛する。別scope（別Workspace・別Project、WorkspaceとProjectの違いを含む）を次のとおり検査し、違反は409 `PRINCIPAL_BOUND_ELSEWHERE`とする。Agent Credentialの発行は、別scopeのRole Grantまたは有効なAgent Credentialを持つPrincipalを拒否する。Project / Workspace Grantの付与は、別scopeの有効なAgent Credentialに束縛されたPrincipalだけを拒否し、別scopeのGrantだけを持つPrincipalへの付与は拒否しない。Workspace Agent CredentialはWorkspace Direction Role（`RoleScopeAuthorizationService`）だけで認可され、所属ProjectのWork・Runtimeには使えない。Workspace Direction tool・Workspace Role ContextはMCPで接続済みで、Workspace Grantの付与・取消はHuman向けWeb API・Web UIだけで行う。Workspace Agent Credentialによる実Agent運転は未検証（結合テストの起動先はfixture）。

trusted-localではAgent名のBearerも許可するが、`cmp_`形式は常にCredentialとして検証する。remoteではAgent名の自己申告を許可しない。

## MCPの認証・認可適用表（remote mode）

| tool分類 | 契約 |
| --- | --- |
| Project作成・更新、Intent放棄 | Human管理操作のため登録しない。HumanはWeb UIを使用 |
| `create_intent` / `update_intent` | 登録する。対象WorkspaceのWorkspace Agent CredentialとStrategist Grant（`RoleScopeAuthorizationService`）を要求し、`X-Compass-Active-Role`指定時は`strategist`に限る。Project Grant・別WorkspaceのGrant・他のDirection Roleは`FORBIDDEN`。操作者はStrategist（Agent）として記録し、Humanの操作として扱わない。項目・入力規則はWeb UIと共通（[Intentの現行仕様](step-2-intent-design.md)） |
| Direction参照 | Agent Credentialと対象WorkspaceのDirection Role Grant（`RoleScopeAuthorizationService`）を要求。Project Grantでは参照できない |
| Project一覧 | Grantのあるactive Projectだけを返す |
| `get_role_instructions` | 機密を含まない静的文書。認証不要 |
| Role専用tool | 対象scope（Workspace / Project）の必要なAgent Grantを検査し、scope間で継承しない |
| Runtime用tool | Runtime Credentialのscopeがtoolの対象scopeと一致し、必要なRuntime scopeを持つことを検査。`fetch_runtime_events`・`ack_runtime_event`・`get_workspace_orchestration_state`はWorkspace Runtime Credential、`list_changes`・`record_execution_evidence`・`get_outcome_execution_summary`はProject Runtime Credentialを要求し、他scopeのCredentialは拒否する |

新規Project GrantはWeb API・CLIとも`manager` / `worker` / `reviewer`とtrusted-local用`runtime`に限る。Direction Roleの指定は400 `VALIDATION_ERROR`（CLIは終了コード1）。Web UIの割当フォームはExecutionの3Roleだけを表示する。取消は旧Roleの保存済みGrantも対象とする。Workspace GrantはDirection Role（`strategist` / `researcher` / `evaluator`）だけを`/api/workspaces/:workspaceId/grants`（一覧はWorkspace Membershipのviewer以上、付与・取消はadministrator以上）で管理し、Workspace Credentialは`/api/workspaces/:workspaceId/credentials`で管理する。どちらもWeb UIのWorkspace「Agent管理」に接続済みで、MCPには公開しない。archivedのWorkspaceではGrantの付与・取消を409で拒否する。

CLIのGrant操作はローカル保守・自動検証用。通常のHuman操作の代替としない。

## 保存と検証

Human関連tableは`human_user` / `human_identity` / `web_session` / `auth_login_attempt` / `workspace_membership` / `workspace_invitation`。Project単位のMembership tableは無い（旧定義の開発DBは再作成する）。Credentialは`access_credential`（`scope_kind`と、scopeに対応する`workspace_id`または`project_id`だけを持つCHECK・FK）。旧定義（`project_id`必須）の開発DBは再作成する。ログイン・招待・権限変更の整合性はtransactionで保つ。

[humanAuthHttpIntegration.test.ts](../server/tests/humanAuthHttpIntegration.test.ts) はテスト用OIDC providerと実HTTP serverを使用する。実Google接続の検証とは区別する。既存テストのSession fixtureはテスト内に限定する。
