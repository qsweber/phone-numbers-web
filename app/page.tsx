"use client";

import {
  ChangeEvent,
  FormEvent,
  KeyboardEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { getMatch, warmUp } from "../lib/api/client";
import {
  MAX_DIGITS,
  caretAfterDigits,
  digitsBefore,
  formatPhone,
  toDigits,
} from "../lib/phone";
import Keypad from "./components/Keypad";

const EXAMPLE = "1800837863";

interface Result {
  digits: string;
  match: string;
}

export default function Home() {
  const [digits, setDigits] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Where the caret belongs, counted in digits, after the next render reformats the input.
  const pendingCaret = useRef<number | null>(null);

  const formatted = formatPhone(digits);

  useEffect(() => {
    warmUp();
  }, []);

  useLayoutEffect(() => {
    const input = inputRef.current;
    if (pendingCaret.current === null || !input) {
      return;
    }
    const position = caretAfterDigits(input.value, pendingCaret.current);
    input.setSelectionRange(position, position);
    pendingCaret.current = null;
  }, [formatted]);

  const updateDigits = (next: string) => {
    setDigits(next);
    setError(null);
  };

  // Typing on a physical keyboard works even when the input isn't focused.
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target.isContentEditable ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      ) {
        return;
      }
      if (/^[0-9]$/.test(event.key)) {
        setDigits((current) => (current + event.key).slice(0, MAX_DIGITS));
        setError(null);
      } else if (event.key === "Backspace") {
        setDigits((current) => current.slice(0, -1));
      } else if (event.key === "Enter" && target === document.body) {
        // Enter on a focused button presses that button instead.
        formRef.current?.requestSubmit();
      } else {
        return;
      }
      event.preventDefault();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const { value, selectionStart } = event.target;
    pendingCaret.current = digitsBefore(value, selectionStart ?? value.length);
    updateDigits(toDigits(value));
  };

  // Backspace right after a "(", ")", "-" or space deletes the digit before it, rather than
  // removing the separator only for the formatting to put it straight back.
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const { selectionStart, selectionEnd, value } = event.currentTarget;
    if (
      event.key !== "Backspace" ||
      selectionStart === null ||
      selectionStart !== selectionEnd ||
      selectionStart === 0 ||
      /[0-9]/.test(value[selectionStart - 1])
    ) {
      return;
    }
    event.preventDefault();
    const count = digitsBefore(value, selectionStart);
    if (count > 0) {
      pendingCaret.current = count - 1;
      updateDigits(digits.slice(0, count - 1) + digits.slice(count));
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (digits === "" || isLoading) {
      return;
    }
    setIsLoading(true);
    setError(null);
    setCopied(false);

    try {
      const res = await getMatch(digits);
      setResult({ digits, match: res.match });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!result) {
      return;
    }
    try {
      await navigator.clipboard.writeText(result.match);
      setCopied(true);
    } catch {
      // Clipboard access can be refused; the text is still there to select by hand.
    }
  };

  return (
    <main className="container">
      <h1>Phone Numbers</h1>
      <p className="lead">
        Enter your phone number to get a memorable, alphanumeric representation
        of it.
      </p>

      <form ref={formRef} className="card" onSubmit={handleSubmit}>
        <label htmlFor="phone" className="label">
          Phone number
        </label>
        <div className="field">
          <input
            id="phone"
            ref={inputRef}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            autoFocus
            placeholder="(555) 123-4567"
            value={formatted}
            onChange={handleChange}
            onKeyDown={handleKeyDown}
            aria-describedby="phone-hint"
          />
          {digits !== "" && (
            <button
              type="button"
              className="clear"
              aria-label="Clear phone number"
              onClick={() => {
                updateDigits("");
                inputRef.current?.focus();
              }}
            >
              ×
            </button>
          )}
        </div>
        <p id="phone-hint" className="hint">
          {digits === "" ? (
            <>
              Type, paste (letters work too) or tap the keypad.{" "}
              <button
                type="button"
                className="link"
                onClick={() => updateDigits(EXAMPLE)}
              >
                Try an example
              </button>
            </>
          ) : (
            `${digits.length} digit${digits.length === 1 ? "" : "s"}`
          )}
        </p>

        <Keypad
          onDigit={(digit) =>
            updateDigits((digits + digit).slice(0, MAX_DIGITS))
          }
          onBackspace={() => updateDigits(digits.slice(0, -1))}
          onClear={() => updateDigits("")}
          disabled={isLoading}
        />

        <button
          type="submit"
          className="submit"
          disabled={isLoading || digits === ""}
        >
          {isLoading ? "Finding words…" : "Find my words"}
        </button>
      </form>

      <div aria-live="polite">
        {error !== null && (
          <p data-testid="error" className="error" role="alert">
            {error}
          </p>
        )}
        {result !== null && (
          <section className="card result">
            <p className="result-number">{formatPhone(result.digits)}</p>
            <p data-testid="result" className="result-match">
              {result.match}
            </p>
            <button type="button" className="secondary" onClick={handleCopy}>
              {copied ? "Copied!" : "Copy"}
            </button>
          </section>
        )}
      </div>
    </main>
  );
}
