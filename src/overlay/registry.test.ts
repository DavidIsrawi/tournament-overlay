import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { OverlayView } from "../shared/contracts.ts";
import { OVERLAY_TEMPLATE_IDS } from "../shared/overlay-templates.ts";
import { overlayTemplateRegistry } from "./registry.ts";

const view: OverlayView = {
  revision: 1,
  status: "ready",
  setId: "set",
  tournamentName: "Tournament",
  eventName: "Singles",
  phaseName: "Top 8",
  roundName: "Winners Finals",
  players: [null, null],
  metadataFields: [],
};

describe.each(OVERLAY_TEMPLATE_IDS)("%s warnings", (templateId) => {
  async function render(status: OverlayView["status"], connected: boolean): Promise<string> {
    const { default: Template } = await overlayTemplateRegistry[templateId].load();
    return renderToStaticMarkup(
      createElement(Template, { view: { ...view, status }, connected, animationEvents: [] }),
    );
  }

  it.each(["stale", "error"] as const)("keeps %s tournament data off the broadcast", async (status) => {
    expect(await render(status, true)).toBe(await render("ready", true));
  });

  it("reports a lost server connection", async () => {
    expect(await render("ready", false)).toContain("Server reconnecting");
  });
});
