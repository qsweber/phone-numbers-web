import { describe, expect, it } from "vitest";
import {
  MAX_DIGITS,
  caretAfterDigits,
  digitsBefore,
  formatPhone,
  toDigits,
} from "./phone";

describe("toDigits", () => {
  it("strips formatting", () => {
    expect(toDigits("+1 (800) 837-8630")).toBe("18008378630");
  });

  it("translates letters to keypad digits", () => {
    expect(toDigits("1-800-FLOWERS")).toBe("18003569377");
    expect(toDigits("qz")).toBe("79");
  });

  it("caps the length", () => {
    expect(toDigits("1".repeat(20))).toHaveLength(MAX_DIGITS);
  });
});

describe("formatPhone", () => {
  it.each([
    ["", ""],
    ["8", "8"],
    ["800", "800"],
    ["8008", "(800) 8"],
    ["800837", "(800) 837"],
    ["8008378", "(800) 837-8"],
    ["8008378630", "(800) 837-8630"],
    ["1", "1"],
    ["18", "1 8"],
    ["1800837863", "1 (800) 837-863"],
    ["18008378630", "1 (800) 837-8630"],
    ["28008378630", "280 083 786 30"],
    ["442079460958", "442 079 460 958"],
  ])("formats %s as %s", (digits, formatted) => {
    expect(formatPhone(digits)).toBe(formatted);
  });

  it("keeps every digit", () => {
    for (let n = 0; n <= MAX_DIGITS; n++) {
      const digits = "1234567890123456".slice(0, n);
      expect(toDigits(formatPhone(digits))).toBe(digits);
    }
  });
});

describe("caret helpers", () => {
  const formatted = "(800) 837-8630";

  it("counts digits before the caret", () => {
    expect(digitsBefore(formatted, 0)).toBe(0);
    expect(digitsBefore(formatted, 6)).toBe(3);
    expect(digitsBefore(formatted, formatted.length)).toBe(10);
  });

  it("places the caret after the nth digit", () => {
    expect(caretAfterDigits(formatted, 0)).toBe(0);
    expect(caretAfterDigits(formatted, 3)).toBe(4);
    expect(caretAfterDigits(formatted, 4)).toBe(7);
    expect(caretAfterDigits(formatted, 10)).toBe(formatted.length);
  });
});
