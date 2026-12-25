import type { Meta, StoryObj } from "@storybook/react-vite";
import { McpConnectionHelp } from "./McpConnectionHelp";
import { McpConnectionSection } from "./McpConnectionSection";

const meta = {
  title: "Patterns/McpConnection", component: McpConnectionSection, tags: ["autodocs"],
  args: { scope: { kind: "workspace", id: "workspace-example" }, workspaceId: "workspace-example", origin: "https://compass.example.test" },
} satisfies Meta<typeof McpConnectionSection>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Workspace: Story = {};
export const Project: Story = { args: { scope: { kind: "project", id: "project-example" } } };
export const AssignedAgent: Story = { args: { scope: { kind: "project", id: "project-example" }, roles: ["worker"] } };

export const Help: Story = { render: () => <McpConnectionHelp /> };
