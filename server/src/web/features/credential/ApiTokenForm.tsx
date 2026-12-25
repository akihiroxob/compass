import { useId, useState, type FormEvent } from "react";
import { classifyError, request, withNotFoundMessage } from "../../api";
import { FormErrorSummary, fieldProps, invalidFieldIds, type FormError } from "../../components/FormErrorSummary";
import { Button, Checkbox, Field, Fieldset, Select, TextInput } from "../../components/ui";
import { IssuedToken } from "./CredentialSection";
import { credentialExpiryOptions, defaultCredentialExpiryDays, issueCredentialInit, runtimeScopeOptionsFor, scopeCredentialsPath, type CredentialScope, type IssuedCredential, type RuntimeScope } from "./credentials";

export type ApiTokenTarget = CredentialScope & { name: string; archived: boolean };
const targetKey = (target: CredentialScope) => `${target.kind}/${target.id}`;

/** 発行先・名前・許可する操作・期限を、一つの発行フォームで指定する。 */
export const ApiTokenForm = ({ targets, onIssued }: { targets: ApiTokenTarget[]; onIssued: () => void }) => {
  const [selected, setSelected] = useState(targetKey(targets[0]));
  const target = targets.find((item) => targetKey(item) === selected) ?? targets[0];
  const options = runtimeScopeOptionsFor(target.kind);
  const [principalId, setPrincipalId] = useState("");
  const [scopes, setScopes] = useState<RuntimeScope[]>(() => runtimeScopeOptionsFor(target.kind).map((item) => item.scope));
  const [expiresInDays, setExpiresInDays] = useState(defaultCredentialExpiryDays);
  const [error, setError] = useState<FormError | null>(null);
  const [issued, setIssued] = useState<IssuedCredential | null>(null);
  const [pending, setPending] = useState(false);
  const formId = useId();
  const invalid = invalidFieldIds(error);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setIssued(null);
    setPending(true);
    try {
      setIssued(await request<IssuedCredential>(scopeCredentialsPath(target), issueCredentialInit("runtime", principalId, scopes, expiresInDays)));
      setPrincipalId("");
      onIssued();
    } catch (reason) {
      setError(withNotFoundMessage(classifyError(reason), "発行先が見つからないか、操作する権限がありません。"));
    } finally { setPending(false); }
  };
  return <section className="detail-section" aria-label="API Tokenの発行">
    <h3>API Tokenを発行</h3>
    {error && <FormErrorSummary formId={formId} error={error} detailTo={`/${target.kind === "workspace" ? "workspaces" : "projects"}/${target.id}`} conflict={{ title: "API Tokenを発行できませんでした" }} />}
    {issued && <IssuedToken issued={issued} onDismiss={() => setIssued(null)} />}
    <form className="grant-form" onSubmit={submit}>
      <Field label="対象">
        <Select value={targetKey(target)} disabled={pending} onChange={(event) => {
          const next = targets.find((item) => targetKey(item) === event.target.value)!;
          setSelected(event.target.value);
          setScopes(runtimeScopeOptionsFor(next.kind).map((item) => item.scope));
          setError(null);
          setIssued(null);
        }}>
          {targets.map((item) => <option key={targetKey(item)} value={targetKey(item)} disabled={item.archived}>{item.kind === "workspace" ? "Workspace" : "Project"} · {item.name}{item.archived ? "（アーカイブ済み）" : ""}</option>)}
        </Select>
      </Field>
      <Field label="Token名" required description="100文字まで。大文字小文字は区別されます。イベントの処理結果は同じToken名ごとに記録されます。">
        <TextInput {...fieldProps(invalid, "field-principalId", formId)} required maxLength={100} value={principalId} onChange={(event) => setPrincipalId(event.target.value)} />
      </Field>
      <Fieldset legend="許可する操作" required="1つ以上必須" {...fieldProps(invalid, "field-scopes", formId)}>
        {options.map((item) => <Checkbox key={item.scope} checked={scopes.includes(item.scope)} onChange={(event) => setScopes((current) => event.target.checked ? [...current, item.scope] : current.filter((scope) => scope !== item.scope))}>{item.label}</Checkbox>)}
      </Fieldset>
      <details><summary>権限の識別子</summary><dl>{options.map((item) => <div key={item.scope}><dt>{item.label}</dt><dd><code>{item.scope}</code></dd></div>)}</dl></details>
      <Field label="有効期限"><Select {...fieldProps(invalid, "field-expiresInDays", formId)} value={expiresInDays} onChange={(event) => setExpiresInDays(Number(event.target.value))}>{credentialExpiryOptions.map((item) => <option key={item.days} value={item.days}>{item.label}</option>)}</Select></Field>
      <div className="form-actions"><Button type="submit" pending={pending} disabled={target.archived}>{pending ? "発行中..." : "API Tokenを発行"}</Button></div>
    </form>
  </section>;
};
