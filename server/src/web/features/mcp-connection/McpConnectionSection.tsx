import { useId, useState } from "react";
import { IconButton, LinkButton, Field, Select, TextArea, TextInput } from "../../components/ui";
import { workspaceAgentRolesPath } from "../../paths";
import { grantRoleLabels, type AgentRole } from "../grant";
import { mcpConnectionExample, mcpConnectionRoles, mcpConnectionUrl, type McpConnectionScope } from "./model";

/** 接続案内だけを提供する。Secretの入力・APIへの送信・永続化は行わない。 */
export const McpConnectionSection = ({ scope, workspaceId, roles: assignedRoles, origin = window.location.origin }: {
  scope: McpConnectionScope; workspaceId: string; origin?: string; roles?: readonly AgentRole[];
}) => {
  const headingId = useId();
  const roles = assignedRoles ?? mcpConnectionRoles(scope.kind);
  const [selectedRole, setSelectedRole] = useState<AgentRole>(roles[0]!);
  const role = roles.find((candidate) => candidate === selectedRole) ?? roles[0]!;
  const [notice, setNotice] = useState<string | null>(null);
  const url = mcpConnectionUrl(origin);
  const example = mcpConnectionExample(origin, role);
  const scopeLabel = scope.kind === "workspace" ? "Workspace" : "Project";
  const copy = async (text: string, label: string) => {
    try { await navigator.clipboard.writeText(text); setNotice(`${label}をコピーしました。`); }
    catch { setNotice("コピーできませんでした。欄内を選択してコピーしてください。"); }
  };
  return <section className="detail-section" id="mcp-connection" aria-labelledby={headingId}>
    <h2 id={headingId}>MCP接続</h2>
    <div className="form-section">
      <Field label="接続URL"><TextInput readOnly value={url} onFocus={(event) => event.target.select()} /></Field>
      <div className="form-actions"><IconButton icon="copy" label="接続URLをコピー" onClick={() => void copy(url, "接続URL")} /></div>
      <Field label={`${scopeLabel} ID`}><TextInput readOnly value={scope.id} onFocus={(event) => event.target.select()} /></Field>
    </div>
    <div className="form-section">
      <Field label="接続するRole"><Select value={role} onChange={(event) => { setSelectedRole(event.target.value as AgentRole); setNotice(null); }}>
        {roles.map((candidate) => <option key={candidate} value={candidate}>{grantRoleLabels[candidate]}</option>)}
      </Select></Field>
      <Field label="JSON設定例" description="設定形式はクライアントにより異なります。urlとheadersの値を使ってください。">
        <TextArea readOnly rows={12} value={example} onFocus={(event) => event.target.select()} spellCheck={false} />
      </Field>
      <div className="form-actions"><IconButton icon="copy" label="設定例をコピー" onClick={() => void copy(example, "設定例")} /></div>
      {notice && <p role="status">{notice}</p>}
    </div>
    <p>選んだRoleのGrantが必要です。WorkspaceとProjectのCredentialは相互に使えません。tokenは共有Repositoryへ保存しないでください。</p>
    <LinkButton variant="secondary" size="md" to={`${workspaceAgentRolesPath(workspaceId)}#mcp-help`}>接続のヘルプ</LinkButton>
  </section>;
};
