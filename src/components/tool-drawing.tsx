import type { ReactNode } from "react";
import type { Category } from "@/lib/format";

const INK = "#1c1d1f", STEEL = "#dfe4e8", IRON = "#8b959d", RED = "#d3321d", BLUE = "#2459a9", WOOD = "#a9642b";

const DRAWINGS = {
  drill: <><path fill={INK} d="M36 52h25l-6 40H31z" /><path fill={RED} d="M60 58h9q1 10-10 13z" /><path fill={RED} d="M20 36q0-10 10-10h48q7 0 7 7v16q0 7-7 7H30q-10 0-10-10z" /><path fill={INK} d="M27 34h20v4H27zm0 9h20v4H27z" /><path fill={IRON} d="M85 31l14 5v10l-14 5z" /><path fill={STEEL} d="M99 38.500h17l3 2.500-3 2.500H99z" /><path fill={IRON} d="M20 90h42q4 0 4 4v10q0 4-4 4H20q-4 0-4-4V94q0-4 4-4z" /></>,
  circularSaw: <><circle cx="56" cy="68" r="34" fill={STEEL} /><path fill={IRON} d="M56 34l5-6 3 7 7-5 1 8 8-3-1 8 8-1-4 7 8 2-6 6 7 4-7 4 6 6H22a34 34 0 0 1 34-37z" /><path fill={BLUE} d="M16 66a40 40 0 0 1 80 0z" /><path fill={INK} d="M50 28q2-14 18-14h22q14 0 14 14v20H92V32q0-6-6-6H70q-6 0-7 6z" /><path fill={INK} d="M8 66h104v7H8z" /><circle cx="56" cy="66" r="7" fill={INK} /></>,
  hammer: <><path fill={WOOD} d="M53 40h13l2 40H51z" /><path fill={RED} d="M51 72h17l1 36q0 5-5 5h-9q-5 0-5-5z" /><path fill={IRON} d="M24 16h17v5h27q24 0 32 24-15-12-30-9v7H41v5H24q-3 0-3-3V19q0-3 3-3z" /><path fill={STEEL} d="M24 16h7v32h-7q-3 0-3-3V19q0-3 3-3z" /></>,
  handSaw: <><path fill={STEEL} d="M6 44l76-10v44l-5-5-5 6-5-6-5 5-5-6-5 5-5-6-5 5-5-6-5 5-5-6-5 5-5-6-5 4-4-5-5 3z" /><path fill={IRON} d="M6 44l76-10v5L6 48z" /><path fill={WOOD} fillRule="evenodd" d="M76 30h22q16 2 16 20l-3 26q-2 12-14 10l-21-6zm14 14q-4 0-4 5v14q0 6 6 7l5 1q4 0 5-5l1-13q0-9-7-9z" /></>,
  wrench: <g transform="rotate(38 60 60)"><path fill={IRON} fillRule="evenodd" d="M51 3v17l9 7 9-7V3a20 20 0 0 1 1 36v42a20 20 0 1 1-20 0V39A20 20 0 0 1 51 3zm9 86a10 10 0 1 0 .1 0z" /><path fill={STEEL} d="M56 42h8v34h-8z" /></g>,
  screwdriver: <g transform="rotate(38 60 60)"><path fill={IRON} d="M56 4h8l1 12-2 6v42h-6V22l-2-6z" /><path fill={BLUE} d="M48 62q0-6 6-6h12q6 0 6 6l-3 8 3 6v32q0 10-12 10t-12-10V76l3-6z" /><path fill={INK} d="M54 80h3v28h-3zm9 0h3v28h-3z" /></g>,
  ladder: <><path fill="none" stroke={IRON} strokeWidth="5" strokeLinecap="round" d="M74 14l28 96" /><path fill="none" stroke={IRON} strokeWidth="4" d="M37 84h56" /><path fill="none" stroke={BLUE} strokeWidth="7" strokeLinecap="round" d="M44 14L18 110M74 14l6 96" /><path fill="none" stroke={INK} strokeWidth="6" d="M38 36h38M32 56h46M27 76h52M22 96h58" /><path fill={RED} d="M38 8h42v9H38z" /></>,
  spade: <><path fill={RED} fillRule="evenodd" d="M46 4h28q4 0 4 4l-10 20H52L42 8q0-4 4-4zm5 6l6 12h6l6-12z" /><path fill={WOOD} d="M56 26h8v42h-8z" /><path fill={IRON} d="M40 62h12v-6h16v6h12v26q0 18-20 28-20-10-20-28z" /><path fill={STEEL} d="M57 66h6v40l-3 3-3-3z" /></>,
  shears: <><path fill={STEEL} d="M64 62L30 4q-10 14 2 32l24 34z" /><path fill={IRON} d="M56 62L90 4q10 14-2 32L64 70z" /><path fill={RED} d="M54 62l12 6-24 44q-3 5-9 2t-3-9z" /><path fill={RED} d="M66 62l-12 6 24 44q3 5 9 2t3-9z" /><circle cx="60" cy="64" r="5" fill={INK} /></>,
  mower: <><path fill="none" stroke={INK} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" d="M84 78l18-62h12" /><path fill={IRON} d="M36 50h28l4 8v16H32V58z" /><path fill={INK} d="M42 42h16v8H42z" /><path fill={RED} d="M22 72h58q10 0 12 10l3 14H8l4-14q2-10 10-10z" /><circle cx="26" cy="98" r="13" fill={INK} /><circle cx="80" cy="98" r="13" fill={INK} /><circle cx="26" cy="98" r="5" fill={STEEL} /><circle cx="80" cy="98" r="5" fill={STEEL} /></>,
  mixer: <><path fill={RED} d="M78 44h20v56H78z" /><path fill={RED} d="M24 100q0-4 4-4h70q6 0 6 6v8H24z" /><path fill={RED} d="M32 16h54q18 0 18 17t-18 17H36q-16 0-16-17 0-17 12-17z" /><path fill={STEEL} d="M20 29h84v6H20z" /><path fill="none" stroke={IRON} strokeWidth="5" d="M44 50v22" /><path fill={IRON} d="M20 62h50q0 24-14 34H34Q20 86 20 62z" /><path fill={STEEL} d="M16 60h58v6H16z" /></>,
  pan: <><path fill={INK} d="M78 36l24-26q6-4 10 0t0 10L86 44z" /><circle cx="52" cy="66" r="42" fill={INK} /><circle cx="52" cy="66" r="33" fill={IRON} /><path fill={STEEL} d="M28 62q4-18 22-20-14 8-16 22z" /></>,
  tent: <><path fill={INK} d="M56 14l4-6 4 6 50 88H6z" /><path fill={BLUE} d="M60 20l48 84H12z" /><path fill={INK} d="M60 44l24 60H42z" /><path fill={STEEL} d="M60 44l-18 60H30z" /><path fill={IRON} d="M4 104h112v5H4z" /></>,
  lantern: <><path fill="none" stroke={INK} strokeWidth="5" d="M36 38V28a24 20 0 0 1 48 0v10" /><path fill={RED} d="M44 24h32l6 14H38z" /><path fill={STEEL} d="M40 40h40l6 44H34z" /><path fill={IRON} d="M57 52q12 14 3 28h-4q-10-12 1-28z" /><path fill={RED} d="M32 82h56v10l6 6v12H26V98l6-6z" /></>,
  vacuum: <><path fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" d="M52 60C52 10 84 4 88 30l14 70" /><path fill={IRON} d="M88 98h26q4 0 4 4v8H84v-8q0-4 4-4z" /><path fill={BLUE} d="M8 80q0-26 28-26h16q18 0 18 18v30H8z" /><path fill={INK} d="M44 66h18v12H44z" /><circle cx="26" cy="96" r="15" fill={INK} /><circle cx="26" cy="96" r="6" fill={STEEL} /><circle cx="62" cy="103" r="8" fill={INK} /></>,
  bucket: <><path fill="none" stroke={IRON} strokeWidth="5" d="M24 44a36 34 0 0 1 72 0" /><path fill={BLUE} d="M24 46h72l-9 60q-1 6-7 6H40q-6 0-7-6z" /><path fill={INK} d="M18 40h84v11H18z" /></>,
  toolbox: <><path fill="none" stroke={INK} strokeWidth="8" strokeLinejoin="round" d="M42 42V24h36v18" /><path fill={RED} d="M16 40h88q8 0 8 8v14H8V48q0-8 8-8z" /><path fill={RED} d="M8 66h104v32q0 6-6 6H14q-6 0-6-6z" /><path fill={INK} d="M8 60h104v7H8z" /><path fill={STEEL} d="M26 54h12v20H26zm56 0h12v20H82z" /></>,
} satisfies Record<string, ReactNode>;
export type Drawing = keyof typeof DRAWINGS;

/** Listings have no photo, so the name picks the drawing. The category is the fallback. */
const BY_NAME: [RegExp, Drawing][] = [
  [/circular|jig ?saw|table saw|mitre|miter|sander|grinder/i, "circularSaw"], [/chain ?saw|\bsaw\b/i, "handSaw"], [/drill|\bdriver set|impact/i, "drill"], [/screwdriver/i, "screwdriver"],
  [/hammer|mallet/i, "hammer"], [/wrench|spanner|socket|plier/i, "wrench"], [/ladder|steps/i, "ladder"], [/mower|strimmer|trimmer/i, "mower"], [/shears|secateur|prun|hedge|clipper/i, "shears"],
  [/spade|shovel|fork|rake|hoe\b/i, "spade"], [/mixer|blender|processor/i, "mixer"], [/\bpan\b|\bpot\b|wok|skillet|grill/i, "pan"], [/tent|tarp|canopy/i, "tent"], [/lantern|lamp|torch|light/i, "lantern"],
  [/vacuum|hoover|carpet|washer/i, "vacuum"], [/bucket|mop|broom|brush/i, "bucket"],
];
const BY_CATEGORY: Record<Category, Drawing> = { "power-tools": "drill", "hand-tools": "hammer", garden: "spade", kitchen: "mixer", camping: "tent", cleaning: "bucket", other: "toolbox" };
export const drawingFor = (name: string, category: Category): Drawing => BY_NAME.find(([words]) => words.test(name))?.[1] ?? BY_CATEGORY[category];

/** On a workshop shadow board, a borrowed tool leaves its painted outline behind. */
export function ToolDrawing({ drawing, away = false, className = "" }: { drawing: Drawing; away?: boolean; className?: string }) {
  return <svg viewBox="0 0 120 120" aria-hidden="true" className={`${away ? "tool-shadow" : ""} ${className}`}>{DRAWINGS[drawing]}</svg>;
}
