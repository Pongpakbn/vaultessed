import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TiltCard, tiltAt } from "./tilt-card";

describe("tilting a card", () => {
  it("is flat with the glare in the middle when the pointer is centred", () => {
    expect(tiltAt(200, 100, 400, 200)).toEqual({ rx: 0, ry: 0, gx: 50, gy: 50 });
  });
  it("leans opposite ways at opposite corners", () => {
    expect(tiltAt(0, 0, 400, 200)).toMatchObject({ rx: 12, ry: -12 });
    expect(tiltAt(400, 200, 400, 200)).toMatchObject({ rx: -12, ry: 12 });
  });
  it("stays within its limit outside the card and on an unmeasured one", () => {
    expect(tiltAt(-90, 900, 400, 200)).toEqual(tiltAt(0, 200, 400, 200));
    expect(tiltAt(10, 10, 0, 0)).toEqual(tiltAt(1, 1, 2, 2));
  });
  it("offers to flip only a card with a back, and hides the side facing away", () => {
    const html = renderToStaticMarkup(createElement(TiltCard, { front: "front", back: "back" }));
    expect(html).toContain("Flip card");
    expect(html.split('aria-hidden="true"').length).toBe(4);
    expect(renderToStaticMarkup(createElement(TiltCard, { front: "front" }))).not.toContain("Flip card");
  });
  it("shows a visible, pressable flip button when asked, and follows a controlled state", () => {
    const html = renderToStaticMarkup(createElement(TiltCard, { front: "front", back: "back", flipped: true, showFlipHint: true }));
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain("data-hint");
    expect(html).toContain("--flip:180deg");
    expect(html).not.toContain("sr-only");
  });
  it("draws no visible button by default: the card is clicked, and keyboard users get a hidden one", () => {
    const html = renderToStaticMarkup(createElement(TiltCard, { front: "front", back: "back" }));
    expect(html).toContain("sr-only");
    expect(html).not.toContain("data-hint");
  });
});
