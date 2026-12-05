import { KEYPAD } from "../../lib/phone";

interface KeypadProps {
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  disabled?: boolean;
}

/** An on-screen phone keypad, showing the letters each digit stands for. */
export default function Keypad({
  onDigit,
  onBackspace,
  onClear,
  disabled = false,
}: KeypadProps) {
  const zero = KEYPAD[KEYPAD.length - 1];

  const digitKey = ({ digit, letters }: (typeof KEYPAD)[number]) => (
    <button
      key={digit}
      type="button"
      className="key"
      aria-label={letters ? `${digit} ${letters}` : digit}
      disabled={disabled}
      onClick={() => onDigit(digit)}
    >
      <span className="key-digit">{digit}</span>
      <span className="key-letters" aria-hidden="true">
        {letters}
      </span>
    </button>
  );

  return (
    <div className="keypad" role="group" aria-label="Keypad">
      {KEYPAD.slice(0, -1).map(digitKey)}
      <button
        type="button"
        className="key key-action"
        disabled={disabled}
        onClick={onClear}
      >
        Clear
      </button>
      {digitKey(zero)}
      <button
        type="button"
        className="key key-action"
        aria-label="Delete last digit"
        disabled={disabled}
        onClick={onBackspace}
      >
        <span aria-hidden="true">⌫</span>
      </button>
    </div>
  );
}
