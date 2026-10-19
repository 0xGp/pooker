"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

interface PadButtonProps {
  label: string;
  /** Called with `true` when a finger lands and `false` when it lifts, slides off or is cancelled. */
  onChange: (down: boolean) => void;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}

/**
 * A touch button that behaves like a held key. It reacts on pointer down rather than on click,
 * so a tap is instant and holding it repeats exactly like holding the matching keyboard key.
 */
export function PadButton({ label, onChange, children, className, style }: PadButtonProps) {
  const [pressed, setPressed] = useState(false);
  const downRef = useRef(false);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(
    () => () => {
      if (downRef.current) onChangeRef.current(false);
    },
    [],
  );

  const set = (next: boolean) => {
    if (downRef.current === next) return;
    downRef.current = next;
    setPressed(next);
    onChangeRef.current(next);
  };

  return (
    <button
      type="button"
      className={`pad-btn ${className ?? ""}`}
      style={style}
      aria-label={label}
      data-pressed={pressed || undefined}
      tabIndex={-1}
      onPointerDown={(event) => {
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        set(true);
      }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onLostPointerCapture={() => set(false)}
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}
    </button>
  );
}
