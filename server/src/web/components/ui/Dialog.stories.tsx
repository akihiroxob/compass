import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { Button, Dialog, Field, Select, TextInput } from "./index";

const meta = {
  title: "Components/Dialog",
  component: Dialog,
  tags: ["autodocs"],
  args: { open: false, onClose: () => undefined, title: "権限について", children: null },
  parameters: { docs: { description: { component: "モーダル（native dialogのshowModal）。開閉は利用側のopen/onCloseで持つ。閉じる操作はヘッダーの×（44px・読み上げ名「閉じる」）だけで、Escape・背景のclickでもonCloseを呼び、閉じた後は開いたボタンへfocusを戻す。headerを渡すと×と同じ行に置き、titleは読み上げ名だけに使う。placement=startは左端に全高で開き、×を左に置く。placement=endは右端に全高で開く。" } } },
} satisfies Meta<typeof Dialog>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Centered: Story = {
  render: function Centered(args) {
    const [open, setOpen] = useState(false);
    return <>
      <Button variant="secondary" onClick={() => setOpen(true)}>権限について</Button>
      <Dialog {...args} open={open} onClose={() => setOpen(false)}>
        <p>WorkspaceのMemberの権限は、Workspaceと配下の全Projectへ同じように適用されます。</p>
        <p>長い説明も区画の中で折り返し、横にはみ出しません。The quick brown fox jumps over the lazy dog without horizontal overflow.</p>
      </Dialog>
    </>;
  },
};

export const StartWithHeader: Story = {
  args: { title: "メニュー", placement: "start" },
  render: function StartWithHeader(args) {
    const [open, setOpen] = useState(false);
    return <>
      <Button variant="secondary" onClick={() => setOpen(true)}>メニューを開く</Button>
      <Dialog {...args} open={open} onClose={() => setOpen(false)} header={<Select aria-label="Workspaceを切り替える" defaultValue="a"><option value="a">とても長い名前のWorkspace（折返しと省略の確認）</option><option value="b">Petari</option></Select>}>
        <p>×はWorkspace選択と同じ行の左端に置きます。</p>
      </Dialog>
    </>;
  },
};

export const FormActions: Story = {
  render: function FormActions(args) {
    const [open, setOpen] = useState(false);
    return <>
      <Button onClick={() => setOpen(true)}>登録フォームを開く</Button>
      <Dialog {...args} title="Agentを登録" open={open} onClose={() => setOpen(false)}>
        <form className="grant-form" onSubmit={(event) => { event.preventDefault(); setOpen(false); }}>
          <Field label="Agent名"><TextInput defaultValue="catalog-agent" /></Field>
          <div className="form-actions">
            <Button variant="secondary" onClick={() => setOpen(false)}>キャンセル</Button>
            <Button type="submit">登録</Button>
          </div>
        </form>
      </Dialog>
    </>;
  },
};

/** Credential発行と同じ、区画の最後の子として置かれたモーダル。 */
export const LastChildOfSection: Story = {
  render: function LastChildOfSection(args) {
    const [open, setOpen] = useState(false);
    return <section className="detail-section">
      <h2>Credential</h2>
      <Button onClick={() => setOpen(true)}>Credentialを発行</Button>
      <Dialog {...args} title="Agent Credentialを発行" open={open} onClose={() => setOpen(false)}>
        <form className="grant-form" onSubmit={(event) => { event.preventDefault(); setOpen(false); }}>
          <Field label="有効期限"><Select defaultValue="30"><option value="30">30日</option></Select></Field>
          <div className="form-actions"><Button type="submit">Credentialを発行</Button></div>
        </form>
      </Dialog>
    </section>;
  },
};
