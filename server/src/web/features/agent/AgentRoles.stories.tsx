import type { Meta, StoryObj } from "@storybook/react-vite";
import { AgentRoleHelp } from "./AgentRoles";

const meta = {
  title: "Patterns/AgentRoleHelp",
  component: AgentRoleHelp,
  tags: ["autodocs"],
  args: { workspaceId: "catalog-workspace" },
  parameters: { docs: { description: { component: "Agent一覧・詳細・詳細から開く参照ページ。責務と用語を確認でき、Role定義とSkillは開いたときだけAPIから取得する。カタログには実運用APIを接続しないため、定義を開くと取得失敗の表示を確認できる。適用画面はWorkspaceの「Agentヘルプ」。" } } },
} satisfies Meta<typeof AgentRoleHelp>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Reference: Story = {};
