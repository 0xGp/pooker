import { PixelArt } from "./PixelArt";

/** Block colours shared with the Blockfall renderer: base, light edge, dark edge. */
export const BLOCK = {
  I: ["#4aa3e8", "#a9d6f8", "#1f6fb0"],
  J: ["#24498c", "#5f86c9", "#112a57"],
  L: ["#f6c27a", "#fde3bc", "#c98a35"],
  O: ["#f39a1e", "#ffd28a", "#b86500"],
  S: ["#a3aebb", "#dde3ea", "#6b7888"],
  T: ["#2f6fd0", "#80aef0", "#174593"],
  Z: ["#5d6f86", "#9aaabd", "#36475d"],
} as const;

type BlockName = keyof typeof BLOCK;

/** Expands a grid of block letters into 2x2 bevelled pixels (light top-left, dark bottom-right). */
function blocks(grid: readonly string[]): { rows: string[]; palette: Record<string, string> } {
  const palette: Record<string, string> = {};
  const names = Object.keys(BLOCK) as BlockName[];
  names.forEach((name, i) => {
    const [base, light, dark] = BLOCK[name];
    palette[String.fromCharCode(97 + i * 3)] = base;
    palette[String.fromCharCode(98 + i * 3)] = light;
    palette[String.fromCharCode(99 + i * 3)] = dark;
  });
  const code = (name: string, part: 0 | 1 | 2): string => {
    const i = names.indexOf(name as BlockName);
    return i < 0 ? "." : String.fromCharCode(97 + i * 3 + part);
  };
  const rows: string[] = [];
  for (const line of grid) {
    let top = "";
    let bottom = "";
    for (const ch of line) {
      top += code(ch, 1) + code(ch, 0);
      bottom += code(ch, 0) + code(ch, 2);
    }
    rows.push(top, bottom);
  }
  return { rows, palette };
}

const BLOCKFALL = blocks([
  "...TTT..",
  "....T...",
  "........",
  "I.......",
  "I.....OO",
  "I..ZZ.OO",
  "IJ..ZZLS",
  "IJJJLLLS",
]);

export function BlockfallIcon({ size = 32 }: { size?: number }) {
  return <PixelArt rows={BLOCKFALL.rows} palette={BLOCKFALL.palette} size={size} title="Blockfall" />;
}

const PADDLE_ROWS = [
  "................",
  "................",
  ".a.......d......",
  ".a..............",
  ".a.......d......",
  ".a..............",
  "aa.......d......",
  "aa............bb",
  "aa.....oo.d...bb",
  "aa.....oo.....bb",
  ".a.......d....bb",
  "...............b",
  ".........d.....b",
  "...............b",
  ".........d......",
  "................",
];

export function PaddleIcon({ size = 32 }: { size?: number }) {
  return (
    <PixelArt
      rows={PADDLE_ROWS}
      palette={{ a: "#2f6fd0", b: "#5d6f86", o: "#f39a1e", d: "#a3aebb" }}
      size={size}
      title="Paddle Duel"
    />
  );
}

const SUDOKU_ROWS = [
  "kkkkkkkkkkkkkkkk",
  "kwwwwkwwwwkwwwwk",
  "kwbbwkwwwwkwwowk",
  "kwwwwkwwwwkwwwwk",
  "kwwwwkwbbwkwwwwk",
  "kkkkkkkkkkkkkkkk",
  "kwwwwkwwwwkwbbwk",
  "kwowwkwwwwkwwwwk",
  "kwwwwkwbbwkwwwwk",
  "kwwwwkwwwwkwwwwk",
  "kkkkkkkkkkkkkkkk",
  "kwwwwkwwwwkwwwwk",
  "kwwbwkwwowkwwwwk",
  "kwwwwkwwwwkwbbwk",
  "kwwwwkwwwwkwwwwk",
  "kkkkkkkkkkkkkkkk",
];

export function SudokuIcon({ size = 32 }: { size?: number }) {
  return (
    <PixelArt
      rows={SUDOKU_ROWS}
      palette={{ k: "#24498c", w: "#ffffff", b: "#2f6fd0", o: "#f39a1e" }}
      size={size}
      title="Sudoku"
    />
  );
}

const SNAKE_ROWS = [
  "................",
  "................",
  "..gggggggggg....",
  "..gGGGGGGGGg....",
  "..gGggggggGg....",
  "..gGg.....gg....",
  "..gGg...........",
  "..gGggggggggg...",
  "..gGGGGGGGGGg...",
  "..gggggggggGg...",
  "..........gGg...",
  "..rr......gGg...",
  "..rr..ggggggg...",
  "......gGGGGGkk..",
  "......gggggggg..",
  "................",
];

export function SnakeIcon({ size = 32 }: { size?: number }) {
  return (
    <PixelArt
      rows={SNAKE_ROWS}
      palette={{ g: "#24498c", G: "#2f6fd0", k: "#18212d", r: "#f39a1e" }}
      size={size}
      title="Snake"
    />
  );
}

const TROPHY_ROWS = [
  "................",
  "...oooooooooo...",
  ".oooyyyyyyyyooo.",
  ".o.oyyyyyyyyo.o.",
  ".o.oyyyyyyyyo.o.",
  "..ooyyyyyyyyoo..",
  "....oyyyyyyo....",
  ".....oyyyyo.....",
  "......oyyo......",
  ".......oo.......",
  ".......oo.......",
  "......oooo......",
  ".....bbbbbb.....",
  ".....bwwwwb.....",
  ".....bbbbbb.....",
  "................",
];

export function TrophyIcon({ size = 32 }: { size?: number }) {
  return (
    <PixelArt
      rows={TROPHY_ROWS}
      palette={{ o: "#b86500", y: "#f39a1e", b: "#24498c", w: "#a9d6f8" }}
      size={size}
    />
  );
}

const SPEAKER_ON = [
  "................",
  "......k.........",
  ".....kk......k..",
  "....kwk...k...k.",
  "kkkkwwk....k..k.",
  "kwwwwwk.k..k...k",
  "kwwwwwk..k..k..k",
  "kwwwwwk..k..k..k",
  "kwwwwwk..k..k..k",
  "kwwwwwk.k..k...k",
  "kkkkwwk....k..k.",
  "....kwk...k...k.",
  ".....kk......k..",
  "......k.........",
  "................",
  "................",
];

const SPEAKER_OFF = [
  "................",
  "......k.........",
  ".....kk.........",
  "....kwk.........",
  "kkkkwwk.........",
  "kwwwwwk.r....r..",
  "kwwwwwk..r..r...",
  "kwwwwwk...rr....",
  "kwwwwwk...rr....",
  "kwwwwwk..r..r...",
  "kkkkwwk.r....r..",
  "....kwk.........",
  ".....kk.........",
  "......k.........",
  "................",
  "................",
];

export function SpeakerIcon({ muted, size = 16 }: { muted: boolean; size?: number }) {
  return (
    <PixelArt
      rows={muted ? SPEAKER_OFF : SPEAKER_ON}
      palette={{ k: "#18212d", w: "#e3e7ed", r: "#c63b1f" }}
      size={size}
    />
  );
}

const CHECK_ROWS = [
  "............",
  "..........bb",
  ".........bbb",
  "........bbb.",
  ".......bbb..",
  "bb....bbb...",
  "bbb..bbb....",
  ".bbbbbb.....",
  "..bbbb......",
  "...bb.......",
  "............",
  "............",
];

export function CheckIcon({ size = 12 }: { size?: number }) {
  return <PixelArt rows={CHECK_ROWS} palette={{ b: "#1f5fbf" }} size={size} />;
}

const TITLE_CHECK_ROWS = [
  "................",
  "............kk..",
  "...........kwwk.",
  "..........kwwwk.",
  ".........kwwwk..",
  "........kwwwk...",
  ".kk....kwwwk....",
  "kwwk..kwwwk.....",
  "kwwwkkwwwk......",
  ".kwwwwwwk.......",
  "..kwwwwk........",
  "...kwwk.........",
  "....kk..........",
  "................",
  "................",
  "................",
];

/** 16px check for blue title bars: white fill with a dark outline. */
export function TitleCheckIcon() {
  return <PixelArt rows={TITLE_CHECK_ROWS} palette={{ k: "#123f87", w: "#ffffff" }} size={16} />;
}

const KEYCAP_ROWS = [
  "................",
  ".kkkkkkkkkkkkkk.",
  ".kwwwwwwwwwwwwk.",
  ".kwwwwwwwwwwwwk.",
  ".kwwwwkkkkwwwwk.",
  ".kwwwkwwwwkwwwk.",
  ".kwwwwwwwkwwwwk.",
  ".kwwwwwwkwwwwwk.",
  ".kwwwwwkwwwwwwk.",
  ".kwwwwwwwwwwwwk.",
  ".kwwwwwkwwwwwwk.",
  ".kwwwwwwwwwwwwk.",
  ".kssssssssssssk.",
  ".kkkkkkkkkkkkkk.",
  "................",
  "................",
];

/** 16px keycap for the Controls window title bar. */
export function KeycapIcon() {
  return <PixelArt rows={KEYCAP_ROWS} palette={{ k: "#123f87", w: "#ffffff", s: "#a3aebb" }} size={16} />;
}

const CLOSE_ROWS = [
  "ww....ww",
  "www..www",
  ".wwwwww.",
  "..wwww..",
  "..wwww..",
  ".wwwwww.",
  "www..www",
  "ww....ww",
];

export function CloseIcon({ size = 9 }: { size?: number }) {
  return <PixelArt rows={CLOSE_ROWS} palette={{ w: "#ffffff" }} size={size} />;
}

const CROSS_ROWS = [
  "............",
  ".rr......rr.",
  ".rrr....rrr.",
  "..rrr..rrr..",
  "...rrrrrr...",
  "....rrrr....",
  "....rrrr....",
  "...rrrrrr...",
  "..rrr..rrr..",
  ".rrr....rrr.",
  ".rr......rr.",
  "............",
];

export function CrossIcon({ size = 12 }: { size?: number }) {
  return <PixelArt rows={CROSS_ROWS} palette={{ r: "#b3261e" }} size={size} />;
}

const PAD_INK = { k: "#18212d" };

const ARROW_UP_ROWS = [
  "............",
  ".....kk.....",
  "....kkkk....",
  "...kkkkkk...",
  "..kkkkkkkk..",
  ".kkkkkkkkkk.",
  "....kkkk....",
  "....kkkk....",
  "....kkkk....",
  "....kkkk....",
  "....kkkk....",
  "............",
];

function rotateCw(rows: readonly string[]): string[] {
  const n = rows.length;
  return rows.map((_, y) => rows.map((_, x) => rows[n - 1 - x]![y]).join(""));
}

const ARROW_ROWS = {
  up: ARROW_UP_ROWS,
  right: rotateCw(ARROW_UP_ROWS),
  down: rotateCw(rotateCw(ARROW_UP_ROWS)),
  left: rotateCw(rotateCw(rotateCw(ARROW_UP_ROWS))),
} as const;

export type PadDirection = keyof typeof ARROW_ROWS;

export function PadArrowIcon({ dir, size = 18 }: { dir: PadDirection; size?: number }) {
  return <PixelArt rows={ARROW_ROWS[dir]} palette={PAD_INK} size={size} />;
}

const ROTATE_CW_ROWS = [
  "......k.....",
  "......kk....",
  "...kkkkkk...",
  ".kkkkkkkkk..",
  ".kk...kk....",
  "kk....k.....",
  "kk........kk",
  "kk........kk",
  ".kk......kk.",
  ".kkk....kkk.",
  "..kkkkkkkk..",
  "....kkkk....",
];

const ROTATE_CCW_ROWS = ROTATE_CW_ROWS.map((row) => row.split("").reverse().join(""));

export function PadRotateIcon({ ccw = false, size = 18 }: { ccw?: boolean; size?: number }) {
  return <PixelArt rows={ccw ? ROTATE_CCW_ROWS : ROTATE_CW_ROWS} palette={PAD_INK} size={size} />;
}

const DROP_ROWS = [
  "....kkkk....",
  "....kkkk....",
  "....kkkk....",
  ".kkkkkkkkkk.",
  "..kkkkkkkk..",
  "...kkkkkk...",
  "....kkkk....",
  ".....kk.....",
  "............",
  "kkkkkkkkkkkk",
  "kkkkkkkkkkkk",
  "............",
];

export function PadDropIcon({ size = 18 }: { size?: number }) {
  return <PixelArt rows={DROP_ROWS} palette={{ k: "#2a1500" }} size={size} />;
}
