import { useEffect, useState, type ReactNode } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { classifyError, loadFailureMessage, request, settle } from "../../api";
import { ReasonPanel, useReasonAction } from "../../components/ReasonPanel";
import { ErrorState, Loading, StateCard } from "../../components/StateCard";
import { Button, LinkButton } from "../../components/ui";
import { projectViewPath, workspaceApiPath, workspaceCreatePath, workspaceEditPath, workspacePath, workspaceProjectCreatePath, workspaceProjectsPath, type WorkspaceSection } from "../../paths";
import { canOperateWorkspace, workspaceDirectionAccess } from "../access";
import { WorkspaceActivityStream } from "../activity";
import { AgentRoleHelp, WorkspaceAgentDetail, WorkspaceAgentList } from "../agent";
import { WorkspaceWaitingList } from "../consultation";
import { ApiTokenSettings } from "../credential";
import { useSession } from "../auth";
import { loadOutcomeDetail } from "../direction";
import { humanRoleLabels, RoleHelpButton, WorkspaceInvitationSection, WorkspaceMembershipSection, type HumanRole } from "../member";
import { archiveInit, describeArchiveFailure, parseListStatus, ProjectListSwitch, summarizeReason, validateArchiveReason, type ProjectStatus } from "../project";
import { useWorkspaceNavigation } from "./WorkspaceContext";
import { WorkspaceOutcomeDetail } from "./WorkspaceDirection";
import { OutcomeOverviewList } from "../outcome";
import { WorkspaceIntentContent } from "./WorkspaceIntentPage";
import { WorkspaceList } from "./WorkspaceList";
import { WorkspaceOverview } from "./WorkspaceOverview";
import { workspaceSectionLabels, type Workspace, type WorkspaceProject } from "./workspace";
import { loadProjects } from "./workspaceProjects";

/** 読込の状態。`key`は取得対象（URLのID・status）で、入力が変わった最初のrenderから前の結果を出さない。 */
type Loaded<T> = { key: string; value: T | null; error: string | null };

const useLoad = <T,>(key: string, load: () => Promise<T>, notFound: string): { value: T | null; error: string | null } => {
  const [state, setState] = useState<Loaded<T> | null>(null);
  useEffect(() => {
    let active = true;
    load()
      .then((value) => { if (active) setState({ key, value, error: null }); })
      .catch((reason: unknown) => { if (active) setState({ key, value: null, error: loadFailureMessage(classifyError(reason), notFound) }); });
    return () => { active = false; };
  }, [key]);
  return state?.key === key ? state : { value: null, error: null };
};

const workspaceNotFound = "Workspaceが見つからないか、このWorkspaceを閲覧する権限がありません。WorkspaceのownerにMembershipの追加を依頼してください。";

/** ホーム（`/`）。参加しているWorkspaceを比べて、見る対象を選ぶ一覧（Missionの下のVision・問題・対応待ち）。 */
export const WorkspaceHomePage = () => <WorkspaceList />;

/**
 * Workspaceの画面の共通枠。URLのWorkspaceをWorkspace Membershipで取得し、閲覧できなければ一覧に無いWorkspaceと同じく
 * 理由だけを出す（未所属・不在はserverが区別せず404）。見出しにWorkspace名・項目・状態・自分のRoleを出す。
 */
const WorkspaceFrame = ({ section, title, children }: { section: WorkspaceSection; title?: string | null; children: (workspace: Workspace, myRole: HumanRole, reload: () => void) => ReactNode }) => {
  const { workspaceId = "" } = useParams();
  // archive等で状態が変わった後に取り直す。再取得中は読み込み中を出し、古い状態の操作を残さない。
  const [revision, setRevision] = useState(0);
  const { value, error } = useLoad(`${workspaceId}#${revision}`, () => request<{ workspace: Workspace; myRole: HumanRole }>(workspaceApiPath(workspaceId)), workspaceNotFound);
  return (
    <main>
      {error ? <ErrorState message={error} /> : !value ? <Loading /> : (
        <>
          {title !== null && (
            <div className="detail-hero project-hero">
              <h1>{title ?? (section === "overview" ? value.workspace.name : workspaceSectionLabels[section])}</h1>
              {section === "overview" && title === undefined && (
                <>
                  <p className="lede workspace-mission">{value.workspace.mission}</p>
                  <p className="workspace-vision">{value.workspace.vision ?? <span className="unset">Visionは未設定です。</span>}</p>
                </>
              )}
              {value.workspace.status === "archived" && <p><span className="status-badge muted">アーカイブ済み</span></p>}
            </div>
          )}
          {value.workspace.status === "archived" && (
            <section className="detail-section archive-notice" aria-labelledby="workspace-archive-heading">
              <h2 id="workspace-archive-heading">このWorkspaceはアーカイブされています</h2>
              <p className="section-note">参照のみできます。Workspaceの編集、Directionの変更、Projectの追加はできません。</p>
              <dl className="intent-facts"><dt>アーカイブの理由</dt><dd>{value.workspace.archiveReason ?? <span className="unset">理由は記録されていません</span>}</dd></dl>
            </section>
          )}
          <div className="view-panel">{children(value.workspace, value.myRole, () => setRevision((current) => current + 1))}</div>
        </>
      )}
    </main>
  );
};

const TextList = ({ title, values }: { title: string; values: string[] }) => (
  <section className="detail-section"><h2>{title}</h2>{values.length ? <ul>{values.map((value, index) => <li key={`${index}-${value}`}>{value}</li>)}</ul> : <p className="unset">未設定</p>}</section>
);

const useWorkspaceProjects = (workspaceId: string, status: ProjectStatus) =>
  useLoad(
    `${workspaceId}/${status}`,
    () =>
      request<{ projects: WorkspaceProject[] }>(workspaceApiPath(workspaceId, `/projects${status === "archived" ? "?status=archived" : ""}`))
        .then(({ projects }) => projects),
    workspaceNotFound,
  );

/**
 * Workspaceの管理（編集はadministrator以上、archiveはowner）。Workspace Membershipの`myRole`で導線を出す。
 * archiveすると一覧（Selector）から外れ、Directionの変更とProjectの追加ができなくなる。所属Projectのarchiveはしない。
 */
const ManageSection = ({ workspace, myRole, reload }: { workspace: Workspace; myRole: HumanRole; reload: () => void }) => {
  const navigation = useWorkspaceNavigation();
  const canUpdate = canOperateWorkspace(myRole, "workspace.update");
  const canArchive = canOperateWorkspace(myRole, "workspace.archive");
  const archive = useReasonAction(async (reason) => {
    const invalid = validateArchiveReason(reason);
    if (invalid) throw new Error(invalid);
    const sync = () => { navigation?.refreshWorkspace(workspace.id); reload(); };
    try {
      await request<{ workspace: Workspace }>(workspaceApiPath(workspace.id, "/archive"), archiveInit(reason));
      sync();
    } catch (failure) {
      // 他の操作で既にアーカイブされていた場合は、表示を最新（アーカイブ済み）へ揃えてから失敗を表示する。
      if (classifyError(failure).kind === "project_archived") sync();
      throw failure;
    }
  }, (classified) => (classified.kind === "not_found" ? workspaceNotFound : describeArchiveFailure(classified)));
  if (workspace.status === "archived" || !(canUpdate || canArchive)) return null;
  return (
    <section className="detail-section" aria-labelledby="workspace-manage-heading">
      <h2 id="workspace-manage-heading">Workspaceの管理</h2>
      <p className="section-note">名前・Mission・Vision・Principles・Constraintsの編集と、Workspaceのアーカイブです。</p>
      <div className="action-row">
        {canUpdate && <LinkButton to={workspaceEditPath(workspace.id)}>Workspaceを編集</LinkButton>}
        {canArchive && <Button variant="secondary" tone="danger" aria-expanded={archive.confirming} onClick={archive.open}>アーカイブ</Button>}
      </div>
      {canArchive && archive.confirming && <ReasonPanel action={archive} title="このWorkspaceをアーカイブしますか？" description="アーカイブすると、Workspaceの編集、Intent・Outcome等のDirectionの変更、Projectの追加ができなくなり、Workspaceの一覧から外れます。内容と履歴は参照できます。所属Projectはアーカイブされません。" label="アーカイブの理由" required confirmLabel="アーカイブする" pendingLabel="アーカイブ中..." />}
    </section>
  );
};

/** 概要。戦略値と、現状の概要・ビジネス目標・プロダクト・対応待ちをまとめる。 */
const OverviewContent = ({ workspace, myRole }: { workspace: Workspace; myRole: HumanRole }) => <>
  <WorkspaceOverview workspace={workspace} myRole={myRole} />
  <TextList title="判断の原則" values={workspace.principles} />
  <TextList title="制約" values={workspace.constraints} />
</>;

/** Outcome一覧。絞り込み用の目標名とProject名だけを取得し、目標別の詳細や評価を先読みしない。 */
const DirectionContent = ({ workspace }: { workspace: Workspace }) => {
  const { value, error } = useLoad(workspace.id, () => Promise.all([
    request<{ intents: { id: string; title: string }[] }>(workspaceApiPath(workspace.id, "/intents")),
    settle(loadProjects(workspace.id), workspaceNotFound),
  ]), workspaceNotFound);
  if (error) return <ErrorState message={`Outcome一覧の読み込みに失敗しました: ${error}`} />;
  return !value ? <Loading /> : <OutcomeOverviewList workspaceId={workspace.id} intents={value[0].intents} projects={value[1]} />;
};

const outcomeNotFound = "Outcomeが見つからないか、このWorkspaceを閲覧する権限がありません。";

/** WorkspaceのOutcome詳細。Outcome・Target別の還流・Evaluationと、Target ProjectのStory・Taskを同じWorkspace Membershipで読む。 */
const OutcomeContent = ({ workspace, myRole }: { workspace: Workspace; myRole: HumanRole }) => {
  const { intentId = "", outcomeId = "" } = useParams();
  const { value, error } = useLoad(`${workspace.id}/${intentId}/${outcomeId}`, () => Promise.all([loadOutcomeDetail(workspace.id, intentId, outcomeId, outcomeNotFound), settle(loadProjects(workspace.id), workspaceNotFound)]), outcomeNotFound);
  if (error) return <><Link to={workspacePath(workspace.id, "direction")} className="back-link">← Outcome一覧</Link><ErrorState message={error} /></>;
  return !value ? <Loading /> : <WorkspaceOutcomeDetail workspaceId={workspace.id} data={value[0]} projects={value[1]} canEdit={workspaceDirectionAccess(workspace, myRole) === "allowed"} />;
};

/** WorkspaceのProject一覧。Workspace Memberは配下のすべてのProjectを同じRoleで開ける（ADR 0003）。 */
const ProjectsContent = ({ workspace, myRole }: { workspace: Workspace; myRole: HumanRole }) => {
  const status = parseListStatus(useSearchParams()[0].get("status"));
  const { value, error } = useWorkspaceProjects(workspace.id, status);
  // Projectの追加はWorkspace Membershipのadministrator以上で、archivedのWorkspaceには追加できない。
  const canCreate = workspace.status === "active" && canOperateWorkspace(myRole, "project.create");
  return (
    <>
      <div className="list-toolbar">
        <ProjectListSwitch status={status} size="sm" pathOf={(next) => workspaceProjectsPath(workspace.id, next)} />
        {canCreate && <LinkButton to={workspaceProjectCreatePath(workspace.id)} size="sm">Projectを追加</LinkButton>}
      </div>
      {error ? <ErrorState message={`Projectの読み込みに失敗しました: ${error}`} /> : !value ? <Loading /> : value.length === 0 ? (
        <StateCard>{status === "archived" ? <p>アーカイブ済みのProjectはありません。</p> : workspace.status === "archived" ? <p>このWorkspaceにactiveなProjectはありません。アーカイブ済みのWorkspaceにはProjectを追加できません。</p> : canCreate ? <><p>このWorkspaceにactiveなProjectはまだありません。Missionを実現する実行の単位としてProjectを追加します。</p><Link to={workspaceProjectCreatePath(workspace.id)} className="text-link">Projectを追加 →</Link></> : <p>このWorkspaceにactiveなProjectはありません。WorkspaceへのProjectの追加はWorkspaceのadministratorが行います。</p>}</StateCard>
      ) : (
        <section className="project-grid" aria-label={`${value.length}件のProject`}>
          {value.map((project) => (
            <Link className="project-card" to={`/projects/${project.id}`} key={project.id}><p className="card-label">Project</p><h2>{project.name}</h2>{project.description && <p>{project.description}</p>}{project.status === "archived" && <div className="mission-preview archive-preview"><span>アーカイブの理由</span>{summarizeReason(project.archiveReason)}</div>}<time>{new Date(project.updatedAt).toLocaleDateString("ja-JP")} 更新</time></Link>
          ))}
        </section>
      )}
    </>
  );
};

/**
 * Workspaceの記録の対象Projectと`project_resource`参照の表示先。Workspaceの所属Project（archivedを含む）で、Workspace Membershipで読める。
 * 取得できなければnull（Project名・参照はIDだけを出す）。
 */
const useWorkspaceActivityTargets = (workspaceId: string) => {
  const { value, error } = useLoad(
    `${workspaceId}/activity-targets`,
    () => loadProjects(workspaceId).then((items) => items.map(({ project }) => project)),
    workspaceNotFound,
  );
  if (error) return { ready: true, projects: null, resources: null };
  return {
    ready: value !== null,
    projects: value?.map((project) => ({ id: project.id, name: project.name, archived: project.status === "archived" })) ?? null,
    resources: value?.flatMap((project) => [...project.repositories, ...project.resources]) ?? null,
  };
};

/** 記録。Workspace共通と所属全Projectの業務Activityを横断して検索・絞り込み・詳細まで辿る。 */
const ActivityContent = ({ workspace }: { workspace: Workspace }) => {
  const { ready, projects, resources } = useWorkspaceActivityTargets(workspace.id);
  return ready ? <WorkspaceActivityStream workspaceId={workspace.id} projects={projects} resources={resources} /> : <Loading />;
};

/** Workspaceの基本情報・方針・ライフサイクルと、外部接続用API Tokenを扱う。 */
const SettingsContent = ({ workspace, myRole, reload }: { workspace: Workspace; myRole: HumanRole; reload: () => void }) => {
  return (
    <>
      <section className="detail-section" aria-labelledby="workspace-basics-heading">
        <h2 id="workspace-basics-heading">基本情報・方針</h2>
        <dl className="intent-facts">
          <dt>Workspace名</dt><dd>{workspace.name}</dd>
          <dt>Mission</dt><dd>{workspace.mission}</dd>
          <dt>Vision</dt><dd>{workspace.vision || <span className="unset">未設定</span>}</dd>
        </dl>
      </section>
      <TextList title="判断の原則" values={workspace.principles} />
      <TextList title="制約" values={workspace.constraints} />
      <ManageSection workspace={workspace} myRole={myRole} reload={reload} />
      {canOperateWorkspace(myRole, "credential.manage") && <ApiTokenSettings key={workspace.id} workspace={workspace} />}
    </>
  );
};

export const WorkspaceOverviewPage = () => <WorkspaceFrame section="overview">{(workspace, myRole) => <OverviewContent workspace={workspace} myRole={myRole} />}</WorkspaceFrame>;
export const WorkspaceIntentPage = () => <WorkspaceFrame section="overview" title={null}>{(workspace, myRole) => <WorkspaceIntentContent workspace={workspace} canEdit={workspaceDirectionAccess(workspace, myRole) === "allowed"} />}</WorkspaceFrame>;
export const WorkspaceDirectionPage = () => <WorkspaceFrame section="direction">{(workspace) => <DirectionContent workspace={workspace} />}</WorkspaceFrame>;
export const WorkspaceOutcomePage = () => <WorkspaceFrame section="direction">{(workspace, myRole) => <OutcomeContent workspace={workspace} myRole={myRole} />}</WorkspaceFrame>;
export const WorkspaceConsultationsPage = () => <WorkspaceFrame section="consultations">{(workspace) => <WorkspaceWaitingList workspaceId={workspace.id} basePath={workspacePath(workspace.id, "consultations")} />}</WorkspaceFrame>;
export const WorkspaceProjectsPage = () => <WorkspaceFrame section="projects">{(workspace, myRole) => <ProjectsContent workspace={workspace} myRole={myRole} />}</WorkspaceFrame>;
export const WorkspaceActivityPage = () => <WorkspaceFrame section="activity">{(workspace) => <ActivityContent workspace={workspace} />}</WorkspaceFrame>;
export const WorkspaceAgentsPage = () => <WorkspaceFrame section="agents">{(workspace, myRole) => <WorkspaceAgentList workspace={workspace} myRole={myRole} />}</WorkspaceFrame>;
export const WorkspaceAgentPage = () => {
  const { principalId = "" } = useParams();
  return <WorkspaceFrame section="agents" title={principalId}>{(workspace, myRole) => <WorkspaceAgentDetail key={principalId} workspace={workspace} myRole={myRole} principalId={principalId} />}</WorkspaceFrame>;
};
/** Member管理。参加者の検索・Role変更・除外と招待をWorkspace scopeで扱う（Projectには置かない）。 */
const MembersContent = ({ workspace, myRole, reload }: { workspace: Workspace; myRole: HumanRole; reload: () => void }) => {
  const session = useSession();
  const navigation = useWorkspaceNavigation();
  const archived = workspace.status === "archived";
  return (
    <>
      <div className="list-toolbar">
        <RoleHelpButton workspaceName={workspace.name} size="sm" />
      </div>
      <p className="section-note">変更・除外・招待は、{workspace.name}と配下のすべてのProjectの利用に反映されます。</p>
      <WorkspaceMembershipSection
        key={myRole}
        workspaceId={workspace.id}
        currentHumanId={session?.human.id ?? null}
        manage={canOperateWorkspace(myRole, "member.manage")}
        readOnly={archived}
        onSelfChanged={() => { navigation?.refreshWorkspace(workspace.id); reload(); }}
      />
      {canOperateWorkspace(myRole, "invitation.manage") && <WorkspaceInvitationSection workspaceId={workspace.id} readOnly={archived} />}
    </>
  );
};

export const WorkspaceMembersPage = () => <WorkspaceFrame section="members">{(workspace, myRole, reload) => <MembersContent workspace={workspace} myRole={myRole} reload={reload} />}</WorkspaceFrame>;
export const WorkspaceSettingsPage = () => <WorkspaceFrame section="settings">{(workspace, myRole, reload) => <SettingsContent workspace={workspace} myRole={myRole} reload={reload} />}</WorkspaceFrame>;

export const WorkspaceAgentRolesPage = () => <WorkspaceFrame section="agents" title="Agentヘルプ">{(workspace) => <AgentRoleHelp workspaceId={workspace.id} />}</WorkspaceFrame>;
