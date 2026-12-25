import { useEffect, useState } from "react";
import { classifyError, loadFailureMessage, request, settle } from "../../api";
import { ErrorState, Loading } from "../../components/StateCard";
import { workspaceApiPath } from "../../paths";
import { ApiTokenForm, type ApiTokenTarget } from "./ApiTokenForm";
import { CredentialRow, IssuedToken } from "./CredentialSection";
import { scopeCredentialsPath, type Credential, type IssuedCredential } from "./credentials";

type TokenProject = { id: string; name: string; status: "active" | "archived" };
type TokenGroup = { target: ApiTokenTarget; credentials: Credential[] | null; error: string | null };

/** 一覧は発行先の選択と切り離し、Workspaceと全ProjectのAPI Tokenをまとめる。 */
export const ApiTokenSettings = ({ workspace }: { workspace: { id: string; name: string; status: "active" | "archived" } }) => {
  const [data, setData] = useState<{ targets: ApiTokenTarget[]; groups: TokenGroup[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [rotated, setRotated] = useState<IssuedCredential | null>(null);
  const reload = () => setRevision((value) => value + 1);
  useEffect(() => {
    let current = true;
    setError(null);
    Promise.all((["active", "archived"] as const).map((status) =>
      request<{ projects: TokenProject[] }>(workspaceApiPath(workspace.id, `/projects${status === "archived" ? "?status=archived" : ""}`)),
    )).then(async (pages) => {
      const targets: ApiTokenTarget[] = [
        { kind: "workspace", id: workspace.id, name: workspace.name, archived: workspace.status === "archived" },
        ...pages.flatMap((page) => page.projects).map((project) => ({ kind: "project" as const, id: project.id, name: project.name, archived: project.status === "archived" })),
      ];
      const groups = await Promise.all(targets.map(async (target): Promise<TokenGroup> => {
        const part = await settle(request<{ credentials: Credential[] }>(scopeCredentialsPath(target)), "Tokenを閲覧できません。");
        return { target, credentials: part.ok ? part.value.credentials.filter((item) => item.kind === "runtime") : null, error: part.ok ? null : part.error };
      }));
      if (current) setData({ targets, groups });
    }).catch((reason: unknown) => { if (current) setError(loadFailureMessage(classifyError(reason), "Projectを閲覧できません。")); });
    return () => { current = false; };
  }, [workspace.id, workspace.name, workspace.status, revision]);
  const tokens = data?.groups.flatMap(({ target, credentials }) => (credentials ?? []).map((credential) => ({ target, credential }))) ?? [];
  const failures = data?.groups.filter((group) => group.error !== null) ?? [];
  return <section className="detail-section" aria-labelledby="api-tokens-heading" id="api-tokens">
    <h2 id="api-tokens-heading">API Token</h2>
    <p className="section-note">OrchestratorやCIなどの外部プログラムが、HTTP API・MCPへ接続するためのAPI Tokenを管理します。AgentのCredentialはAgent詳細で発行します。</p>

    {error ? <ErrorState message={error} /> : !data ? <Loading /> : <>
      <h3>発行済みのAPI Token</h3>
      {failures.map(({ target, error }) => <ErrorState key={`${target.kind}/${target.id}`} message={`${target.name}のAPI Tokenを取得できません: ${error}`} />)}
      {tokens.length > 0 ? <ul className="grant-list">
        {tokens.map(({ target, credential }) => <CredentialRow key={credential.id} scope={target} credential={credential} title={`${credential.principalId} · ${target.kind === "workspace" ? "Workspace" : "Project"} · ${target.name}${target.archived ? "（アーカイブ済み）" : ""}`} readOnly={workspace.status === "archived" || target.archived} onChanged={reload} onRotated={(issued) => { setRotated(issued); reload(); }} />)}
      </ul> : <p className="unset">{failures.length ? "読み込めた範囲にAPI Tokenはありません。" : "API Tokenはありません。"}</p>}
      {rotated && <IssuedToken issued={rotated} onDismiss={() => setRotated(null)} />}
      {workspace.status === "active" && <ApiTokenForm targets={data.targets} onIssued={reload} />}
    </>}
  </section>;
};
