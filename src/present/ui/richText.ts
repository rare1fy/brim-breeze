// 《满杯海风》 (Brim & Breeze) Unified Canvas2D Rich-Text Engine with Gentle Looping Q-弹 Keyword Motion
// Supports clean inline semantic tags: {coral:...}, {teal:...}, {amber:...}, {berry:...}, {blue:...}, {green:...}
// Append '-' to tag name (e.g. {teal-:...}) to colorize without looping bounce.
// Works seamlessly across:
//   - Tap-on-Goal interactive Tips popovers
//   - Narrator / FTUE tutorial speech bubbles (including progressive typewriter reveal!)
//   - Active Tool hint clouds, U08 Mechanics Guide, U09 Daily rules, U15 Rescue rules, & toast banners!

import { isEn } from '../../i18n/index';
import { getBrimFontFamily, setRoundedFont } from './spriteKit';

export type RichTagColor = 'coral' | 'teal' | 'amber' | 'berry' | 'blue' | 'green';

export const RICH_PALETTE: Record<RichTagColor, string> = {
  coral: '#de4938', // Warm coral-strawberry: urgent / ribbons / combo / cancel
  teal: '#118e7c',  // Island seafoam-teal: core actions / adjacent / completion / undo
  amber: '#c46f06', // Sunlit honey-caramel: 6-pack counts / props / milestones
  berry: '#b83976', // Berry-plum: signature drinks & desserts
  blue: '#2172b8',  // Coastal ocean-cobalt: glass cloches / column sweep wand
  green: '#248a46', // Fresh clover green: bonuses / clear success
};

export interface RichChar {
  ch: string;
  color: string | null; // null => inherit baseColor
  bold: boolean;
  bounce: boolean;
  spanId: number; // -1 for plain text, >= 0 grouped per keyword span
}

export interface RichRun {
  text: string;
  color: string | null;
  bold: boolean;
  bounce: boolean;
  spanId: number;
  width: number;
  charStart: number; // index in stripped plain text
  charCount: number;
}

export interface RichLine {
  runs: RichRun[];
  width: number;
}

export interface RichTextDrawOpts {
  size: number;
  weight?: 500 | 700 | 800 | 900;
  keywordWeight?: 800 | 900;
  baseColor: string;
  align?: 'left' | 'center' | 'right';
  valign?: 'top' | 'middle';
  maxWidth: number;
  lineHeight?: number;
  maxLines?: number;
  preferBalancedTwoLines?: boolean;
  /** Typewriter visible plain-character count (omit for full reveal). */
  revealChars?: number;
  /** Elapsed UI clock in seconds driving gentle staggered Q-弹 bounce on highlighted keywords. */
  clock?: number;
  /** Disable keyword Q-弹 animation when false (default true). */
  animateKeywords?: boolean;
  /** Optional subtle cream stroke behind colored keywords for extra crispness on tinted strips. */
  keywordHaloColor?: string;
}

const TAG_RE = /\{(coral|teal|amber|berry|blue|green)(-?):([^}]+)\}/g;

/** Strips all `{tag:...}` rich-text markup to plain readable text. */
export function stripRichText(src: string): string {
  return src.replace(TAG_RE, '$3');
}

/** Returns true if the source string contains at least one animated rich-text keyword span. */
export function hasRichKeywords(src: string): boolean {
  TAG_RE.lastIndex = 0;
  return TAG_RE.test(src);
}

/** Parses inline rich-text markup into per-character styled atoms (preserving `\n`). */
export function parseRichChars(src: string): RichChar[] {
  const out: RichChar[] = [];
  TAG_RE.lastIndex = 0;
  let lastIdx = 0;
  let spanCounter = 0;
  let m: RegExpExecArray | null;

  while ((m = TAG_RE.exec(src)) !== null) {
    if (m.index > lastIdx) {
      for (const ch of Array.from(src.slice(lastIdx, m.index))) {
        out.push({ ch, color: null, bold: false, bounce: false, spanId: -1 });
      }
    }
    const tag = m[1] as RichTagColor;
    const noBounce = m[2] === '-';
    const content = m[3];
    const color = RICH_PALETTE[tag];
    const sid = spanCounter++;
    for (const ch of Array.from(content)) {
      out.push({ ch, color, bold: true, bounce: !noBounce, spanId: sid });
    }
    lastIdx = m.index + m[0].length;
  }

  if (lastIdx < src.length) {
    for (const ch of Array.from(src.slice(lastIdx))) {
      out.push({ ch, color: null, bold: false, bounce: false, spanId: -1 });
    }
  }
  return out;
}

const optMidCache = new Map<string, number>();

export function clearRichTextOpticalCache(): void {
  optMidCache.clear();
}

function getOpticalMiddle(ctx: CanvasRenderingContext2D, px: number): number {
  const key = ctx.font;
  const cached = optMidCache.get(key);
  if (cached !== undefined) return cached;
  let off = 0;
  try {
    const m = ctx.measureText(isEn() ? 'Hg6' : '第6关中');
    if (
      typeof m.actualBoundingBoxAscent === 'number' &&
      typeof m.actualBoundingBoxDescent === 'number' &&
      m.actualBoundingBoxAscent + m.actualBoundingBoxDescent > 1
    ) {
      off = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) * 0.5;
      if (!Number.isFinite(off) || Math.abs(off) > Math.max(8, px * 0.35)) off = 0;
    }
  } catch {
    off = 0;
  }
  optMidCache.set(key, off);
  return off;
}

function measureAtomWidth(
  ctx: CanvasRenderingContext2D,
  atom: RichChar,
  size: number,
  baseWeight: 500 | 700 | 800 | 900,
  kwWeight: 800 | 900,
): number {
  const w = atom.bold ? kwWeight : baseWeight;
  setRoundedFont(ctx, w, atom.bold ? size * 1.03 : size);
  return ctx.measureText(atom.ch).width;
}

/** Merges contiguous atoms with identical styling into fast draw runs with exact measured width. */
function buildLineRuns(
  ctx: CanvasRenderingContext2D,
  atoms: RichChar[],
  charOffset: number,
  size: number,
  baseWeight: 500 | 700 | 800 | 900,
  kwWeight: 800 | 900,
): RichLine {
  const runs: RichRun[] = [];
  let totalW = 0;
  let i = 0;
  while (i < atoms.length) {
    const first = atoms[i];
    let text = first.ch;
    const startIdx = charOffset + i;
    let count = 1;
    i++;
    while (
      i < atoms.length &&
      atoms[i].color === first.color &&
      atoms[i].bold === first.bold &&
      atoms[i].bounce === first.bounce &&
      atoms[i].spanId === first.spanId
    ) {
      text += atoms[i].ch;
      count++;
      i++;
    }
    const fontW = first.bold ? kwWeight : baseWeight;
    const fontSize = first.bold ? size * 1.03 : size;
    setRoundedFont(ctx, fontW, fontSize);
    const width = ctx.measureText(text).width;
    runs.push({
      text,
      color: first.color,
      bold: first.bold,
      bounce: first.bounce,
      spanId: first.spanId,
      width,
      charStart: startIdx,
      charCount: count,
    });
    totalW += width;
  }
  return { runs, width: totalW };
}

/** Lays out rich text into CJK-aware lines, avoiding awkward splits inside short keyword spans when possible. */
export function layoutRichText(
  ctx: CanvasRenderingContext2D,
  src: string,
  opts: Pick<RichTextDrawOpts, 'size' | 'weight' | 'keywordWeight' | 'maxWidth' | 'maxLines' | 'preferBalancedTwoLines'>,
): RichLine[] {
  const baseWeight = opts.weight ?? 800;
  const kwWeight = opts.keywordWeight ?? 900;
  const maxW = Math.max(40, opts.maxWidth);
  const allAtoms = parseRichChars(src);

  // Split into explicit paragraphs on '\n' while keeping plain-character indices continuous!
  const paragraphs: Array<{ atoms: RichChar[]; charOffset: number }> = [];
  let cur: RichChar[] = [];
  let curStart = 0;
  let plainIdx = 0;
  for (const a of allAtoms) {
    if (a.ch === '\n') {
      paragraphs.push({ atoms: cur, charOffset: curStart });
      cur = [];
      plainIdx++; // count newline to stay aligned with Array.from(stripRichText)
      curStart = plainIdx;
    } else {
      cur.push(a);
      plainIdx++;
    }
  }
  paragraphs.push({ atoms: cur, charOffset: curStart });

  const lines: RichLine[] = [];

  for (const para of paragraphs) {
    const atoms = para.atoms;
    if (atoms.length === 0) {
      lines.push({ runs: [], width: 0 });
      continue;
    }
    const widths = atoms.map((a) => measureAtomWidth(ctx, a, opts.size, baseWeight, kwWeight));
    const fullW = widths.reduce((s, w) => s + w, 0);

    if (fullW <= maxW) {
      lines.push(buildLineRuns(ctx, atoms, para.charOffset, opts.size, baseWeight, kwWeight));
      continue;
    }

    const hasSpaces = atoms.some((a) => a.ch === ' ');

    // Word-aware wrapping for Latin / space-delimited copy (never breaks mid-word!)
    if (hasSpaces) {
      interface WordToken {
        start: number;
        end: number;
        isSpace: boolean;
        width: number;
      }
      const tokens: WordToken[] = [];
      let ti = 0;
      while (ti < atoms.length) {
        if (atoms[ti].ch === ' ') {
          const s0 = ti;
          let tw = 0;
          while (ti < atoms.length && atoms[ti].ch === ' ') {
            tw += widths[ti];
            ti++;
          }
          tokens.push({ start: s0, end: ti, isSpace: true, width: tw });
        } else {
          const s0 = ti;
          let tw = 0;
          while (ti < atoms.length && atoms[ti].ch !== ' ') {
            tw += widths[ti];
            ti++;
          }
          tokens.push({ start: s0, end: ti, isSpace: false, width: tw });
        }
      }

      // Balanced 2-line wrap on space boundaries when preferred and fits in 2 lines
      if (opts.preferBalancedTwoLines && paragraphs.length === 1 && fullW <= maxW * 1.92) {
        let bestTok = -1;
        let bestDiff = 1e9;
        let accW = 0;
        for (let k = 0; k < tokens.length; k++) {
          const tok = tokens[k];
          if (tok.isSpace && k > 0 && k < tokens.length - 1) {
            const leftW = accW;
            const rightW = fullW - accW - tok.width;
            if (leftW <= maxW && rightW <= maxW) {
              const prevAtom = atoms[tok.start - 1];
              const nextAtom = atoms[tok.end];
              const isPunct = '.,!?;:·—–-'.includes(prevAtom.ch);
              const splitsSpan = prevAtom.spanId >= 0 && nextAtom && nextAtom.spanId === prevAtom.spanId;
              const diff = Math.abs(leftW - rightW) - (isPunct ? 26 : 0) + (splitsSpan ? 34 : 0);
              if (diff < bestDiff) {
                bestDiff = diff;
                bestTok = k;
              }
            }
          }
          accW += tok.width;
        }
        if (bestTok > 0) {
          const leftEnd = tokens[bestTok].start;
          const rightStart = tokens[bestTok].end;
          lines.push(buildLineRuns(ctx, atoms.slice(0, leftEnd), para.charOffset, opts.size, baseWeight, kwWeight));
          lines.push(buildLineRuns(ctx, atoms.slice(rightStart), para.charOffset + rightStart, opts.size, baseWeight, kwWeight));
          continue;
        }
      }

      // Greedy word-boundary wrap
      let k = 0;
      while (k < tokens.length) {
        while (k < tokens.length && tokens[k].isSpace) k++;
        if (k >= tokens.length) break;
        const lineStartTok = k;
        let lineEndTok = k;
        let lineW = 0;
        while (k < tokens.length) {
          const tok = tokens[k];
          if (tok.isSpace) {
            if (k + 1 < tokens.length && lineW + tok.width + tokens[k + 1].width <= maxW) {
              lineW += tok.width;
              k++;
              continue;
            }
            k++;
            break;
          }
          if (lineEndTok > lineStartTok && lineW + tok.width > maxW) break;
          lineW += tok.width;
          lineEndTok = k + 1;
          k++;
        }
        const aStart = tokens[lineStartTok].start;
        const aEnd = tokens[lineEndTok - 1].end;
        lines.push(buildLineRuns(ctx, atoms.slice(aStart, aEnd), para.charOffset + aStart, opts.size, baseWeight, kwWeight));
      }
      continue;
    }

    // Balanced 2-line wrap (ideal for CJK speech bubbles & Goal Tips!)
    if (opts.preferBalancedTwoLines && paragraphs.length === 1 && fullW <= maxW * 1.94) {
      let bestIdx = -1;
      let bestScore = 1e9;
      let accW = 0;
      const target = atoms.length * 0.52;
      for (let i = 1; i < atoms.length; i++) {
        accW += widths[i - 1];
        const remW = fullW - accW;
        if (accW <= maxW && remW <= maxW && i >= 3 && atoms.length - i >= 2) {
          const prevCh = atoms[i - 1].ch;
          const isPunct = '，。！？：～、·」』'.includes(prevCh);
          // Gently avoid breaking inside a colored keyword span!
          const splitsSpan =
            atoms[i - 1].spanId >= 0 && atoms[i].spanId === atoms[i - 1].spanId;
          const score = Math.abs(i - target) - (isPunct ? 5.2 : 0) + (splitsSpan ? 4.8 : 0);
          if (score < bestScore) {
            bestScore = score;
            bestIdx = i;
          }
        }
      }
      if (bestIdx > 0) {
        lines.push(buildLineRuns(ctx, atoms.slice(0, bestIdx), para.charOffset, opts.size, baseWeight, kwWeight));
        lines.push(buildLineRuns(ctx, atoms.slice(bestIdx), para.charOffset + bestIdx, opts.size, baseWeight, kwWeight));
        continue;
      }
    }

    // Greedy multi-line wrap with no-orphan-punctuation & gentle keyword cohesion
    let start = 0;
    while (start < atoms.length) {
      let lineW = 0;
      let end = start;
      while (end < atoms.length) {
        const w = widths[end];
        if (lineW + w > maxW && end > start) break;
        lineW += w;
        end++;
      }
      // Avoid leaving closing punctuation at start of next line if possible
      if (end < atoms.length && end - start > 3 && '，。！？：；、」』～'.includes(atoms[end].ch)) {
        // Pull back 1 char unless we'd split a 2-char word awkwardly
        if (lineW + widths[end] <= maxW * 1.04) {
          end++;
        } else {
          end--;
        }
      }
      // If break splits inside a short keyword span (< 7 chars), try breaking cleanly right before the span
      if (
        end < atoms.length &&
        atoms[end - 1].spanId >= 0 &&
        atoms[end].spanId === atoms[end - 1].spanId
      ) {
        let spanStart = end - 1;
        while (spanStart > start && atoms[spanStart - 1].spanId === atoms[end].spanId) {
          spanStart--;
        }
        if (spanStart > start + 2) {
          end = spanStart;
        }
      }
      lines.push(buildLineRuns(ctx, atoms.slice(start, end), para.charOffset + start, opts.size, baseWeight, kwWeight));
      start = end;
    }
  }

  return opts.maxLines ? lines.slice(0, opts.maxLines) : lines;
}

/**
 * Evaluates a subtle, charming staggered Q-弹 jelly pulse for a colored keyword span.
 * - Active `0.62s` gentle squash-and-stretch + ~1.5px playful hop every `2.65s` (staggered per keyword!)
 * - Whisper-soft breathing rest in between so copy remains 100% effortless to read!
 */
function evalKeywordBounce(clock: number, spanId: number): { sx: number; sy: number; dy: number; rot: number } {
  const period = 2.65;
  const active = 0.62;
  const stagger = spanId * 0.46;
  const phase = (((clock - stagger) % period) + period) % period;

  if (phase < active) {
    const u = phase / active;
    const wave = Math.sin(u * Math.PI * 2.15) * Math.exp(-u * 3.6);
    const hop = Math.sin(u * Math.PI) * Math.exp(-u * 1.35);
    return {
      sx: 1 + wave * 0.055,
      sy: 1 - wave * 0.068,
      dy: -hop * 1.65,
      rot: wave * 0.018 * (spanId % 2 === 0 ? 1 : -1),
    };
  }

  const idleBreath = Math.sin(clock * 2.3 + spanId * 1.35) * 0.35;
  return { sx: 1, sy: 1, dy: idleBreath, rot: 0 };
}

/**
 * Renders rich text with colored keywords, optional progressive typewriter reveal,
 * and subtle looping Q-弹 micro-bounce on highlighted keywords!
 */
export function drawRichText(
  ctx: CanvasRenderingContext2D,
  src: string,
  x: number,
  y: number,
  opts: RichTextDrawOpts,
): { lineCount: number; totalH: number; maxLineW: number } {
  const baseWeight = opts.weight ?? 800;
  const kwWeight = opts.keywordWeight ?? 900;
  const lineH = opts.lineHeight ?? opts.size * 1.40;
  const align = opts.align ?? 'left';
  const valign = opts.valign ?? 'middle';
  const reveal = opts.revealChars;
  const animate = opts.animateKeywords !== false && typeof opts.clock === 'number';
  const clock = opts.clock ?? 0;

  const lines = layoutRichText(ctx, src, opts);
  const lineCount = lines.length;
  const totalH = lineCount > 0 ? (lineCount - 1) * lineH + opts.size : 0;
  const maxLineW = lines.reduce((m, l) => Math.max(m, l.width), 0);
  if (lineCount === 0) return { lineCount: 0, totalH: 0, maxLineW: 0 };

  const startY =
    valign === 'middle'
      ? y - ((lineCount - 1) * lineH) * 0.5
      : y + opts.size * 0.52;

  const family = getBrimFontFamily();

  ctx.save();
  ctx.textBaseline = 'middle';

  for (let li = 0; li < lineCount; li++) {
    const line = lines[li];
    const fitScale = line.width > opts.maxWidth && line.width > 1 ? opts.maxWidth / line.width : 1;
    const scaledLineW = line.width * fitScale;
    let curX =
      align === 'center'
        ? x - scaledLineW * 0.5
        : align === 'right'
          ? x - scaledLineW
          : x;
    const lineY = startY + li * lineH;

    for (const run of line.runs) {
      let drawStr = run.text;
      if (reveal !== undefined) {
        const take = Math.max(0, Math.min(run.charCount, reveal - run.charStart));
        if (take <= 0) {
          curX += run.width * fitScale;
          continue;
        }
        if (take < run.charCount) {
          drawStr = Array.from(run.text).slice(0, take).join('');
        }
      }

      const fontW = run.bold ? kwWeight : baseWeight;
      const effSize = (run.bold ? opts.size * 1.03 : opts.size) * fitScale;
      ctx.font = `${fontW} ${effSize.toFixed(1)}px ${family}`;
      const runW = run.width * fitScale;
      const drawW = drawStr === run.text ? runW : ctx.measureText(drawStr).width;
      const optOff = getOpticalMiddle(ctx, effSize);
      const fillCol = run.color ?? opts.baseColor;

      if (run.bounce && animate && run.spanId >= 0) {
        const b = evalKeywordBounce(clock, run.spanId);
        const cx = curX + drawW * 0.5;
        const cy = lineY + b.dy;
        ctx.save();
        ctx.translate(cx, cy);
        if (Math.abs(b.rot) > 0.0005) ctx.rotate(b.rot);
        ctx.scale(b.sx, b.sy);
        ctx.textAlign = 'center';
        if (opts.keywordHaloColor) {
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.strokeStyle = opts.keywordHaloColor;
          ctx.lineWidth = Math.max(1.8, effSize * 0.17);
          ctx.strokeText(drawStr, 0, optOff);
        }
        ctx.fillStyle = fillCol;
        ctx.fillText(drawStr, 0, optOff);
        ctx.restore();
      } else {
        ctx.textAlign = 'left';
        if (run.bold && opts.keywordHaloColor) {
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.strokeStyle = opts.keywordHaloColor;
          ctx.lineWidth = Math.max(1.8, effSize * 0.17);
          ctx.strokeText(drawStr, curX, lineY + optOff);
        }
        ctx.fillStyle = fillCol;
        ctx.fillText(drawStr, curX, lineY + optOff);
      }

      curX += runW;
    }
  }

  ctx.restore();
  return { lineCount, totalH, maxLineW };
}
