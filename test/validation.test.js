import { describe, expect, it } from "vitest";
import { placeCreateSchema } from "../src/validation/placeSchemas.js";

describe("place validation", () => {
  it("accepts valid India coordinates", () => {
    const parsed = placeCreateSchema.parse({
      name: "Mysore Palace",
      state: "Karnataka",
      category: "Heritage",
      latitude: "12.3052",
      longitude: "76.6552",
    });
    expect(parsed.name).toBe("Mysore Palace");
    expect(parsed.latitude).toBeCloseTo(12.3052);
  });

  it("rejects coordinates outside India bounds", () => {
    expect(() =>
      placeCreateSchema.parse({
        name: "Invalid",
        state: "Nowhere",
        category: "Place",
        latitude: "52",
        longitude: "13",
      }),
    ).toThrow();
  });
});
