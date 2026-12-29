import type { Meta, StoryObj } from "@storybook/react-vite";
import { WorkspaceOverviewHighlights } from "./WorkspaceOverview";

const meta = {
  title: "Features/WorkspaceOverview",
  component: WorkspaceOverviewHighlights,
  args: {
    workspace: {
      id: "preview",
      mission: "チームが判断の根拠を共有し、次に進めるようにする。",
      vision: "Workspaceを開くと、いまの目標と判断が必要な項目が分かる。",
    },
  },
} satisfies Meta<typeof WorkspaceOverviewHighlights>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Waiting: Story = { args: { waiting: { state: "counted", count: 3, more: false } } };
export const AllClear: Story = { args: { waiting: { state: "counted", count: 0, more: false } } };
export const WaitingUnavailable: Story = { args: { waiting: { state: "unknown" } } };
