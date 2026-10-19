import type { CSSProperties } from "react";

export interface PixelArtProps {
  /** Equal-length rows; each character indexes into `palette`, "." is transparent. */
  rows: readonly string[];
  palette: Readonly<Record<string, string>>;
  /** Rendered size of the longest side in CSS pixels. */
  size: number;
  title?: string;
  className?: string;
  style?: CSSProperties;
}

/** Authored pixel art rendered as crisp SVG rects (one rect per horizontal run). */
export function PixelArt({ rows, palette, size, title, className, style }: PixelArtProps) {
  const w = rows[0]?.length ?? 0;
  const h = rows.length;
  const rects: { x: number; y: number; len: number; fill: string }[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x]!;
      let len = 1;
      while (x + len < row.length && row[x + len] === ch) len++;
      const fill = palette[ch];
      if (ch !== "." && fill) rects.push({ x, y, len, fill });
      x += len;
    }
  });
  const scale = size / Math.max(w, h);
  return (
    <svg
      className={`pixelated ${className ?? ""}`}
      style={style}
      width={w * scale}
      height={h * scale}
      viewBox={`0 0 ${w} ${h}`}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {rects.map((r) => (
        <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.len} height={1} fill={r.fill} />
      ))}
    </svg>
  );
}
