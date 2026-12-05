/**
 * Helpers for the phone number input: turning whatever the user typed or pasted into digits,
 * formatting digits for display, and keeping the caret in place while the formatting changes.
 */

/** E.164 numbers are at most 15 digits. */
export const MAX_DIGITS = 15;

export interface KeypadKey {
  digit: string;
  letters: string;
}

/** The standard phone keypad, in reading order. */
export const KEYPAD: KeypadKey[] = [
  { digit: "1", letters: "" },
  { digit: "2", letters: "ABC" },
  { digit: "3", letters: "DEF" },
  { digit: "4", letters: "GHI" },
  { digit: "5", letters: "JKL" },
  { digit: "6", letters: "MNO" },
  { digit: "7", letters: "PQRS" },
  { digit: "8", letters: "TUV" },
  { digit: "9", letters: "WXYZ" },
  { digit: "0", letters: "" },
];

const digitByLetter: Record<string, string> = Object.fromEntries(
  KEYPAD.flatMap(({ digit, letters }) =>
    letters.split("").map((letter) => [letter, digit]),
  ),
);

const isDigit = (char: string): boolean => char >= "0" && char <= "9";

/**
 * Keeps only the digits of `raw`, translating letters to their keypad digit so that
 * "1-800-FLOWERS" becomes "18003569377". Anything past MAX_DIGITS is dropped.
 */
export const toDigits = (raw: string): string => {
  let digits = "";
  for (const char of raw.toUpperCase()) {
    if (isDigit(char)) {
      digits += char;
    } else if (digitByLetter[char]) {
      digits += digitByLetter[char];
    }
  }
  return digits.slice(0, MAX_DIGITS);
};

/** Formats up to 10 digits as a North American number, growing as more digits arrive. */
const formatNanp = (digits: string): string => {
  if (digits.length <= 3) {
    return digits;
  }
  const area = digits.slice(0, 3);
  const prefix = digits.slice(3, 6);
  const line = digits.slice(6);
  return line === "" ? `(${area}) ${prefix}` : `(${area}) ${prefix}-${line}`;
};

/**
 * Formats digits for display as the user types:
 * - up to 10 digits: (800) 837-8630
 * - 11 digits starting with 1: 1 (800) 837-8630
 * - anything longer: groups of three, e.g. 442 079 460 958
 */
export const formatPhone = (digits: string): string => {
  if (digits.length <= 10 && !(digits.startsWith("1") && digits.length > 1)) {
    return formatNanp(digits);
  }
  if (digits.startsWith("1") && digits.length <= 11) {
    return `1 ${formatNanp(digits.slice(1))}`;
  }
  return digits.match(/.{1,3}/g)?.join(" ") ?? "";
};

/** Counts the digits in `text` before position `caret`. */
export const digitsBefore = (text: string, caret: number): number =>
  toDigits(text.slice(0, caret)).length;

/** The caret position just after the `count`-th digit of the formatted value `text`. */
export const caretAfterDigits = (text: string, count: number): number => {
  if (count <= 0) {
    return 0;
  }
  let seen = 0;
  for (let i = 0; i < text.length; i++) {
    if (isDigit(text[i])) {
      seen++;
      if (seen === count) {
        return i + 1;
      }
    }
  }
  return text.length;
};
