const SEGMENTS: Record<string, string> = {
  a: "2,0.5 10,0.5 8.5,2.5 3.5,2.5",
  b: "11,1.5 11,10 9,8.5 9,3.5",
  c: "11,11 11,19.5 9,17.5 9,12.5",
  d: "3.5,18.5 8.5,18.5 10,20.5 2,20.5",
  e: "1,11 3,12.5 3,17.5 1,19.5",
  f: "1,1.5 3,3.5 3,8.5 1,10",
  g: "2,10.5 3.5,9.5 8.5,9.5 10,10.5 8.5,11.5 3.5,11.5",
};

const DIGITS: Record<string, string> = {
  "0": "abcdef",
  "1": "bc",
  "2": "abged",
  "3": "abgcd",
  "4": "fgbc",
  "5": "afgcd",
  "6": "afgedc",
  "7": "abc",
  "8": "abcdefg",
  "9": "abcdfg",
  "-": "g",
  " ": "",
};

function Digit({ ch, height }: { ch: string; height: number }) {
  const lit = DIGITS[ch] ?? "";
  return (
    <svg width={(height * 12) / 21} height={height} viewBox="0 0 12 21" aria-hidden>
      {Object.entries(SEGMENTS).map(([seg, points]) => (
        <polygon key={seg} points={points} fill={lit.includes(seg) ? "var(--lcd-on)" : "var(--lcd-off)"} />
      ))}
    </svg>
  );
}

export interface LcdProps {
  value: number;
  digits: number;
  label?: string;
  height?: number;
}

/** Red seven-segment counter in a sunken black well, like the Minesweeper counters. */
export function Lcd({ value, digits, label, height = 26 }: LcdProps) {
  const max = 10 ** digits - 1;
  const clamped = Math.max(0, Math.min(max, Math.floor(value)));
  const text = String(clamped).padStart(digits, "0");
  return (
    <span className="lcd" role="img" aria-label={label ? `${label}: ${clamped}` : String(clamped)}>
      {text.split("").map((ch, i) => (
        <Digit key={i} ch={ch} height={height} />
      ))}
    </span>
  );
}
