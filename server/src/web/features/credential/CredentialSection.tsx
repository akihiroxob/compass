import { useState, type FormEvent } from "react";
import { classifyError, describeActionFailure, request } from "../../api";
import { ConfirmPanel, ReasonPanel, useReasonAction } from "../../components/ReasonPanel";
import { IconButton, Button, Field, Select, TextInput } from "../../components/ui";
import { statusBadgeClass } from "../../statusTone";
import {
  credentialKindLabels,
  credentialStatus,
  credentialStatusLabels,
  credentialStatusTones,
  defaultRotationGraceHours,
  revokeCredentialInit,
  rotateCredentialInit,
  rotateCredentialPath,
  rotationGraceOptions,
  scopeCredentialsPath,
  type Credential,
  type CredentialScope,
  type IssuedCredential,
} from "./credentials";

const scopeLabel = (scope: CredentialScope) => (scope.kind === "workspace" ? "Workspace" : "Project");
const notFoundOf = (scope: CredentialScope) => `${scopeLabel(scope)}または対象のCredentialが見つかりません。画面を再読み込みしてください。`;
const formatTime = (epochMs: number) => new Date(epochMs).toLocaleString("ja-JP");

/** 発行・rotation直後だけtokenを表示する（serverはhashしか保存しないため、再表示できない）。Dialogの中では`onDismiss`を省き、×で閉じる。 */
export const IssuedToken = ({ issued, onDismiss }: { issued: IssuedCredential; onDismiss?: () => void }) => {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(issued.token);
      setCopied("コピーしました。");
    } catch {
      setCopied("コピーできませんでした。tokenを選択してコピーしてください。");
    }
  };
  const { credential } = issued;
  return (
    <div className="invitation-link" role="status">
      <p className="error-title">{credential.principalId} の{credentialKindLabels[credential.kind]}を{issued.previous ? "更新" : "発行"}しました</p>
      <p>このtokenは今だけ表示されます。接続するプログラムの設定（<code>Authorization: Bearer &lt;token&gt;</code>）へ安全な方法で渡してください。{issued.previous ? `旧tokenは ${formatTime(issued.previous.expiresAt)} まで併用できます。` : ""}</p>
      <Field label="token">
        <TextInput readOnly autoFocus value={issued.token} onFocus={(event) => event.target.select()} />
      </Field>
      <div className="form-actions">
        {onDismiss && <Button variant="secondary" onClick={onDismiss}>閉じる</Button>}
        <IconButton icon="copy" label="tokenをコピー" onClick={() => void copy()} />
      </div>
      {copied && <p className="grant-notice">{copied}</p>}
    </div>
  );
};

type CredentialRowProps = {
  scope: CredentialScope;
  credential: Credential;
  readOnly: boolean;
  onChanged: () => void;
  onRotated: (issued: IssuedCredential) => void;
  /** 見出し（省略時はPrincipal）。Agent詳細ではscopeの名前を出す。 */
  title?: string;
  /** rotation・取消の操作列に付けるclass（Agent管理で狭い画面に操作を置かない等、配置は利用側が決める）。 */
  actionsClassName?: string;
};

/** Credential 1件。有効なものだけrotation・取消の導線を出す。取消はarchivedのscopeでも行える。 */
export const CredentialRow = ({ scope, credential, readOnly, onChanged, onRotated, title, actionsClassName }: CredentialRowProps) => {
  const notFound = notFoundOf(scope);
  const status = credentialStatus(credential, Date.now());
  const [rotating, setRotating] = useState(false);
  const [graceHours, setGraceHours] = useState(defaultRotationGraceHours);
  const [rotateError, setRotateError] = useState<string | null>(null);
  const [rotatePending, setRotatePending] = useState(false);
  const revoke = useReasonAction(async () => {
    await request<{ credential: Credential }>(scopeCredentialsPath(scope, credential.id), revokeCredentialInit);
    onChanged();
  }, (classified) => describeActionFailure(classified, notFound));
  const rotate = async (event: FormEvent) => {
    event.preventDefault();
    setRotateError(null);
    setRotatePending(true);
    try {
      onRotated(await request<IssuedCredential>(rotateCredentialPath(scope, credential.id), rotateCredentialInit(graceHours)));
      setRotating(false);
    } catch (failure) {
      setRotateError(describeActionFailure(classifyError(failure), notFound));
    } finally {
      setRotatePending(false);
    }
  };
  const graceId = `credential-grace-${credential.id}`;
  return (
    <li>
      <div>
        <strong>{title ?? credential.principalId}</strong> <span className={statusBadgeClass(credentialStatusTones[status])}>{credentialStatusLabels[status]}</span>
        <small>{credentialKindLabels[credential.kind]}・<code>{credential.prefix}…</code>{credential.kind === "runtime" && <>・{credential.scopes.join(", ")}</>}</small>
        <small>{formatTime(credential.createdAt)} 発行・{formatTime(credential.revokedAt ?? credential.expiresAt)} {credential.revokedAt === null ? "まで有効" : "に取消"}・最終利用 {credential.lastUsedAt === null ? "なし" : formatTime(credential.lastUsedAt)}</small>
      </div>
      {status === "active" && (
        <div className={actionsClassName ? `action-row ${actionsClassName}` : "action-row"}>
          {!readOnly && <Button variant="secondary" size="sm" aria-expanded={rotating} onClick={() => setRotating(true)}>rotation</Button>}
          <Button variant="secondary" size="sm" tone="danger" aria-expanded={revoke.confirming} onClick={revoke.open}>取り消す</Button>
        </div>
      )}
      {rotating && !readOnly && (
        <ConfirmPanel
          title={`${credential.principalId} の${credentialKindLabels[credential.kind]}を更新しますか？`}
          description="同じ種別・Principal・scopeの新しいtokenを発行します。旧tokenは選んだ期間の後に使えなくなります。"
          error={rotateError}
          onSubmit={rotate}
          onCancel={() => { setRotating(false); setRotateError(null); }}
          submitLabel={rotatePending ? "発行中..." : "新しいtokenを発行"}
          pending={rotatePending}
        >
          <Field label="旧tokenの併用期間">
            <Select id={graceId} value={graceHours} onChange={(event) => setGraceHours(Number(event.target.value))}>
              {rotationGraceOptions.map((option) => <option key={option.hours} value={option.hours}>{option.label}</option>)}
            </Select>
          </Field>
        </ConfirmPanel>
      )}
      {revoke.confirming && (
        <ReasonPanel
          action={revoke}
          title={`${credential.principalId} の${credentialKindLabels[credential.kind]}を取り消しますか？`}
          description="取り消したtokenは次の呼出しから使えなくなります。元に戻せません。必要なら新しいtokenを発行してください。"
          confirmLabel="取り消す"
          pendingLabel="取消中..."
        />
      )}
    </li>
  );
};
