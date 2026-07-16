import type { Meta, StoryObj } from "@storybook/react-vite";
import { COLOR_VISION_MODES, VisualLab } from "./VisualLab.js";

const meta = {
  title: "Visual Lab/Unicode renderer",
  component: VisualLab,
  parameters: {
    backgrounds: { disable: true }
  },
  argTypes: {
    colorVisionMode: { control: "select", options: COLOR_VISION_MODES },
    motion: { control: "inline-radio", options: ["system", "reduce", "full"] },
    fixture: { control: "inline-radio", options: ["overview", "bloom"] }
  },
  args: {
    fixture: "overview",
    forceFallback: false,
    colorVisionMode: "standard",
    motion: "system",
    showControls: true
  }
} satisfies Meta<typeof VisualLab>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Overview: Story = {};

export const ToneAndBrightness: Story = {
  name: "Tone + brightness 0–4",
  args: { showControls: false }
};

export const GlowAndCorruption: Story = {
  name: "Glow + corruption + particles",
  args: { showControls: true }
};

export const ForcedAsciiFallback: Story = {
  name: "Forced ASCII fallback",
  args: { forceFallback: true, showControls: false }
};

export const ReducedMotion: Story = {
  args: { motion: "reduce", showControls: false }
};

export const Deuteranopia: Story = {
  name: "Color vision: deuteranopia",
  args: { colorVisionMode: "deuteranopia", showControls: false }
};

export const BloomIsolation: Story = {
  args: { fixture: "bloom", motion: "reduce", showControls: true },
  parameters: { layout: "centered" }
};
