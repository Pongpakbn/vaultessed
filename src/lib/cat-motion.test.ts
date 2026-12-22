import { describe, expect, it } from "vitest";

import { CAT_SCENES } from "./cat-motion";

const times = Array.from({ length: 1200 }, (_, i) => i / 20);

describe("cat motion", () => {
  it.each(Object.entries(CAT_SCENES))("%s stays small and within the shader's limits", (_, scene) => {
    for (const t of times) {
      const parts = scene.parts(t);
      expect(parts.length).toBeLessThanOrEqual(10);
      for (const p of parts) {
        // More than this and the soft edges start to smear.
        expect(Math.abs(p.a)).toBeLessThan((11 * Math.PI) / 180);
        expect(Math.hypot(p.x, p.y)).toBeLessThan(12);
        expect(Math.abs(p.sy - 1)).toBeLessThan(0.05);
      }
      const eyes = scene.eyes?.(t) ?? [];
      expect(eyes.length).toBeLessThanOrEqual(2);
      for (const eye of eyes) {
        expect(eye[6]).toBeGreaterThanOrEqual(0);
        expect(eye[6]).toBeLessThanOrEqual(1);
      }
    }
  });

  it("closes the open-eyed cats' eyes fully now and then", () => {
    for (const name of ["careful", "overspent"] as const) {
      expect(Math.max(...times.map(t => CAT_SCENES[name].eyes!(t)[0][6]))).toBeGreaterThan(0.9);
      expect(CAT_SCENES[name].fur).toBeDefined();
    }
  });
});
