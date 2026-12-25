// 画面URL・Web API pathの組立て（route契約）。複数Featureが互いの画面へ辿るため共通層に置き、業務判定は置かない。
// テストからも読み込むため、他moduleをimportしない純関数だけを置く。

/** Workspace所有のDirection（Intent・Outcome・Research・Decision・ADR参照・Evaluation）のWeb API。画面のrouteはProject配下のまま。 */
export const workspaceApiPath = (workspaceId: string, suffix = "") => `/api/workspaces/${workspaceId}${suffix}`;

export const intentPath = (projectId: string, intentId?: string, suffix = "") =>
  `/projects/${projectId}/intents${intentId ? `/${intentId}` : ""}${suffix}`;

export const outcomePath = (projectId: string, intentId: string, outcomeId?: string, suffix = "") =>
  `${intentPath(projectId, intentId)}/outcomes${outcomeId ? `/${outcomeId}` : ""}${suffix}`;

export const researchRequestPath = (projectId: string, requestId: string) =>
  `/projects/${projectId}/research/${requestId}`;

/** Project相談の詳細画面。一覧はProject詳細の「判断待ち」view。 */
export const consultationPath = (projectId: string, consultationId: string) => `/projects/${projectId}/consultations/${consultationId}`;

/** 閲覧できるProject・Workspaceを横断した判断待ちの一覧画面。 */
export const consultationInboxPath = "/consultations";

export const taskPath = (projectId: string, taskId: string) => `/projects/${projectId}/tasks/${taskId}`;
export const taskEditPath = (projectId: string, taskId: string) => `${taskPath(projectId, taskId)}/edit`;
export const taskCreatePath = (projectId: string, storyId?: string) =>
  `/projects/${projectId}/tasks/new${storyId ? `?storyId=${encodeURIComponent(storyId)}` : ""}`;
export const storyCreatePath = (projectId: string) => `/projects/${projectId}/stories/new`;
export const storyEditPath = (projectId: string, storyId: string) => `/projects/${projectId}/stories/${storyId}/edit`;

export const workspaceSections = ["overview", "direction", "consultations", "projects", "activity", "agents", "members", "settings"] as const;
export type WorkspaceSection = (typeof workspaceSections)[number];

/** Workspaceの画面のpath。概要はWorkspaceのpathそのもの。 */
export const workspacePath = (workspaceId: string, section: WorkspaceSection = "overview") =>
  `/workspaces/${workspaceId}${section === "overview" ? "" : `/${section}`}`;

/** WorkspaceのMember管理。Humanの所属・招待・Roleを扱い、Projectには置かない。 */
export const workspaceMembersPagePath = (workspaceId: string) => workspacePath(workspaceId, "members");

/** WorkspaceのAgent詳細。一覧はWorkspaceの「Agent管理」。principalIdは`/`や空白を含み得るためURLエンコードする。 */
export const workspaceAgentPath = (workspaceId: string, principalId: string) => `${workspacePath(workspaceId, "agents")}/${encodeURIComponent(principalId)}`;

/** Workspace相談の詳細画面。一覧はWorkspaceの「判断待ち」。 */
export const workspaceConsultationPath = (workspaceId: string, consultationId: string) => `${workspacePath(workspaceId, "consultations")}/${consultationId}`;

/** Workspaceの作成・編集、既存WorkspaceへのProject追加の画面。 */
export const workspaceCreatePath = "/workspaces/new";
export const workspaceEditPath = (workspaceId: string) => `${workspacePath(workspaceId)}/edit`;
export const workspaceProjectCreatePath = (workspaceId: string) => `${workspacePath(workspaceId, "projects")}/new`;

/** Workspaceの方向でのIntent（ビジネス目標）の作成・編集。 */
export const workspaceIntentCreatePath = (workspaceId: string) => `${workspacePath(workspaceId, "direction")}/intents/new`;
export const workspaceIntentEditPath = (workspaceId: string, intentId: string) => `${workspacePath(workspaceId, "direction")}/intents/${intentId}/edit`;

/** Workspaceのビジネス目標（Intent）の詳細。概要の目標カードから開く。 */
export const workspaceIntentPath = (workspaceId: string, intentId: string) => `${workspacePath(workspaceId, "direction")}/intents/${intentId}`;

/** Workspaceの方向のOutcome詳細。Outcomeは所属Intentとともに指す（Web APIのpathと同じ）。 */
export const workspaceOutcomePath = (workspaceId: string, intentId: string, outcomeId: string) =>
  `${workspacePath(workspaceId, "direction")}/intents/${intentId}/outcomes/${outcomeId}`;

/** Workspaceのビジネス目標（Intent）へのOutcomeの追加と、Outcomeの編集。 */
export const workspaceOutcomeCreatePath = (workspaceId: string, intentId: string) =>
  `${workspacePath(workspaceId, "direction")}/intents/${intentId}/outcomes/new`;
export const workspaceOutcomeEditPath = (workspaceId: string, intentId: string, outcomeId: string) =>
  `${workspaceOutcomePath(workspaceId, intentId, outcomeId)}/edit`;

/** WorkspaceのProject一覧。activeは既定のためqueryを付けない。 */
export const workspaceProjectsPath = (workspaceId: string, status: "active" | "archived" = "active") =>
  `${workspacePath(workspaceId, "projects")}${status === "archived" ? "?status=archived" : ""}`;

/** Project詳細のview。`?view=`で表し、再読込・共有・戻るで同じviewへ戻る。 */
export const projectViews = ["overview", "work", "releases", "settings", "direction", "consultations", "records"] as const;
export type ProjectView = (typeof projectViews)[number];

/** メニューでProject名の下に一段下げて並べるview（概要・開発詳細・リリース履歴・設定）。ほかのviewは各画面の導線から開く。 */
export const projectMenuViews = ["overview", "work", "releases", "settings"] as const satisfies readonly ProjectView[];
export type ProjectMenuView = (typeof projectMenuViews)[number];

/** viewのURL。`hash`はview内の要素（Task・Role行など）のid。 */
export const projectViewPath = (projectId: string, view: ProjectView, hash?: string) =>
  `/projects/${projectId}?view=${view}${hash ? `#${hash}` : ""}`;

/** Agent Roleの参照ページ。Role選択中の入力を保持したまま別タブでも開ける。 */
export const workspaceAgentRolesPath = (workspaceId: string, role?: string) => `${workspacePath(workspaceId, "agents")}/help/roles${role ? `#role-${encodeURIComponent(role)}` : ""}`;
