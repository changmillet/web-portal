import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { lazy, Suspense } from "react";
import { expect, userEvent } from "storybook/test";

import { TeamEnsemble } from "@/features/team/team-ensemble";
import layout from "@/features/team/team-ensemble-layout.json";

import { dictionaries, mobileGlobals, storyLocale } from "../fixtures";

const TeamEnsembleEditor = lazy(() =>
  import("./team-ensemble-editor").then((module) => ({ default: module.TeamEnsembleEditor })),
);

const meta = {
  title: "Brand/Team Ensemble",
  component: TeamEnsemble,
  args: { labels: dictionaries["zh-CN"].Team },
  parameters: { layout: "fullscreen" },
  render: (_, { globals }) => (
    <div className="mx-auto max-w-[1280px] p-4 sm:p-8">
      <TeamEnsemble labels={dictionaries[storyLocale(globals)].Team} />
    </div>
  ),
} satisfies Meta<typeof TeamEnsemble>;

const interactionPlay = async ({
  canvas,
  canvasElement,
  globals,
}: Parameters<NonNullable<Story["play"]>>[0]) => {
  const labels = dictionaries[storyLocale(globals)].Team;
  await expect(canvasElement.querySelectorAll(".team-ensemble-person")).toHaveLength(
    Object.keys(layout).length,
  );
  for (const [band, count] of [
    ["back", 8],
    ["middle", 8],
    ["front", 7],
  ] as const) {
    await expect(canvasElement.querySelectorAll(`[data-band="${band}"]`)).toHaveLength(count);
  }
  for (const target of canvasElement.querySelectorAll<HTMLElement>(".team-ensemble-person-hit")) {
    const bounds = target.getBoundingClientRect();
    await expect(bounds.width).toBeGreaterThanOrEqual(24);
    await expect(bounds.height).toBeGreaterThanOrEqual(24);
  }
  const ming = canvas.getByRole("button", {
    name: labels.ensembleOpen.replace("{name}", "Ming Xu"),
  });
  await userEvent.click(ming);
  await expect(ming).toHaveAttribute("aria-pressed", "true");
  await expect(
    await canvas.findByRole("heading", { level: 3, name: "Ming Xu" }),
  ).toBeInTheDocument();
  await userEvent.click(canvas.getByRole("button", { name: labels.ensembleClose }));
  await expect(
    canvas.queryByRole("heading", { level: 3, name: "Ming Xu" }),
  ).not.toBeInTheDocument();
};

export default meta;
type Story = StoryObj<typeof meta>;

export const Light: Story = { play: interactionPlay };
export const Dark: Story = { globals: { theme: "dark" }, play: interactionPlay };
export const Selected: Story = {
  args: { labels: dictionaries.en.Team, initialMemberSlug: "jianchuan-qi" },
  globals: { locale: "en" },
  render: (args) => (
    <div className="mx-auto max-w-[1280px] p-4 sm:p-8">
      <TeamEnsemble {...args} />
    </div>
  ),
  play: async ({ canvas, canvasElement }) => {
    await expect(canvasElement.querySelectorAll(".team-ensemble-person")).toHaveLength(
      Object.keys(layout).length,
    );
    const jianchuan = canvas.getByRole("button", { name: "Open profile for Jianchuan Qi" });
    await expect(jianchuan).toHaveAttribute("aria-pressed", "true");
    await expect(jianchuan.parentElement).toHaveAttribute("data-band", "front");
    await expect(jianchuan.parentElement).toHaveStyle({ zIndex: "22" });
    const heading = await canvas.findByRole("heading", { level: 3, name: "Jianchuan Qi" });
    const card = heading.closest(".team-ensemble-card")!;
    // CI can delay the first animation frame while decoding the portrait ensemble.
    // Wait for the actual entrance to finish instead of polling opacity on a wall-clock budget.
    await Promise.all(card.getAnimations().map((animation) => animation.finished));
    await expect(heading).toBeVisible();
  },
};
export const Mobile: Story = { globals: mobileGlobals, play: interactionPlay };

export const CompositionStudio: Story = {
  render: () => (
    <Suspense fallback={null}>
      <TeamEnsembleEditor />
    </Suspense>
  ),
  play: async ({ canvas }) => {
    const size = await canvas.findByRole("spinbutton", { name: "Size" });
    const original = (size as HTMLInputElement).value;
    await userEvent.click(size);
    await userEvent.clear(size);
    await userEvent.type(size, "28");
    await userEvent.click(canvas.getByRole("button", { name: "Export layout" }));
    const exported = canvas.getByRole("textbox", { name: "Layout JSON" }) as HTMLTextAreaElement;
    await expect(JSON.parse(exported.value)["ming-xu"].width).toBe(28);
    await userEvent.click(canvas.getByRole("button", { name: "Undo" }));
    await expect(size).toHaveValue(Number(original));
    const crop = canvas.getByRole("spinbutton", { name: "Crop right" });
    await userEvent.click(crop);
    await userEvent.clear(crop);
    await userEvent.type(crop, "12");
    await userEvent.click(canvas.getByRole("button", { name: "Export layout" }));
    await expect(JSON.parse(exported.value)["ming-xu"].cropRight).toBe(12);
    const person = canvas.getByRole("button", { name: "Open profile for Ming Xu" }).parentElement!;
    await expect(
      getComputedStyle(person.querySelector(".team-ensemble-portrait")!).clipPath,
    ).toContain("12%");
    await userEvent.click(canvas.getByRole("button", { name: "Undo" }));
    await expect(crop).toHaveValue(0);

    await userEvent.click(canvas.getByRole("button", { name: "Mobile" }));
    await expect(canvas.getByRole("button", { name: "Desktop" })).toBeVisible();
    const composition = person.closest(".team-ensemble")!;
    const bounds = composition.getBoundingClientRect();
    await expect(bounds.width / bounds.height).toBeCloseTo(16 / 9, 1);
    await expect(size).toHaveValue(Number(original));
    await userEvent.click(canvas.getByRole("button", { name: "Export layout" }));
    await expect(JSON.parse(exported.value)["ming-xu"]).not.toHaveProperty("mobileX");
    await userEvent.click(canvas.getByRole("button", { name: "Desktop" }));
  },
};
