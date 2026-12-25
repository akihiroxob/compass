import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { LinkButton } from "../../components/ui";
import { workspaceAgentRolesPath, workspacePath } from "../../paths";
import { McpConnectionHelp } from "../mcp-connection";
import { executionObservationNote } from "./AgentExecution";
import { classifyError, loadFailureMessage, request } from "../../api";
import { ErrorState, Loading } from "../../components/StateCard";
import { statusBadgeClass } from "../../statusTone";
import { agentRoleDescriptions, grantRoleLabels, type AgentRole } from "../grant";
import { agentRolePath, projectAgentRoles, workspaceAgentRoles, type AgentRoleDefinition } from "./agents";

/** Role DefinitionとSkillのmetadata。開いたときだけ取得する（Progressive Disclosure）。 */
const RoleDefinitionDetails = ({ role }: { role: AgentRole }) => {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<{ definition: AgentRoleDefinition | null; error: string | null } | null>(null);
  useEffect(() => {
    if (!open || state?.definition) return;
    let current = true;
    setState(null);
    request<AgentRoleDefinition>(agentRolePath(role))
      .then((definition) => { if (current) setState({ definition, error: null }); })
      .catch((reason: unknown) => { if (current) setState({ definition: null, error: loadFailureMessage(classifyError(reason), "Role Definitionが見つかりません。") }); });
    return () => { current = false; };
  }, [open, role]);
  const definition = state?.definition;
  return (
    <details className="role-definition" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Role定義とSkill</summary>
      {state?.error ? <ErrorState message={`Role定義の読み込みに失敗しました: ${state.error}`} /> : !definition ? (open ? <Loading /> : null) : (
        <>
          <p className="role-definition-source">
            <code>{definition.role.path}</code>
            {definition.source.revision ? <> · デプロイ版 <code>{definition.source.revision.slice(0, 12)}</code></> : " · デプロイ版は未設定"}
          </p>
          <h4>このRoleが参照するSkill</h4>
          {definition.skills.length ? (
            <ul className="role-skills">
              {definition.skills.map((skill) => (
                <li key={skill.name}>
                  <div><strong>{skill.name}</strong> <small>v{skill.version}</small>{skill.status !== "active" && <> <span className={statusBadgeClass("muted")}>{skill.status}</span></>}</div>
                  <p>{skill.description}</p>
                  <small><code>{skill.path}</code>{skill.requiredKnowledge.length > 0 && ` · Knowledge ${skill.requiredKnowledge.length}件`}</small>
                </li>
              ))}
            </ul>
          ) : <p className="unset">Role定義からSkillを参照していません。</p>}
          <p className="section-note">Skillは手順で、権限はGrantで決まります。Skillの本文はAgentがMCPの <code>get_skill_context</code> で必要時に取得します。</p>
          <details className="role-definition-body">
            <summary>Role定義の本文</summary>
            <p className="pre-wrap">{definition.role.content.trim()}</p>
          </details>
        </>
      )}
    </details>
  );
};

/** Roleの責務とRole定義への導線。 */
const RoleList = ({ roles }: { roles: readonly AgentRole[] }) => (
  <ul className="agent-role-cards">
    {roles.map((role) => (
      <li key={role} id={`role-${role}`}>
        <div className="agent-role-card-head"><strong>{grantRoleLabels[role]}</strong><span>{agentRoleDescriptions[role]}</span></div>
        <RoleDefinitionDetails role={role} />
      </li>
    ))}
  </ul>
);

/**
 * Roleの責務とRole定義・Skill。WorkspaceのDirection RoleとProjectのExecution Roleを分けて出す。割当（Grant）は各Agentの詳細で扱う。
 */
export const AgentRoleSection = () => (
  <section className="detail-section" aria-labelledby="agent-roles-heading">
    <h2 id="agent-roles-heading">Roleの責務と定義</h2>
    <p className="section-note">Skillは手順で、権限はGrant（Roleの割当）で決まります。Workspace RoleとProject Roleは互いに継承しません。</p>
    <h3>Workspace Role <span className={statusBadgeClass("muted")}>Workspace</span></h3>
    <RoleList roles={workspaceAgentRoles} />
    <h3>Project Role <span className={statusBadgeClass("muted")}>Project</span></h3>
    <RoleList roles={projectAgentRoles} />
  </section>
);

/** 一覧・詳細・Role選択から同じ参照ページを開く。 */
export const AgentRoleHelpLink = ({ workspaceId, role, newTab = false }: { workspaceId: string; role?: AgentRole; newTab?: boolean }) => (
  <LinkButton variant="secondary" size="md" to={workspaceAgentRolesPath(workspaceId, role)} target={newTab ? "_blank" : undefined} rel={newTab ? "noopener" : undefined}>Agentヘルプ{newTab ? "（別タブ）" : ""}</LinkButton>
);

/** Agentの操作画面から分離した参照ページ。定義とSkillは必要なRoleだけ開いて取得する。 */
export const AgentRoleHelp = ({ workspaceId }: { workspaceId: string }) => {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
  return <>
    <p><Link to={workspacePath(workspaceId, "agents")}>Agent一覧へ戻る</Link></p>
    <McpConnectionHelp />
    <AgentRoleSection />
    <section className="detail-section" aria-label="Agent管理の用語">
      <h2>Agent管理の用語</h2>
      <dl className="agent-facts">
        <div><dt>Role</dt><dd>Agentが担当する責務です。</dd></div>
        <div><dt>Grant</dt><dd>WorkspaceまたはProjectで、AgentにRoleを割り当てたものです。割当・取消ではAgentは起動・停止しません。</dd></div>
        <div><dt>Credential</dt><dd>AgentがCompassへ接続するための資格です。登録後にAgent詳細から発行します。</dd></div>
        <div><dt>Claim</dt><dd>Agentが保持している、Taskの期限付きの作業権です。</dd></div>
      </dl>
      <h3>実行状況の見方</h3>
      <p>{executionObservationNote}</p>
    </section>
  </>;
};
