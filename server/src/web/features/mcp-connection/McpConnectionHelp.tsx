import { useState } from "react";
import { Field, Select } from "../../components/ui";
import { grantRoleLabels, type AgentRole } from "../grant";
import { mcpConnectionCheck, mcpConnectionRoles } from "./model";

/** Agentの接続手順と、Roleごとの接続確認例。Secretは扱わない。 */
export const McpConnectionHelp = () => {
  const roles = [...mcpConnectionRoles("workspace"), ...mcpConnectionRoles("project")];
  const [role, setRole] = useState<AgentRole>(roles[0]);
  const kind = mcpConnectionRoles("workspace").includes(role) ? "workspace" : "project";
  return <section className="detail-section" id="mcp-help">
    <h2>MCP接続</h2>
    <h3>接続手順</h3>
    <p>HTTPのBearerヘッダーを設定できるMCPクライアントから、Agent Credentialを使って接続します。</p>
    <ol>
      <li>Agent管理で、担当するWorkspaceまたはProjectのRoleをAgentに割り当ててください。</li>
      <li>Agent詳細でCredentialを発行してください。発行する権限がない場合は、Workspaceのadministrator以上のMemberに依頼してください。</li>
      <li>Agent詳細のMCP接続から設定例をコピーし、クライアントに設定してください。<code>&lt;AGENT_CREDENTIAL&gt;</code>は発行したtokenに置き換えてください。</li>
    </ol>
    <h3>接続を確認する</h3>
    <p>接続後、Agentに次のToolと引数でRole Contextの取得を依頼してください。IDはAgent詳細のMCP接続に表示されている値に置き換えてください。</p>
    <Field label="接続するRole"><Select value={role} onChange={(event) => setRole(event.target.value as AgentRole)}>{roles.map((item) => <option key={item} value={item}>{grantRoleLabels[item]}</option>)}</Select></Field>
    <pre className="pre-wrap"><code>{mcpConnectionCheck({ kind, id: kind === "workspace" ? "<WORKSPACE_ID>" : "<PROJECT_ID>" }, role)}</code></pre>
  </section>;
};
