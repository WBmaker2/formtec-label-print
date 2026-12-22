import { useEffect, useId, useState, type InputHTMLAttributes } from 'react';

interface NumberFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'min' | 'max' | 'step'> {
  value: number;
  onValueChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
}

function formatValue(value: number, step: number): string {
  const decimals = String(step).includes('.') ? Math.min(3, String(step).split('.')[1].length) : 0;
  return Number(value.toFixed(decimals)).toString();
}

/**
 * 숫자 입력 + 단위 표시. 입력 중에는 자유롭게 타이핑하고,
 * 유효한 숫자가 되면 즉시 반영하며 포커스를 잃을 때 범위 안으로 보정한다.
 */
export function NumberField({
  value,
  onValueChange,
  min,
  max,
  step = 1,
  suffix,
  id,
  className = '',
  ...rest
}: NumberFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const [text, setText] = useState(() => formatValue(value, step));

  useEffect(() => {
    setText(formatValue(value, step));
  }, [value, step]);

  const commit = (raw: string) => {
    const parsed = Number(raw);
    if (raw.trim() === '' || !Number.isFinite(parsed)) {
      setText(formatValue(value, step));
      return;
    }
    const clamped = Math.min(max, Math.max(min, parsed));
    onValueChange(clamped);
    setText(formatValue(clamped, step));
  };

  return (
    <span className={`number-field ${className}`.trim()}>
      <input
        {...rest}
        id={inputId}
        type="number"
        inputMode="decimal"
        className="input number-input"
        value={text}
        min={min}
        max={max}
        step={step}
        onChange={(event) => {
          const raw = event.target.value;
          setText(raw);
          const parsed = Number(raw);
          if (raw.trim() !== '' && Number.isFinite(parsed)) {
            onValueChange(Math.min(max, Math.max(min, parsed)));
          }
        }}
        onBlur={(event) => {
          commit(event.target.value);
          rest.onBlur?.(event);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.currentTarget.blur();
          }
          rest.onKeyDown?.(event);
        }}
      />
      {suffix ? (
        <span className="number-suffix" aria-hidden="true">
          {suffix}
        </span>
      ) : null}
    </span>
  );
}
