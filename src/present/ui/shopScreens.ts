// The shop is a family of overlays on the live beach. Keep the 3D preview clear
// above the bottom sheet, including on short phones with a system home bar.
import { campaignTarget, milestones } from '../../core/career';
import { starChest } from '../../core/lobbyRewards';
import { CHAPTER_THEMES, TOTAL_LEVELS, LEVELS } from '../../core/levels';
import { OPENING } from '../../core/opening';
import { GUESTS, STAMPS_PER_GIFT } from '../../core/regulars';
import { FACILITIES, SHOP_NAMES, mastery, prerequisite, slotOpen, type Facility } from '../../core/shop';
import { SKU_BY_ID, SKU_LIST } from '../../core/skus';
import type { SafeArea } from '../../platform/index';
import { drawLobbyMotif } from './lobbyArt';
import type { HitRegion, MetaRenderState, drawSkuArt, drawStripedProgress, drawCtaSheen } from './metaScreens';
import { drawRoundedText, roundRectPath, type BrimSpriteId, type BrimSpriteKit } from './spriteKit';
import { easeOutBack, SpringScalar } from './uiMotion';

type Ctx = CanvasRenderingContext2D;
const brown = '#673e26';

function paint(ctx: Ctx, y: number, h: number, a: string, b: string) {
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, a);
  grad.addColorStop(1, b);
  return grad;
}

function slab(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, ink: string | CanvasGradient) {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = ink;
  ctx.fill();
}

// A soft ivory bevel and a warm undercut. The selected preview has a coral rim.
function ivory(ctx: Ctx, x: number, y: number, w: number, h: number, selected = false, r = Math.min(h / 2, w * .32)) {
  ctx.save();
  ctx.shadowColor = '#66340f46';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
  slab(ctx, x, y, w, h, r, '#e1ae7a');
  ctx.shadowColor = 'transparent';
  const tint = paint(ctx, y, h, '#fffefa', '#f6d9b6');
  tint.addColorStop(.11, '#fff4e2');
  tint.addColorStop(.87, '#ffefd7');
  slab(ctx, x, y, w, h - 1.3, r, tint);
  ctx.strokeStyle = selected ? '#ff7053' : '#fffef3b0';
  ctx.lineWidth = selected ? 3.2 : 1;
  ctx.stroke();
  ctx.restore();
}

// A fluted, pearly scallop. Shared by the account, purchase and receipt views.
export function drawShell(ctx: Ctx, x: number, y: number, w: number) {
  ctx.save();
  ctx.translate(x, y + w * .31);
  ctx.scale(w, w);
  ctx.shadowColor = '#a55b3d55';
  ctx.shadowOffsetY = 2;
  ctx.shadowBlur = 2;
  for (let i = -4; i <= 4; i++) {
    ctx.save();
    ctx.rotate(i * .256);
    const height = .76 - .013 * i * i;
    const rib = ctx.createLinearGradient(-.105, 0, .105, 0);
    rib.addColorStop(0, '#e35272');
    rib.addColorStop(.4, '#ffe4d8');
    rib.addColorStop(1, '#fa7792');
    ctx.beginPath();
    ctx.moveTo(-.035, .01);
    ctx.bezierCurveTo(-.04, -.18, -.22, -height, 0, -height);
    ctx.bezierCurveTo(.22, -height, .04, -.18, .035, .01);
    ctx.quadraticCurveTo(0, .07, -.035, .01);
    ctx.fillStyle = rib;
    ctx.fill();
    ctx.restore();
  }
  slab(ctx, -.13, -.04, .26, .09, .045, paint(ctx, -.04, .09, '#ffe5cf', '#ec8a7c'));
  ctx.restore();
}

function arrow(ctx: Ctx, x: number, y: number, size: number, right = false, color = brown) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(right ? -size : size, size);
  ctx.lineWidth = .46;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(.31, -.67);
  ctx.lineTo(-.36, 0);
  ctx.lineTo(.31, .67);
  ctx.stroke();
  ctx.restore();
}

function letter(ctx: Ctx, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-.16);
  ctx.scale(size, size);
  ctx.shadowColor = '#77402266';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  slab(ctx, -.46, -.32, .92, .64, .08, paint(ctx, -.32, .64, '#ffc467', '#ffdf9c'));
  ctx.beginPath();
  ctx.moveTo(-.43, -.28);
  ctx.lineTo(.43, -.28);
  ctx.quadraticCurveTo(0, .43, -.43, -.28);
  ctx.fillStyle = '#ffe8b5';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  for (const [px, py, r] of [[0, .09, .095], [-.105, -.034, .04], [0, -.09, .047], [.105, -.034, .04]]) {
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fillStyle = '#dc831d';
    ctx.fill();
  }
  ctx.restore();
}

function heart(ctx: Ctx, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.beginPath();
  ctx.moveTo(0, -.25);
  ctx.bezierCurveTo(-.3, -.74, -.94, -.16, 0, .45);
  ctx.bezierCurveTo(.94, -.16, .3, -.74, 0, -.25);
  ctx.fillStyle = paint(ctx, -.42, .85, '#ff9caa', '#ed484b');
  ctx.fill();
  ctx.restore();
}

function canopy(ctx: Ctx, x: number, y: number, side: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(side / 100, side / 100);
  ctx.rotate(.12);
  ctx.shadowColor = '#82441e54';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  slab(ctx, -4, -42, 8, 88, 4, paint(ctx, -38, 80, '#ffbe5c', '#ae5b24'));
  slab(ctx, -6, 14, 12, 8, 4, '#ffe2a9');
  for (let j = -3; j <= 3; j++) {
    const x0 = j * 14 - 7;
    const y0 = -8 - j * j * .78;
    ctx.beginPath();
    ctx.moveTo(0, -39);
    ctx.quadraticCurveTo(x0 * .92, -35, x0, y0);
    ctx.bezierCurveTo(x0 - .5, y0 + 15, x0 + 14.5, y0 + 15, x0 + 14, y0);
    ctx.quadraticCurveTo((x0 + 14) * .92, -35, 0, -39);
    ctx.fillStyle = j % 2 ? paint(ctx, -39, 41, '#fffaf2', '#ffe1a6') : paint(ctx, -39, 38, '#fff5df', color);
    ctx.fill();
  }
  slab(ctx, -5, -46, 10, 10, 5, paint(ctx, -46, 10, '#ffe569', '#ef8719'));
  ctx.restore();
}

const progress = new SpringScalar(0);
let lastDraw = 0;

export function drawShop(
  ctx: Ctx, W: number, H: number, safe: SafeArea, kit: BrimSpriteKit,
  st: MetaRenderState, hits: HitRegion[], skuArt: typeof drawSkuArt,
  striped: typeof drawStripedProgress, sheen: typeof drawCtaSheen,
) {
  const shop = st.progress.shop;
  const cx = W / 2;
  const pad = W * .032;
  const top = Math.max(safe.top + 6, H * .041);
  const bottom = H - Math.max(safe.bottom + 6, H * .018);
  const s = Math.min(1.1, W / 390, H / 728);
  const n = (v: number) => Math.round(v).toLocaleString('en-US');

  function text(copy: string, x: number, y: number, size: number, maxWidth: number, color = brown) {
    drawRoundedText(ctx, copy, x, y, { size, maxWidth, color, weight: 900,
      shadowColor: color === '#fff' ? '#006a6170' : '#fff9ed', shadowBlur: 1.4, shadowY: 1.2 });
  }
  function button(id: string, x: number, y: number, w: number, h: number, draw: () => void, payload?: string | number) {
    const key = payload === undefined || id === 'open_book' ? id : id + ':' + payload;
    st.motion.withButtonTransform(ctx, key, x, y, draw);
    hits.push({ id, payload, x: x - w / 2, y: y - h / 2, w, h });
  }
  function badge(x: number, y: number, copy: string) {
    const w = Math.max(21, copy.length * 10 + 4);
    slab(ctx, x - w / 2, y - 10, w, 21, 11, '#f36a50');
    ctx.strokeStyle = '#fff4dc';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    text(copy, x, y, 12, w - 4, '#fff');
  }
  function account(x: number, y: number, w: number, h: number) {
    ivory(ctx, x, y - h / 2, w, h);
    drawShell(ctx, x + w * .22, y, Math.min(h * .83, w * .34));
    text(n(shop.shells), x + w * .663, y, h * .50, w * .495);
  }
  function action(id: string, y: number, h: number, copy: string, sub?: string, price?: number, disabled = false) {
    const w = Math.min(370, W * .85);
    button(id, cx, y, w, h, () => {
      ivory(ctx, cx - w / 2, y - h / 2, w, h);
      const rim = Math.max(3, h * .048);
      if (disabled) kit.drawPill(ctx, 'pill_setting_value_beige', cx - w / 2 + rim, y - h / 2 + rim, w - 2 * rim, h - 2 * rim);
      else {
        if (w / h <= 4.4) {
          kit.drawPill(ctx, 'cta_primary_teal_arched', cx - w / 2 + 2, y - h / 2 + 2, w - 4, h - 4, .29);
        } else {
          kit.drawStripedFill(ctx, 'bar_loading_fill_stripe', cx - w / 2 + rim, y - h / 2 + rim, w - 2 * rim, h - 2 * rim);
        }
        sheen(ctx, cx - w / 2, y - h / 2, w, h, st.clock);
      }
      const dual = sub || price != null;
      const color = disabled ? '#956138' : '#fff';
      text(copy, cx, y - h * (dual ? .15 : .026), Math.min(33 * s, h * (dual ? .341 : .40)), w * .79, color);
      if (dual) {
        const dy = y + h * .193;
        if (price != null) drawShell(ctx, cx - h * (price > 999 ? .418 : .35), dy, h * .33);
        text(sub ?? n(price!), cx + (price != null ? h * .17 : 0), dy, h * (price != null ? .25 : .199), w * .65, color);
      }
    });
  }

  function home() {
    // Keep the name, shell balance and gear to the left of the WeChat capsule.
    const h = Math.min(W * .08, 33);
    const y = top + h / 2;
    const barW = W * .345;
    const star = starChest(st.totalStars, st.starChestTier);
    const ready = milestones({ ...st, career: st.progress.career }).some(m => m.ready);
    button('open_leaderboard', pad + barW / 2, y, barW, h + 8, () => {
      ivory(ctx, pad, top, barW, h);
      const ax = pad + h * .47;
      ivory(ctx, ax - h * .645, y - h * .645, h * 1.29, h * 1.29, false, h);
      kit.drawContain(ctx, 'icon_player_avatar_hat', ax, y, h * 1.43, h * 1.43, -.08);
      text(SHOP_NAMES[shop.tier - 1], pad + barW * .526, y, h * .455, barW * .46);
      slab(ctx, pad + barW * .766, y - h * .312, barW * .213, h * .624, h / 2, '#ffdd95');
      text('Lv.' + shop.tier, pad + barW * .87, y, h * .39, barW * .188);
      if (ready) badge(ax + h * .51, y - h * .48, '领');
    });
    account(W * .395, y, W * .173, h);
    const gearX = W * .622;
    button('open_pause', gearX, y, h + 7, h + 8, () => {
      kit.drawContain(ctx, 'btn_gear_circle_base', gearX, y, h * 1.14, h * 1.14);
      kit.drawContain(ctx, 'icon_gear_settings', gearX, y, h * .68, h * .68);
    });

    const wing = Math.min(W * .163, H * .081, 70);
    const first = Math.max(Math.max(H * .117, top + h + 16) + wing / 2,
      H * .115 + wing * .185 + (h + 7) * .5 + 3);
    const second = first + wing * 1.16;
    const left = pad + wing / 2;
    const right = W - left;
    function side(id: string, x: number, cy: number, copy: string, icon?: BrimSpriteId, tag?: string) {
      const y = cy + 1.5 * Math.sin(st.clock * 2.2 + x + cy);
      button(id, x, y, wing + 6, wing + 6, () => {
        kit.drawContain(ctx, 'wing_circle_base', x, y, wing * 1.06, wing * 1.06);
        const iy = y - wing * .142;
        if (icon) kit.drawContain(ctx, icon, x, iy, wing * .69, wing * .535);
        else if (id === 'shop_build') drawLobbyMotif(ctx, kit, 'stall', x, iy, wing * .62, -.058);
        else letter(ctx, x, iy, wing * .66);
        text(copy, x, y + wing * .262, wing * .215, wing * .80);
        if (tag) badge(x + wing * .32, y - wing * .326, tag);
      }, id === 'open_book' && st.bookTab === 'guests' ? 'skus' : undefined);
    }
    side('shop_build', left, first, '装修');
    side('open_book', left, second, '图鉴', 'icon_book_leaf');
    side('shop_guests', right, first, '常客');
    side('open_jukebox', right, second, '唱片', 'icon_vinyl_disc_note', st.unlockedItem ? '新' : '');

    // Keep reward controls compact and independent from the four main destinations.
    const claimY = first - wing * .185;
    const chestW = W * .267;
    button('claim_star_chest', W * .375, claimY, chestW, h + 7, () => {
      const x = W * .375 - chestW * .5;
      ivory(ctx, x, claimY - h / 2, chestW, h);
      kit.drawContain(ctx, 'icon_milestone_gift_7d', x + h * .47, claimY, h * 1.13, h * 1.13, -.14);
      const tw = chestW - h * 1.41;
      const tx = x + h * 1.10;
      kit.drawContain(ctx, 'icon_star_filled', tx + 6, claimY - 5, 15, 15);
      text(star.finished ? '已领完' : star.ready ? '领取' : star.count + '/' + star.needed,
        tx + tw * .62, claimY - h * .148, h * .39, tw - 14, star.ready ? '#d9482c' : brown);
      striped(ctx, kit, tx, claimY + h * .12, tw, h * .28, st.motion.chestBar.value);
    });
    const supplyX = W * .63;
    button('claim_supply', supplyX, claimY, W * .19, h + 7, () => {
      ivory(ctx, supplyX - W * .092, claimY - h / 2, W * .184, h);
      kit.drawContain(ctx, 'icon_supply_bag', supplyX - W * .054, claimY, h * .94, h * .94, -.1);
      text('补给', supplyX + W * .028, claimY, h * .405, W * .091);
      if (!st.supplyClaimedToday || st.pendingToolSets) badge(supplyX + W * .075, claimY - h * .43,
        st.supplyClaimedToday ? '+' + Math.min(99, st.pendingToolSets) : '领');
    });

    const foot = Math.min(W * .128, H * .064);
    const dockW = W * .88;
    const subW = (dockW - 12) / 2;
    for (const daily of [false, true]) {
      const x = cx + (daily ? 1 : -1) * (subW / 2 + 6);
      const y = bottom - foot / 2;
      button(daily ? 'open_daily' : 'open_levels', x, y, subW, foot, () => {
        ivory(ctx, x - subW / 2, y - foot / 2, subW, foot);
        drawLobbyMotif(ctx, kit, daily ? 'calendar' : 'island', x - subW * .259, y, foot * .78, -.08);
        text(daily ? '每日挑战' : '海岛百关', x + subW * .10, y - foot * .132, foot * .372, subW * .53);
        const note = daily ? st.progress.rounds[999] ? '继续挑战' : st.dailyPlayedToday ? '已打卡' : '首胜 ×2'
          : st.completedIds.size + ' / ' + TOTAL_LEVELS;
        text(note, x + subW * .10, y + foot * .219, foot * .239, subW * .53, '#167b69');
      });
    }
    const { id, mode } = campaignTarget(st.completedIds, st.levelStars);
    const journal = st.progress.rounds[id];
    const title = mode === 'finished' ? '每日挑战' : journal ? journal.lost ? '继续解围' : '继续营业'
      : mode === 'perfect' ? '挑战三星' : '开始营业';
    const chapter = CHAPTER_THEMES[Math.floor((id - 1) / 5)];
    const sub = mode === 'finished' ? '百关三星 · 圆满收官' : '第 ' + id + ' 关 · ' + (journal ? '已走 ' + journal.moves + ' 步' : chapter);
    const ctaH = Math.min(98, W * .24, H * .116);
    const ctaTop = bottom - foot - ctaH - 12;
    action('start_play', ctaTop + ctaH / 2, ctaH, title, sub);
    if (st.streak) {
      kit.drawPill(ctx, 'tag_streak_coral', cx + W * .202, ctaTop - 5, 82, 31);
      text(st.streak + '连胜', cx + W * .202 + 48, ctaTop + 9, 13, 50, '#fff');
    }
    if (shop.notice && !st.bannerToast) {
      const w = Math.min(W * .72, shop.notice.length * 14 + 38);
      ivory(ctx, cx - w / 2, ctaTop - 42, w, 31);
      text(shop.notice, cx, ctaTop - 27, 13.5, w - 23);
    }
  }

  function header() {
    const h = 38 * s;
    const y = top + h * .5;
    button('shop_back', pad + h / 2, y, h + 6, h + 7, () => {
      ivory(ctx, pad, top, h, h, false, h);
      arrow(ctx, pad + h / 2, y, h * .3);
    });
    const x = pad + h + 10;
    if (shop.page === 'menu') {
      ivory(ctx, x, top + 1, 118 * s, h - 2);
      text('招牌菜单', x + 59 * s, y, h * .46, 103 * s);
    }
    if (shop.page === 'build') {
      const w = 84 * s;
      account(x, y, w, h * .88);
      const bx = x + w + 8;
      const bw = Math.min(109 * s, W * .67 - bx);
      button('shop_menu', bx + bw / 2, y, bw, h, () => {
        ivory(ctx, bx, top + 2, bw, h - 4);
        kit.drawContain(ctx, 'icon_crown_gold', bx + bw * .18, y, h * .55, h * .55);
        text('招牌菜单', bx + bw * .606, y, h * .37, bw * .624);
      });
    }
  }

  const menu = shop.page === 'menu';
  const sheetH = H * (menu ? .447 : .411);
  const sheetY = H - sheetH;
  const inside = bottom - sheetY;
  const gap = 9 * s;
  const cellW = (W - pad * 2 - 2 * gap) / 3;
  const column = (i: number) => pad + cellW * .5 + i * (cellW + gap);
  function styleIcon(id: Facility, i: number, x: number, y: number, size: number) {
    const wood = ['#ce7d39', '#8f5940', '#e3c6a2'][i];
    const tone = ['#20bd9a', '#fc534b', '#ffbd2d'][i];
    const light = ['#ffba31', '#ff8162', '#54d4b3'][i];
    if (id === 'umbrella') return canopy(ctx, x, y, size, tone);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 100, size / 100);
    ctx.shadowColor = '#7f472939';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 2;
    const plank = (x: number, y: number, w: number, h: number, base = wood) =>
      slab(ctx, x, y, w, h, 5, paint(ctx, y, h, '#ffe9bf', base));
    if (id === 'lights' || id === 'lantern') {
      ctx.beginPath();
      ctx.moveTo(-46, -32);
      ctx.quadraticCurveTo(0, 4, 46, -32);
      ctx.strokeStyle = '#a26635';
      ctx.lineWidth = 4;
      ctx.stroke();
      const swing = id === 'lights' ? 1 : 0;
      for (let k = -swing; k <= swing; k++) {
        const w = swing ? 25 : 47;
        const cy = -6 - 10 * k * k;
        plank(k * 33 - 7, cy - 12, 14, 15, '#bf642c');
        slab(ctx, k * 33 - w * .5, cy, w, w, w * .5, paint(ctx, cy, w, '#fff9bf', light));
        kit.drawContain(ctx, 'vfx_pt_star_gold', k * 33 + w * .25, cy + 7, 16, 16);
      }
    } else if (id === 'sign') {
      plank(-5, -45, 10, 90);
      plank(-42, -35, 84, 55, tone);
      slab(ctx, -35, -29, 70, 42, 5, tone);
      kit.drawContain(ctx, 'icon_leaf_mint', -16, -7, 30, 32);
      for (let l = 0; l < 3; l++) slab(ctx, 4, -19 + l * 9, 22, 4, 2, '#fff2cc');
    } else if (id === 'planter' || id === 'garden') {
      for (let d = -1; d <= 1; d++) kit.drawContain(ctx, 'icon_leaf_mint', d * 20, -18 + d * d * 7, 35, 48, d * .68);
      plank(-30, 4, 60, 35, tone);
      plank(-36, -4, 72, 13, tone);
      drawShell(ctx, 0, 21, 20);
    } else if (id === 'vinyl' || id === 'stage' || id === 'roof') {
      plank(-40, 20, 80, 16, tone);
      if (id === 'roof') drawLobbyMotif(ctx, kit, 'stall', 0, -8, 72, 0);
      else kit.drawContain(ctx, 'icon_vinyl_disc_note', 0, -8, 71, 65);
    } else if (id === 'shelf' || id === 'case') {
      const base = id === 'case' ? tone : wood;
      for (const dx of [-40, 32]) plank(dx, -30, 8, 64, base);
      for (const dy of [-38, 22]) plank(-45, dy, 90, 13, base);
      kit.drawContain(ctx, id === 'case' ? 'sku_berry_cake' : 'sku_blue_mojito', 0, -1, 55, 47);
    } else {
      const w = id === 'stool' ? 50 : 86;
      for (const dx of [-w * .41, w * .26]) plank(dx, -12, 11, 48);
      plank(-w * .44, 12, w * .88, 9);
      plank(-w * .5, -22, w, 16, id === 'seats' ? tone : wood);
      if (id === 'seats') kit.drawContain(ctx, 'sku_berry_cake', 0, -30, 30, 24);
      if (id === 'pier') for (const dx of [-34, 23]) plank(dx, -38, 11, 21);
    }
    ctx.restore();
  }

  function build() {
    const idx = Math.max(0, FACILITIES.findIndex(f => f.id === shop.selection));
    const f = FACILITIES[idx];
    const count = FACILITIES.length;
    if (shop.catalog) {
      text('全部装修', cx, sheetY + inside * .09, 21 * s, W * .7);
      const rh = inside * .16;
      FACILITIES.forEach((item, i) => {
        const x = column(i % 3);
        const y = sheetY + inside * .26 + rh * Math.floor(i / 3);
        const placed = shop.built[item.id] != null;
        const locked = st.completedIds.size < item.level;
        button('shop_build', x, y, cellW, rh - 3, () => {
          ivory(ctx, x - cellW / 2, y - rh / 2 + 2, cellW, rh - 5, item.id === f.id, 14);
          text(item.name, x, y - rh * .14, 14 * s, cellW - 11);
          if (placed) kit.drawContain(ctx, 'icon_check_green', x - 22, y + rh * .185, 13, 13);
          else if (!locked) drawShell(ctx, x - 20, y + rh * .175, 15);
          text(locked ? '通过' + item.level + '关' : placed ? '已装' : n(item.price), x + (locked ? 0 : 7), y + rh * .184,
            Math.min(12 * s, rh * .24), cellW - 18, locked ? '#996d4d' : '#13856e');
        }, item.id);
      });
      return;
    }
    const titleY = sheetY + inside * .112;
    for (const direction of [-1, 1]) {
      const x = cx + direction * W * .395;
      button('shop_build', x, titleY, 47 * s, 46 * s, () => {
        ivory(ctx, x - 18 * s, titleY - 18 * s, 36 * s, 36 * s, false, 19 * s);
        arrow(ctx, x, titleY, 10 * s, direction > 0);
      }, FACILITIES[(idx + direction + count) % count].id);
    }
    button('shop_catalog', cx, titleY, W * .60, inside * .17, () => {
      text(f.name, cx, titleY - 2, 26 * s, W * .34);
      for (const d of [-1, 1]) kit.drawContain(ctx, 'icon_leaf_mint', cx + d * W * .204, titleY - 1, 24 * s, 24 * s, d * .58);
      text('全部装修  ' + (idx + 1) + ' / ' + count, cx, titleY + inside * .072, 12 * s, W * .48, '#9e653c');
    });
    const owned = shop.built[f.id];
    const cardH = inside * .395;
    const cardY = sheetY + inside * .254;
    f.styles.forEach((name, i) => {
      const x = column(i);
      button('shop_style', x, cardY + cardH / 2, cellW, cardH, () => {
        ivory(ctx, x - cellW / 2, cardY, cellW, cardH, i === shop.style, 23 * s);
        styleIcon(f.id, i, x, cardY + cardH * .392, Math.min(cellW * .87, cardH * .71));
        text(name, x, cardY + cardH * .84, 17 * s, cellW * .88);
        if (owned === i) kit.drawContain(ctx, 'icon_check_green', x + cellW * .326, cardY + 14, 23 * s, 23 * s);
      }, i);
    });
    const locked = st.completedIds.size < f.level;
    const need = !locked && prerequisite(f.id, shop.built);
    const short = !need && owned == null && shop.shells < f.price;
    const placed = owned === shop.style;
    text(f.note, cx, sheetY + inside * .715, 13.8 * s, W * .86, '#91552d');
    const copy = locked ? '通过 ' + f.level + ' 关后解锁' : need ? '先建' + need.name : short ? '还差 ' + n(f.price - shop.shells) + ' 贝壳'
      : placed ? '已换上' : owned != null ? '免费换上' : '购买并换上';
    action('shop_buy', sheetY + inside * .88, inside * .24, copy, undefined, !need && owned == null ? f.price : undefined, locked || short || placed);
  }

  function dishes() {
    const sku = shop.dish;
    const sold = st.skuServedCounts[sku] ?? 0;
    const stats = mastery(sold);
    const y = (u: number) => sheetY + inside * u;
    const picking = shop.picking;
    const available = slotOpen(shop.slot, shop.built, st.completedIds.size);
    const title = SKU_BY_ID[sku].name;
    const titleSize = (picking ? 21 : 28) * s;
    const medals: BrimSpriteId[] = ['icon_star_empty', 'icon_leaf_mint', 'intro_seal_double_leaf',
      'intro_seal_crown', 'icon_crown_gold', 'icon_trophy_shell'];
    const width = Math.min(W * .64, title.length * titleSize);
    const tx = cx + titleSize * .65;
    const medalX = tx - width / 2 - titleSize * .86;
    kit.drawContain(ctx, medals[stats.rank], medalX, y(.098), titleSize * 1.25, titleSize);
    if (stats.rank === 5) kit.drawContain(ctx, 'vfx_pt_star_gold', medalX - titleSize * .47, y(.068), titleSize * .48, titleSize * .48);
    text(title, tx, y(.098), titleSize, width);
    const boxes = n(sold) + (stats.rank < 5 ? ' / ' + stats.goal : '');
    text(stats.title + ' · 打包 ' + boxes + ' 盒', cx, y(.192), 15 * s, W * .8);
    const barH = inside * .053;
    progress.setTarget(Math.min(1, sold / stats.goal));
    progress.step(st.clock - lastDraw);
    lastDraw = st.clock;
    striped(ctx, kit, W * .13, y(.26) - barH / 2, W * .72, barH, progress.value);
    kit.drawContain(ctx, 'icon_star_filled', W * .85, y(.26), barH * 1.42, barH * 1.42);
    const cap = picking ? '选一道美食' : '招牌展示位';
    text(cap, W * .195, y(.347), 16.5 * s, W * .31);
    text(stats.rank < 5 ? '下一级 · ' + stats.reward : stats.reward, W * .711, y(.347), 12.8 * s, W * .47, '#a36431');
    if (picking) {
      const step = (W - pad * 2) / 8;
      const h = Math.min(inside * .188, step * 1.25);
      SKU_LIST.forEach((item, i) => {
        const x = pad + ((i % 8) + .5) * step;
        const cy = y(.593) + (i < 8 ? -1 : 1) * (h + 4) / 2;
        const locked = st.skuServedCounts[item.id] < 1;
        button('shop_dish', x, cy, step, h, () => {
          ivory(ctx, x - step * .46, cy - h / 2, step * .92, h, sku === item.id, 10);
          ctx.save();
          if (locked) ctx.globalAlpha *= .49;
          skuArt(ctx, kit, item.id, x, cy, step * .79, h * .83, st.skuIcons);
          ctx.restore();
          if (shop.dishes.includes(item.id)) kit.drawContain(ctx, 'icon_check_green', x + step * .29, cy - h * .32, 13, 13);
        }, item.id);
      });
    } else {
      const h = inside * .34;
      shop.dishes.forEach((id, i) => {
        const x = column(i);
        const cy = y(.591);
        button('shop_slot', x, cy, cellW, h, () => {
          ivory(ctx, x - cellW / 2, cy - h / 2, cellW, h, shop.slot === i, 24 * s);
          if (id) skuArt(ctx, kit, id, x, cy, cellW * .86, h * .85, st.skuIcons);
          else if (slotOpen(i, shop.built, st.completedIds.size)) {
            text('+', x, cy - h * .12, 40 * s, cellW * .7, '#1da68e');
            text('选择招牌', x, cy + h * .205, 14 * s, cellW * .79);
          } else {
            kit.drawContain(ctx, i === 1 ? 'sku_locked_cup' : 'sku_locked_cocktail', x, cy - h * .12, cellW * .58, h * .52);
            text(['通关开启', '装修甜品柜', '装修饮品架'][i], x, cy + h * .248, 13 * s, cellW * .9);
          }
        }, i);
      });
    }
    const message = !available ? '先解锁展示位' : picking ? sold ? '确定换上' : '打包后可展示'
      : shop.dishes[shop.slot] ? '更换招牌' : '选择招牌';
    action(picking ? 'shop_equip' : 'shop_pick', y(.904), inside * .19, message, undefined, undefined, !available || (picking && !sold));
  }

  function opening() {
    const t = shop.intro;
    const guest = t >= OPENING.order && t < 9.14;
    const start = guest ? OPENING.order : t >= OPENING.invitation ? OPENING.invitation : OPENING.sign + .31;
    const end = guest ? 9.14 : t >= OPENING.invitation ? OPENING.end + .2 : OPENING.arrival;
    // Leave the establishing pan and the plate insert free of captions.
    button('intro_skip', pad + 36, top + 14, 78, 42, () => {
      slab(ctx, pad, top, 72, 28, 14, '#193b49a6');
      text('跳过', pad + 27, top + 14, 14, 39, '#fff');
      for (let i = 0; i < 2; i++) arrow(ctx, pad + 49 + 5 * i, top + 14, 6, true, '#fff');
    });
    const w = Math.min(390, W * .906);
    const h = Math.min(82 * s, H * .109);
    const y = bottom - h - H * .038;
    button('intro_next', cx, y + .5*h, w, h + 25, () => {
      if (t < start || t >= end) return;
      const enter = Math.min(1, (t - start)/.31);
      const exit = Math.min(1, (end - t)/.17);
      const [drink, cake] = LEVELS[0].quotas;
      const copy = guest ? '请打包 ' + drink.need + ' 盒特调和 ' + cake.need + ' 盒草莓蛋糕！'
        : t < OPENING.arrival ? '小螃蟹，帮我看看挂正了吗？' : '第一单来啦！一起打包吧！';
      const speaker = guest ? GUESTS.cat.name : '阿柴';
      ctx.save();
      ctx.globalAlpha *= Math.min(1, enter*1.9) * exit;
      ctx.translate(cx, y + 22*(1-easeOutBack(enter)) + 9*(1-exit));
      ivory(ctx, -w/2, 0, w, h, false, h*.42);
      const badgeX = (guest ? 1 : -1)*w*.312;
      ctx.save();
      ctx.translate(badgeX, 0);
      ctx.rotate(guest ? .048 : -.048);
      const labelW = 82*s;
      const labelH = 30*s;
      slab(ctx, -labelW/2, -labelH/2, labelW, labelH, labelH/2, guest ? '#18a991' : '#ffbc4b');
      const ink = guest ? '#fff' : '#71381b';
      const paw = (x: number, y: number, r: number) => {
        ctx.beginPath();
        ctx.arc((x-23)*s, y*s, r*s, 0, Math.PI*2);
        ctx.fillStyle = ink;
        ctx.fill();
      };
      paw(0, 3, 4.1); paw(-5, -2, 1.95); paw(0, -5, 1.95); paw(5, -2, 1.95);
      text(speaker, 8*s, 0, 17*s, 45*s, ink);
      ctx.restore();
      text(copy, 0, h*.523, 20.5*s, w*.86);
      ctx.save();
      ctx.translate(0, h*.822 + 1.25*Math.sin(t*7));
      ctx.rotate(Math.PI/2);
      arrow(ctx, 0, 0, 7*s, true, '#eb9544');
      ctx.restore();
      ctx.restore();
    });
  }

  function handover() {
    const guest = GUESTS[shop.guest];
    const line = guest.lines[STAMPS_PER_GIFT - 1];
    const w = W * .931;
    const x = cx - w / 2;
    const h = Math.min(H * .162, W * .365);
    const ctaH = H * .09;
    const y = bottom - h - ctaH - H * .022;
    const nameW = W * .221;
    ctx.save();
    ctx.translate(x, y);
    ivory(ctx, 0, 0, w, h, false, h * .413);
    const nameX = w * .063;
    kit.drawPill(ctx, 'btn_cta_yellow_stripe', nameX, -16, nameW, 36, .30);
    text(guest.name, nameX + nameW / 2, 1.5, 18 * s, nameW * .76);
    for (let i = 0; i < STAMPS_PER_GIFT; i++) heart(ctx, w * .368 + i * 22 * s, 10, 18 * s);
    const split = line.search(/[，！]/) + 1;
    const lines = split > 0 && split < line.length ? [line.slice(0, split), line.slice(split)] : [line];
    lines.forEach((copy, i) => text(copy, w * .5, h * (.55 + .246 * (i - (lines.length - 1) / 2)), 24 * s, w * .818));
    kit.drawContain(ctx, 'icon_leaf_mint', w * .901, h * .754, 28, 32, .48);
    ctx.restore();
    const label = shop.guest === 'red_panda' ? '摆在窗边' : '收下' + guest.gift;
    action('shop_gift', bottom - ctaH / 2, ctaH, label);
  }

  if (shop.page === 'lobby') return home();
  if (shop.page === 'intro') return opening();
  header();
  if (shop.page === 'guest') return handover();
  ivory(ctx, 0, sheetY, W, sheetH + 65, false, W * .106);
  slab(ctx, cx - 20 * s, sheetY + inside * .021, 40 * s, 5, 3, '#e8a352');
  if (menu) dishes();
  else build();
}
