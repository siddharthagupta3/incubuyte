import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent } from 'react';

const OTP_LENGTH = 6;

export function isCompleteOtp(otp: string): boolean {
  return /^\d{6}$/.test(otp.trim());
}

interface ResendCodeButtonProps {
  cooldown: number;
  isCoolingDown: boolean;
  resending: boolean;
  disabled?: boolean;
  onClick: () => void;
}

/**
 * Shared resend-OTP button showing the active countdown timer while cooling down.
 */
export function ResendCodeButton({
  cooldown,
  isCoolingDown,
  resending,
  disabled = false,
  onClick,
}: ResendCodeButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || isCoolingDown || resending}
      onClick={onClick}
      className="font-medium text-indigo-400 transition hover:text-indigo-300 disabled:cursor-not-allowed disabled:text-slate-500"
    >
      {isCoolingDown
        ? `Resend code in ${cooldown}s`
        : resending
          ? 'Sending…'
          : 'Resend code'}
    </button>
  );
}

const DIGIT_BOX_CLASS =
  'h-11 min-w-0 w-9 sm:h-12 sm:w-12 rounded-lg border border-slate-700 bg-slate-900 text-center font-mono text-lg font-semibold text-slate-100 placeholder-slate-600 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 disabled:opacity-50';

function applyDigits(
  currentDigits: string[],
  startIndex: number,
  numericText: string
): string {
  const next = [...currentDigits];
  for (
    let offset = 0;
    offset < numericText.length && startIndex + offset < OTP_LENGTH;
    offset += 1
  ) {
    next[startIndex + offset] = numericText[offset];
  }
  return next.join('').slice(0, OTP_LENGTH);
}

interface OtpInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  autoFocus?: boolean;
  disabled?: boolean;
}

/**
 * Reusable 6-digit numeric OTP input supporting auto-focus, backspace navigation, and paste.
 */
export function OtpInput({
  value,
  onChange,
  autoFocus = false,
  disabled = false,
}: OtpInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: OTP_LENGTH }, (_, i) => value[i] ?? '');

  useEffect(() => {
    if (autoFocus) {
      inputRefs.current[0]?.focus();
    }
  }, [autoFocus]);

  const focusBox = (index: number) => {
    const clamped = Math.max(0, Math.min(OTP_LENGTH - 1, index));
    inputRefs.current[clamped]?.focus();
  };

  const handleDigitChange = (index: number, rawInput: string) => {
    const cleaned = rawInput.replace(/\D/g, '');
    if (!cleaned) {
      // Ignore non-numeric keystrokes when the box is already empty.
      if (!digits[index]) {
        return;
      }
      const next = [...digits];
      next[index] = '';
      onChange(next.join(''));
      return;
    }

    if (cleaned.length > 1) {
      onChange(applyDigits(digits, index, cleaned));
      focusBox(index + cleaned.length);
      return;
    }

    onChange(applyDigits(digits, index, cleaned));
    if (index < OTP_LENGTH - 1) {
      focusBox(index + 1);
    }
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      e.preventDefault();
      const next = [...digits];
      next[index - 1] = '';
      onChange(next.join(''));
      focusBox(index - 1);
      return;
    }
    if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      focusBox(index - 1);
      return;
    }
    if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      e.preventDefault();
      focusBox(index + 1);
    }
  };

  const handlePaste = (index: number, e: ClipboardEvent<HTMLInputElement>) => {
    const pastedDigits = e.clipboardData.getData('text').replace(/\D/g, '');
    if (!pastedDigits) {
      return;
    }
    e.preventDefault();

    const startIndex = pastedDigits.length >= OTP_LENGTH ? 0 : index;
    onChange(applyDigits(digits, startIndex, pastedDigits));
    focusBox(Math.min(startIndex + pastedDigits.length, OTP_LENGTH - 1));
  };

  return (
    <div
      role="group"
      aria-label="Verification code"
      className="flex max-w-full items-center justify-between gap-1.5 sm:gap-2"
    >
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            inputRefs.current[index] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          aria-label={`OTP digit ${index + 1}`}
          disabled={disabled}
          value={digit}
          onChange={(e) => handleDigitChange(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={(e) => handlePaste(index, e)}
          className={DIGIT_BOX_CLASS}
        />
      ))}
    </div>
  );
}
