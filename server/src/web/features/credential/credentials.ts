// テストからも読み込むため、他moduleをimportしない（型だけを除く）純関数だけを置く。
import type { StatusTone } from "../../statusTone.ts";
/** Agent・Runtime向けCredential（Task 37）。secretは発行・rotationの応答だけに含まれ、一覧には無い。 */
export type CredentialKind = "agent" | "runtime";
export type RuntimeScope =
  | "runtime:event:read"
  | "runtime:event:ack"
  | "execution:change:read"
  | "execution:evidence:write"
  | "execution:summary:read"
  | "runtime:state:read"
  | "agent:run:write"
  | "publication:write";

export type Credential = {
  id: string;
  /** 発行したscope。Workspace CredentialとProject Credentialは互いの操作に使えない。 */
  scope: { kind: "workspace" | "project"; id: string };
  kind: CredentialKind;
  principalId: string;
  scopes: RuntimeScope[];
  prefix: string;
  expiresAt: number;
  revokedAt: number | null;
  lastUsedAt: number | null;
  createdAt: number;
  rotatedFromId: string | null;
};
export type IssuedCredential = { credential: Credential; token: string; previous?: Credential };

export const credentialKindLabels: Record<CredentialKind, string> = { agent: "Agent Credential", runtime: "API Token" };

export const runtimeScopeOptions: { scope: RuntimeScope; label: string }[] = [
  { scope: "runtime:event:read", label: "イベントの取得" },
  { scope: "runtime:event:ack", label: "イベントの処理結果の記録" },
  { scope: "execution:change:read", label: "ExecutionのChange取得" },
  { scope: "execution:evidence:write", label: "Execution Evidenceの還流" },
  { scope: "execution:summary:read", label: "還流済みExecution Summaryの取得" },
  { scope: "runtime:state:read", label: "Orchestrator向け現在状態の取得" },
  { scope: "agent:run:write", label: "Agentの実行観測の記録" },
  { scope: "publication:write", label: "公開確認の記録" },
];
export const allRuntimeScopes = runtimeScopeOptions.map((option) => option.scope);

/** 有効期限の選択肢（serverの許容範囲1〜365日の内側）。既定は90日。 */
export const credentialExpiryOptions = [
  { days: 7, label: "7日" },
  { days: 30, label: "30日" },
  { days: 90, label: "90日" },
  { days: 180, label: "180日" },
  { days: 365, label: "365日" },
] as const;
export const defaultCredentialExpiryDays = 90;

/** rotation後に旧Credentialを併用できる時間の選択肢（server上限は7日）。既定は24時間。 */
export const rotationGraceOptions = [
  { hours: 0, label: "即時に失効" },
  { hours: 1, label: "1時間" },
  { hours: 24, label: "24時間" },
  { hours: 168, label: "7日" },
] as const;
export const defaultRotationGraceHours = 24;

export type CredentialStatus = "active" | "expired" | "revoked";
export const credentialStatus = (credential: Pick<Credential, "expiresAt" | "revokedAt">, now: number): CredentialStatus =>
  credential.revokedAt !== null ? "revoked" : now >= credential.expiresAt ? "expired" : "active";

export const credentialStatusTones: Record<CredentialStatus, StatusTone> = { active: "done", expired: "warning", revoked: "muted" };

export const credentialStatusLabels: Record<CredentialStatus, string> = {
  active: "有効",
  expired: "期限切れ",
  revoked: "取消済み",
};

/** 「設定」viewのCredential sectionのanchor。概要の「次の行動」から辿る。 */
export const credentialSectionId = "agent-credentials";

/** Credentialを発行するscope。Workspace CredentialとProject Credentialは互いの操作に使えない。 */
export type CredentialScope = Credential["scope"];

export const scopeCredentialsPath = (scope: CredentialScope, credentialId?: string) =>
  `/api/${scope.kind === "workspace" ? "workspaces" : "projects"}/${scope.id}/credentials${credentialId ? `/${credentialId}` : ""}`;
export const credentialsPath = (projectId: string, credentialId?: string) =>
  scopeCredentialsPath({ kind: "project", id: projectId }, credentialId);
export const rotateCredentialPath = (scope: CredentialScope, credentialId: string) =>
  `${scopeCredentialsPath(scope, credentialId)}/rotate`;

/**
 * scopeで意味のあるRuntime scope。Workspace Runtimeはeventの取得・ackとOrchestrator向け現在状態、Agentの実行観測の記録（両scope）、Project Runtimeは
 * ExecutionのChange・Evidence還流・Summary・公開確認の記録を使う（Project基準の現在状態は互換のため残る）。
 */
const workspaceRuntimeScopes: readonly RuntimeScope[] = ["runtime:event:read", "runtime:event:ack", "runtime:state:read", "agent:run:write"];
export const runtimeScopeOptionsFor = (kind: CredentialScope["kind"]) =>
  kind === "workspace" ? runtimeScopeOptions.filter((option) => workspaceRuntimeScopes.includes(option.scope)) : runtimeScopeOptions;

const jsonRequest = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/** Agent Credentialにはscopeを送らない（認可はRole Grant）。 */
export const issueCredentialInit = (
  kind: CredentialKind,
  principalId: string,
  scopes: readonly RuntimeScope[],
  expiresInDays: number,
): RequestInit =>
  jsonRequest("POST", kind === "runtime" ? { kind, principalId, scopes, expiresInDays } : { kind, principalId, expiresInDays });

export const rotateCredentialInit = (graceHours: number): RequestInit => jsonRequest("POST", { graceHours });
export const revokeCredentialInit: RequestInit = { method: "DELETE" };
