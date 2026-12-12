// Illustrated signs for the beach stall. Rasterize once in logical 100 × 100 units.
// All captions and numbers stay live; the canvas cache is independent of the viewport.
import { makeCanvas } from '../../platform/index';
import { roundRectPath, type BrimSpriteKit } from './spriteKit';

type Ctx = CanvasRenderingContext2D;
type Ink = string | CanvasGradient;
type Motif = 'stall' | 'island' | 'calendar';
const stamps: Partial<Record<Motif, HTMLCanvasElement>> = {};

function shade(c: Ctx, top: number, bottom: number, a: string, b: string): CanvasGradient {
  const g = c.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  return g;
}

function paint(c: Ctx, fill: Ink, edge?: string, width = 1.3): void {
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = width;
    c.stroke();
  }
  c.fillStyle = fill;
  c.fill();
}

function rect(c: Ctx, x: number, y: number, w: number, h: number, r: number, ink: Ink): void {
  roundRectPath(c, x, y, w, h, r);
  paint(c, ink);
}

function oval(c: Ctx, x: number, y: number, w: number, h: number, ink: Ink): void {
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  paint(c, ink);
}

function palm(c: Ctx): void {
  c.beginPath();
  c.moveTo(41, 67);
  c.bezierCurveTo(43, 55, 38, 42, 33, 32);
  c.lineTo(39, 29);
  c.quadraticCurveTo(55, 48, 54, 67);
  paint(c, shade(c, 33, 65, '#955133', '#dd8b48'), '#ad632e', 2);
  c.strokeStyle = '#a75a32';
  c.lineWidth = 2.3;
  for (const [x, y] of [[40, 44], [43, 52], [44, 61]]) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + 7, y - 3);
    c.stroke();
  }
  for (const [angle, scale, hi, low] of [
    [-2.76, .87, '#a7df51', '#1b9b63'], [-1.97, .69, '#c3ed69', '#52b949'],
    [-.46, .88, '#bde956', '#54ad35'], [.40, 1, '#82d84b', '#188653'],
    [2.49, .91, '#8ae34c', '#199258'], [1.58, .71, '#c4ed53', '#5db631'],
  ] as const) {
    c.save();
    c.translate(36, 32);
    c.rotate(angle);
    c.scale(scale, scale);
    c.beginPath();
    c.moveTo(-1, 0);
    c.bezierCurveTo(9, -17, 26, -14, 35, 4);
    c.quadraticCurveTo(30, 2, 23, 3);
    c.lineTo(19, -1);
    c.lineTo(20, 4);
    c.quadraticCurveTo(8, 7, -1, 0);
    paint(c, shade(c, -11, 4, hi, low), '#489845', 1.8);
    c.beginPath();
    c.moveTo(3, -1);
    c.quadraticCurveTo(17, -9, 30, 0);
    c.strokeStyle = '#e2ff957f';
    c.lineWidth = 1.9;
    c.stroke();
    c.restore();
  }
  oval(c, 36, 34, 5, 5, '#994e27');
  oval(c, 43, 33, 4, 4, '#c27131');
  oval(c, 35, 32, 2, 1.7, '#ffd176');
}

function island(c: Ctx): void {
  oval(c, 50, 78, 46, 16, '#459bb1');
  oval(c, 50, 75, 47, 16, shade(c, 63, 90, '#66eced', '#30c4d3'));
  oval(c, 50, 74, 40, 12, '#dcffff');
  oval(c, 49, 70, 35, 13, '#e7a74d');
  c.beginPath();
  c.moveTo(13, 71);
  c.bezierCurveTo(20, 49, 72, 42, 85, 72);
  c.bezierCurveTo(76, 81, 23, 83, 13, 71);
  paint(c, shade(c, 52, 79, '#ffed94', '#ffbf56'));
  rect(c, 67, 32, 4.2, 34, 2, '#a4613d');
  c.beginPath();
  c.moveTo(69, 35);
  c.bezierCurveTo(78, 31, 84, 38, 94, 35);
  c.lineTo(88, 43);
  c.lineTo(93, 50);
  c.bezierCurveTo(86, 54, 77, 45, 69, 49);
  paint(c, shade(c, 34, 50, '#ff9374', '#ee5240'), '#bd5c3a');
  oval(c, 69, 33, 3.3, 3.3, '#ffc557');
  for (const [x, y, r] of [[29, 63, 9], [23, 66, 6], [57, 61, 7], [63, 65, 6]]) {
    oval(c, x, y, r, r * .82, shade(c, y - r, y + r, '#b8e450', '#479846'));
  }
  palm(c);
  for (const [x, y] of [[35, 70], [45, 74], [56, 73], [65, 69]]) oval(c, x, y, 2.8, 1.9, '#d38543');
  oval(c, 17, 78, 7, 1.7, '#f4fffb');
  oval(c, 70, 85, 8, 1.6, '#ecffff');
  oval(c, 32, 87, 3, 1.3, '#ecffff');
}

function calendar(c: Ctx, kit: BrimSpriteKit): void {
  rect(c, 10, 17, 81, 76, 14, '#b85939');
  rect(c, 10, 16, 81, 74, 13, '#f18a62');
  rect(c, 12, 20, 77, 66, 11, '#dfad76');
  rect(c, 13, 20, 75, 62, 11, '#ffe1ab');
  rect(c, 12, 16, 77, 63, 11, shade(c, 43, 79, '#fffdf3', '#fff0ce'));
  rect(c, 9, 14, 83, 29, 11, shade(c, 14, 43, '#ff9174', '#f35148'));
  rect(c, 9, 32, 83, 11, 3, '#f45349');
  rect(c, 13, 42, 75, 3, 1.5, '#cb4a373d');
  for (const x of [29, 71]) {
    oval(c, x, 29, 7.7, 6, '#ab4033');
    rect(c, x - 5, 4, 10, 28, 5, '#885133');
    rect(c, x - 4, 4, 8, 25, 4, shade(c, 4, 29, '#fff2ab', '#ffba41'));
    rect(c, x - 2.5, 6, 3, 14, 1.5, '#fff7d5');
  }
  for (const x of [21, 73]) {
    for (const y of [51, 64]) rect(c, x, y, 7, 6.5, 2, '#e5c59a');
  }
  kit.drawContain(c, 'icon_star_filled', 50, 60, 36, 35, -.08);
  kit.drawContain(c, 'vfx_pt_star_gold', 87, 72, 20, 21);
  kit.drawContain(c, 'vfx_pt_star_gold', 79, 84, 10, 11);
}

function stall(c: Ctx, kit: BrimSpriteKit): void {
  for (const x of [17, 75]) {
    rect(c, x, 29, 8, 61, 3, '#975027');
    rect(c, x + 1, 33, 4.8, 51, 2, '#ffc16d');
  }
  rect(c, 16, 32, 67, 31, 3, shade(c, 36, 59, '#7b3c24', '#de8150'));
  rect(c, 24, 36, 51, 26, 3, '#984636');
  kit.drawContain(c, 'sku_berry_cake', 35, 50, 24, 21, -.04);
  kit.drawContain(c, 'sku_blue_mojito', 62, 47, 25, 28, .11);
  rect(c, 15, 62, 70, 30, 6, '#995535');
  rect(c, 17, 61, 66, 28, 5, shade(c, 62, 89, '#dd7b38', '#ffbd5b'));
  for (let i = 0; i < 5; i++) rect(c, 26 + 12 * i, 66, 2, 20, 1, '#c06a37');
  rect(c, 9, 58, 82, 10, 5, '#a25029');
  rect(c, 8, 57, 84, 8, 4, shade(c, 57, 65, '#fff2a5', '#eda64a'));
  rect(c, 32, 69, 36, 17, 8.5, '#c06b3f');
  rect(c, 32, 68, 36, 16, 8, '#fff3cc');
  kit.drawContain(c, 'icon_leaf_mint', 50, 76, 15, 13, -.4);

  // A rounded striped sunshade, with a scalloped valance and a shadow under each fold.
  const folds = 7;
  for (let i = 0; i < folds; i++) {
    const left = 6 + i * 88 / folds;
    const right = 6 + (i + 1) * 88 / folds;
    const a = 15 + i * 70 / folds;
    const b = a + 10;
    c.beginPath();
    c.moveTo(left - .2, 30);
    c.lineTo(a - .2, 10);
    c.quadraticCurveTo((a + b) / 2, 7, b + .2, 10);
    c.lineTo(right + .2, 30);
    c.closePath();
    paint(c, i % 2 ? shade(c, 9, 30, '#fff2ca', '#fffdf0') : shade(c, 9, 31, '#eb5042', '#ff9273'));
    c.beginPath();
    c.moveTo(left, 30);
    c.lineTo(right, 30);
    c.bezierCurveTo(right + .6, 45, left - .6, 45, left, 30);
    paint(c, i % 2 ? shade(c, 30, 42, '#fff6d7', '#f0b972') : shade(c, 30, 42, '#ff7350', '#d3413a'));
  }
  rect(c, 14, 7, 72, 5, 2.5, shade(c, 7, 12, '#fff39d', '#ffb439'));
  kit.drawContain(c, 'vfx_pt_mint_leaf', 83, 82, 25, 26, .3);
  kit.drawContain(c, 'vfx_pt_mint_leaf', 91, 84, 14, 20, 1.13);
}

export function drawLobbyMotif(c: Ctx, kit: BrimSpriteKit, name: Motif, x: number, y: number, size: number, angle: number) {
  let stamp = stamps[name];
  if (!stamp && kit.isReady()) {
    const side = name === 'stall' ? 288 : 204;
    const canvas = makeCanvas(side, side);
    const surface = canvas.getContext('2d')!;
    surface.scale(side / 100, side / 100);
    surface.lineJoin = surface.lineCap = 'round';
    if (name === 'stall') stall(surface, kit);
    else if (name === 'calendar') calendar(surface, kit);
    else island(surface);
    stamp = stamps[name] = canvas;
  }
  if (!stamp) return;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.shadowColor = 'rgba(115,61,30,.22)';
  c.shadowOffsetY = 3;
  c.shadowBlur = 4;
  c.drawImage(stamp, -size / 2, -size / 2, size, size);
  c.restore();
}

// Foam-edged paper with the gift and tool silhouettes sitting across the edge.
export function drawChestCloud(c: Ctx, w: number, h: number, ready: boolean): void {
  c.save();
  c.scale(w / 360, h / 76);
  c.beginPath();
  c.moveTo(8, 38);
  c.bezierCurveTo(7, 20, 20, 7, 45, 10);
  c.bezierCurveTo(58, -1, 78, -1, 93, 7);
  c.bezierCurveTo(111, 7, 127, 0, 156, 4);
  c.bezierCurveTo(193, 9, 225, 0, 258, 5);
  c.quadraticCurveTo(279, 8, 294, 6);
  c.bezierCurveTo(323, -2, 344, 8, 345, 23);
  c.bezierCurveTo(364, 32, 357, 57, 343, 60);
  c.bezierCurveTo(336, 74, 311, 77, 293, 70);
  c.bezierCurveTo(263, 76, 246, 67, 218, 71);
  c.bezierCurveTo(179, 78, 148, 66, 112, 71);
  c.quadraticCurveTo(88, 75, 68, 70);
  c.bezierCurveTo(44, 78, 21, 73, 18, 64);
  c.bezierCurveTo(3, 63, -1, 48, 8, 38);
  c.closePath();
  c.save();
  c.shadowColor = 'rgba(77,64,38,.23)';
  c.shadowOffsetY = 5;
  c.shadowBlur = 8;
  paint(c, '#f7d897', ready ? '#ebb750' : '#d5c7a3', 3);
  c.restore();
  paint(c, shade(c, 4, 73, '#fffef6', ready ? '#ffe491' : '#fff1d6'), '#fffdfa', 3);
  c.clip();
  c.beginPath();
  c.moveTo(0, 51);
  c.bezierCurveTo(47, 46, 68, 67, 103, 63);
  c.bezierCurveTo(127, 60, 152, 65, 194, 63);
  c.bezierCurveTo(240, 60, 240, 72, 304, 60);
  c.quadraticCurveTo(339, 55, 360, 59);
  c.lineTo(360, 80);
  c.lineTo(0, 80);
  paint(c, ready ? '#ffc856' : '#b6e8db');
  c.restore();
}

function dockOutline(c: Ctx): void {
  c.beginPath();
  c.moveTo(3, 30);
  c.bezierCurveTo(3, 9, 17, 4, 37, 4);
  c.bezierCurveTo(73, 4, 110, -2, 142, 4);
  c.bezierCurveTo(163, 8, 166, 34, 155, 49);
  c.bezierCurveTo(147, 61, 130, 58, 107, 57);
  c.bezierCurveTo(71, 56, 48, 63, 20, 58);
  c.bezierCurveTo(7, 55, 1, 46, 3, 30);
  c.closePath();
}

// Thick, slightly sloped, rounded badges with an ivory rim and softly shaded underside.
export function drawDockBadge(c: Ctx, w: number, h: number, warm: boolean): void {
  c.save();
  c.scale(w / 164, h / 64);
  c.save();
  c.translate(0, 3.6);
  dockOutline(c);
  c.shadowColor = '#99562d46';
  c.shadowBlur = 6;
  c.shadowOffsetY = 3;
  paint(c, warm ? '#de8b34' : '#c79257', warm ? '#d87831' : '#bb895c');
  c.restore();
  dockOutline(c);
  paint(c, shade(c, 3, 59, warm ? '#ffed98' : '#fffef7', warm ? '#ffc353' : '#ffeac1'), warm ? '#fff2b4' : '#fffdf4', 3.3);
  c.save();
  c.clip();
  c.beginPath();
  c.moveTo(0, 40);
  c.bezierCurveTo(39, 46, 45, 58, 108, 52);
  c.quadraticCurveTo(150, 50, 164, 41);
  c.lineTo(164, 69);
  c.lineTo(0, 69);
  paint(c, warm ? '#ffad3966' : '#e5ac5536');
  c.restore();
  c.beginPath();
  c.moveTo(65, 8);
  c.quadraticCurveTo(119, 3, 137, 8);
  c.strokeStyle = '#ffffff93';
  c.lineCap = 'round';
  c.lineWidth = 2;
  c.stroke();
  c.restore();
}

export function stitchAwning(c: Ctx, w: number, h: number): void {
  c.save();
  c.scale(w / 360, h / 108);
  c.beginPath();
  c.moveTo(54, 16);
  c.bezierCurveTo(126, 3, 245, 6, 305, 15);
  c.bezierCurveTo(367, 24, 369, 99, 300, 94);
  c.bezierCurveTo(215, 88, 154, 89, 54, 95);
  c.bezierCurveTo(-6, 98, -9, 24, 54, 16);
  c.lineCap = 'round';
  c.lineWidth = 1.75;
  c.setLineDash([4.3, 5.3]);
  c.strokeStyle = 'rgba(255,255,217,.72)';
  c.stroke();
  c.restore();
}
