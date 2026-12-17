// The shop is a family of overlays on the live beach. Keep the 3D preview clear
// above the bottom sheet, including on short phones with a system home bar.
import { campaignTarget, milestones } from '../../core/career';
import { starChest } from '../../core/lobbyRewards';
import { TOTAL_LEVELS, LEVELS, packTarget } from '../../core/levels';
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

export function drawShell(ctx: Ctx, kit: BrimSpriteKit, x: number, y: number, w: number) {
  kit.drawContain(ctx,'shop_shell',x,y,w,w,-.13);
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

const goalProgress = new SpringScalar(0);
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
    drawShell(ctx, kit, x + w * .19, y, Math.min(h * 1.06, w * .43));
    text(n(shop.shells), x + w * .67, y, h * .51, w * .54);
  }
  function action(id: string, y: number, h: number, copy: string, sub?: string, price?: number, disabled = false) {
    const w = Math.min(370, W * .85);
    const draw = () => {
      const start = id === 'start_play';
      if (!start) ivory(ctx, cx - w / 2, y - h / 2, w, h);
      const rim = Math.max(3, h * .048);
      if (disabled) kit.drawPill(ctx, 'pill_setting_value_beige', cx - w / 2 + rim, y - h / 2 + rim, w - 2 * rim, h - 2 * rim);
      else {
        if (start) {
          kit.drawPill(ctx, 'cta_primary_teal_arched', cx - w / 2, y - h / 2, w, h, .29);
        } else if (w / h <= 4.4) {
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
        if (price != null) drawShell(ctx, kit, cx - h * (price > 999 ? .418 : .35), dy, h * .33);
        text(sub ?? n(price!), cx + (price != null ? h * .17 : 0), dy, h * (price != null ? .25 : .199), w * .65, color);
      }
    };
    if (disabled) draw();
    else button(id, cx, y, w, h, draw);
  }

  function home() {
    const h = Math.min(W * .081, 34);
    const y = top + h / 2;
    const barW = W * .346;
    const star = starChest(st.totalStars, st.starChestTier);
    const ready = milestones({ ...st, career: st.progress.career }).some(m => m.ready);
    const active = shop.canBuild;
    const reveal = shop.reveal;
    const entrance = reveal ? Math.min(1, reveal.elapsed / .36) : 1;
    const fade = reveal ? Math.min(1, (2.8-reveal.elapsed) / .32) : 0;

    // A static nameplate, a balance with a help tip, and settings. All operable
    // controls end before the system menu on the right.
    ivory(ctx, pad, top, barW, h);
    const ax = pad + h * .47;
    ivory(ctx, ax - h * .645, y - h * .645, h * 1.29, h * 1.29, false, h);
    kit.drawContain(ctx, 'icon_player_avatar_hat', ax, y, h * 1.43, h * 1.43, -.08);
    text(SHOP_NAMES[shop.tier - 1], pad + barW * .528, y, h * .46, barW * .45);
    slab(ctx, pad + barW * .766, y - h * .312, barW * .213, h * .624, h / 2, '#ffdf96');
    text('Lv.' + shop.tier, pad + barW * .87, y, h * .39, barW * .19);
    button('shop_balance', W*.476, y, W*.184, h+7, () => account(W*.386, y, W*.18, h));
    const gearX = W * .622;
    button('open_pause', gearX, y, h + 7, h + 8, () => {
      kit.drawContain(ctx, 'btn_gear_circle_base', gearX, y, h * 1.14, h * 1.14);
      kit.drawContain(ctx, 'icon_gear_settings', gearX, y, h * .68, h * .68);
    });

    const wing = Math.min(W * .147, H * .069, 63);
    const first = Math.max(H * .12, top + h + 14) + wing / 2;
    const left = pad + wing / 2;
    const right = W - left;
    function side(id: string, x: number, row: number, copy: string, icon: BrimSpriteId, tag?: string) {
      const cy = first + row * (wing + 10);
      button(id, x, cy, wing + 6, wing + 6, () => {
        kit.drawContain(ctx, 'wing_circle_base', x, cy, wing * 1.08, wing * 1.08);
        const iy = cy - wing * .16;
        kit.drawContain(ctx, icon, x, iy, wing * .77, wing * .63, row === 0 ? -.055 : 0);
        text(copy, x, cy + wing * .263, Math.max(11, wing * .22), wing * .80);
        if (tag) badge(x + wing * .33, cy - wing * .37, tag);
      }, id === 'open_book' ? 'skus' : undefined);
    }
    side('open_book', left, 0, '图鉴', 'shop_album');
    side('shop_guests', left, 1, '常客', 'shop_mail', shop.hasGift ? '礼' : '');
    side('shop_menu', left, 2, '招牌', 'shop_sign');
    side('shop_rewards', right, 0, '奖励', 'shop_chest', star.ready || !st.supplyClaimedToday ? '领' : '');
    side('open_leaderboard', right, 1, '战绩', 'icon_trophy_shell', ready ? '领' : '');
    side('open_jukebox', right, 2, '唱片', 'icon_vinyl_disc_note', st.unlockedItem ? '新' : '');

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
    const target = campaignTarget(st.completedIds, st.levelStars);
    const retry = st.progress.retryId;
    const id = retry ?? target.id;
    const daily = !retry && target.mode === 'finished';
    const points = st.progress.stamina;
    const title = daily ? '每日挑战' : !points ? '看广告开局'
      : retry ? '重新挑战' : target.mode === 'perfect' ? '挑战三星' : '开始营业';
    const order = id === 999 ? '每日挑战' : id > 1100 ? '常客订单'
      : id > 1000 ? '新品试做' : '第 ' + id + ' 关';
    const sub = daily ? '百关三星 · 圆满收官' : order + ' · 今日体力 ' + points + '/3';
    const ctaH = Math.min(86, W * .211, H * .103);
    const ctaTop = bottom - foot - ctaH - 10*s;
    action('start_play', ctaTop + ctaH / 2, ctaH, title, sub);
    if (st.streak) {
      const x = cx+W*.301;
      kit.drawPill(ctx,'tag_streak_coral',x-36*s,ctaTop+2,74*s,26*s);
      text(st.streak+'连胜',x+4*s,ctaTop+14*s,12*s,49*s,'#fff');
    }
    const goal = shop.goal;
    const goalH = Math.min(W*.151,H*.071,65);
    const goalW = Math.min(373, W*.864);
    const gx = (W-goalW)/2;
    const gy = ctaTop - goalH*.5 - 11*s;
    const pulse = .5+.5*Math.sin(st.clock*4.3);
    const art: BrimSpriteId = goal ? `shop_${goal.id}` : 'shop_tools';
    button('shop_build', cx, gy, goalW, goalH, () => {
      ctx.save();
      if (active) {
        ctx.shadowColor='#ffd962'; ctx.shadowBlur=10+pulse*11;
        slab(ctx, gx-2, gy-goalH*.5-2, goalW+4, goalH+4, goalH*.52, '#ffd267');
        ctx.shadowColor='transparent';
      }
      ivory(ctx, gx, gy-goalH*.5,goalW,goalH);
      const picX=gx+goalH*.56;
      kit.drawContain(ctx, art, picX, gy-(active ? pulse*3 : 0),goalH*.99,goalH*.99,active ? -.05+.08*pulse : -.045);
      const tx=gx+goalH*1.12, tw=goalW*.70-goalH*1.12;
      const head=goal ? (active ? goal.name+'可以装修啦！' : '下一件 · '+goal.name) : '全部装修完成';
      const stat=goal ? st.completedIds.size < goal.level ? '通关 '+st.completedIds.size+' / '+goal.level+' 关'
        : n(shop.shells)+' / '+n(goal.price)+' 贝壳' : '更换喜欢的风格';
      const label=active ? '去装修' : goal ? '预览' : '装修';
      drawRoundedText(ctx,head,tx,gy-goalH*.17,{weight:900,size:goalH*.282,maxWidth:tw,align:'left',color:active?'#b04c24':brown});
      const lineY=gy+goalH*.165;
      if (goal && !active) {
        const fraction = st.completedIds.size < goal.level ? st.completedIds.size / goal.level : shop.shells / goal.price;
        goalProgress.setTarget(fraction);
        goalProgress.step(st.clock-lastDraw);
        lastDraw=st.clock;
        striped(ctx,kit,tx,lineY-goalH*.09,tw*.43,goalH*.185,goalProgress.value);
        text(stat,tx+tw*.728,lineY,goalH*.213,tw*.53,'#287968');
      } else {
        if (goal) kit.drawContain(ctx,'shop_shell',tx+goalH*.14,lineY,goalH*.327,goalH*.327);
        drawRoundedText(ctx,goal ? '花费 '+n(goal.price)+' 贝壳' : stat,
          tx+(goal ? goalH*.35 : 0),lineY,{weight:800,size:goalH*.224,maxWidth:tw-goalH*.35,color:'#7c5d41',align:'left'});
      }
      const bw=goalW*.255, bh=goalH*.708, bx=gx+goalW-bw-goalH*.15;
      kit.drawPill(ctx,active?'btn_cta_yellow_stripe':'pill_setting_value_beige',bx,gy-bh*.5,bw,bh,.32);
      text(label,bx+bw*.5,gy-1,goalH*.268,bw*.78);
      if(active) {
        kit.drawContain(ctx,'vfx_pt_star_gold',gx+goalH*.81,gy-goalH*.34,12+pulse*6,12+pulse*6);
        kit.drawContain(ctx,'vfx_pt_star_gold',bx+bw-2,gy-bh*.43,18-pulse*5,18-pulse*5);
      }
      ctx.restore();
    });
    if (reveal && !shop.rewardsOpen) {
      // Let the player see the new object in the live shop, with a brief
      // celebration above the counter. No input-blocking confirmation page.
      const t = reveal.elapsed;
      ctx.save();
      ctx.globalAlpha *= Math.max(0, fade);
      for (let i=0;i<32;i++) {
        const u = Math.max(0, (t-(i%5)*.05)/1.85);
        if (u<=0 || u>=1) continue;
        const x = cx + Math.sin(i*2.4)*W*.57*(1-(1-u)**3);
        const y = H*(.438 - (.76+(i%6)*.1)*u + 1.32*u*u);
        const size = (9+5*(i%3))*s*(1-u**3);
        const symbol = i%3===0?'icon_leaf_mint':i%3===1?'vfx_pt_star_gold':'shop_shell';
        kit.drawContain(ctx,symbol,x,y,size,size,i+u*8);
      }
      const bannerW = Math.min(W*.56,246), bannerH=66*s;
      ctx.translate(cx,H*.19);
      const scale=.54+.46*easeOutBack(entrance,1.55);
      ctx.scale(scale,scale);
      ivory(ctx,-bannerW/2,-bannerH/2,bannerW,bannerH,false,bannerH*.36);
      kit.drawContain(ctx,`shop_${reveal.project.id}`,-bannerW*.35,-5,bannerH*.84,bannerH*.84,-.1);
      text(reveal.project.name+'装好啦！',bannerW*.112,-bannerH*.15,bannerH*.28,bannerW*.65,'#15816f');
      text(reveal.upgraded ? SHOP_NAMES[shop.tier-1]+'  Lv.'+shop.tier : reveal.project.note,bannerW*.112,bannerH*.17,bannerH*.195,bannerW*.66);
      ctx.restore();
    }
    if (shop.rewardsOpen) rewards(star);
  }

  function rewards(star: ReturnType<typeof starChest>) {
    hits.length = 0;
    ctx.fillStyle='#17425c65';
    ctx.fillRect(0,0,W,H);
    hits.push({id:'dismiss_rewards',x:0,y:0,w:W,h:H});
    const w=Math.min(W*.89,390), h=306*s, x=cx-w/2, y=(H-h)/2;
    ivory(ctx,x,y,w,h,false,34*s);
    hits.push({id:'shop_panel',x,y,w,h});
    text('小店奖励',cx,y+34*s,22*s,w*.62);
    button('shop_back',x+w-31*s,y+31*s,42*s,42*s,()=>{
      kit.drawContain(ctx,'btn_close_x',x+w-31*s,y+31*s,32*s,32*s);
    });
    const row=(starRow:boolean,cy:number)=>{
      const claimed=starRow?star.finished:st.supplyClaimedToday;
      const can=starRow?star.ready:!claimed;
      const a=x+w*.05;
      slab(ctx,a,cy-43*s,w*.9,86*s,22*s,'#fffaf0');
      kit.drawContain(ctx,starRow?'shop_chest':'icon_supply_bag',a+w*.102,cy,50*s,50*s);
      const tx=a+w*.197;
      drawRoundedText(ctx,starRow?'星星礼盒':'每日补给',tx,cy-13*s,{weight:900,size:16*s,color:brown,align:'left'});
      const info=starRow?star.finished?'已领完':star.count+' / '+star.needed+' 颗星':claimed?'明天再来吧':'每天可领一次';
      drawRoundedText(ctx,info,tx,cy+12*s,{weight:800,size:13*s,color:'#287968',align:'left',maxWidth:w*.353});
      const bx=x+w*.787,bw=w*.245,bh=39*s;
      const draw=()=>{
        kit.drawPill(ctx,can?'btn_cta_yellow_stripe':'pill_setting_value_beige',bx-bw/2,cy-bh/2,bw,bh,.34);
        text(can?'领取':claimed?'已领取':'未集齐',bx,cy-1,15*s,bw*.85);
      };
      if(can) button(starRow?'claim_star_chest':'claim_supply',bx,cy,bw+4,bh+6,draw);
      else draw();
    };
    row(false,y+110*s); row(true,y+205*s);
    text(st.pendingToolSets ? '下个主线普通关道具各 +'+st.pendingToolSets : '领取后，下个主线普通关自动带上道具',
      cx,y+275*s,14*s,w*.86,'#935a35');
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
      hits.push({ id: 'shop_panel', x, y: y - h / 2, w, h });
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
    const wood = ['stool', 'counter', 'pier', 'shelf'].includes(id);
    const light = id === 'lantern' || id === 'lights';
    const tones = wood ? ['#e7aa68', '#975635', '#f0dfbc'] : light ? ['#ffbb49', '#ff9885', '#77d9b3']
      : ['#44c7a9', '#fa7462', '#ffcf56'];
    // A swatch identifies the finish. The actual model above shows the preview.
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-.095);
    const d = size * .84;
    ivory(ctx, -d/2-3, -d/2-3, d+6, d+6, false, d*.38);
    slab(ctx,-d/2,-d/2,d,d,d*.32,tones[i]);
    ctx.clip();
    ctx.strokeStyle = '#fff5df65';
    ctx.lineWidth = d * (wood ? .048 : .115);
    for (let j = -2; j <= 2; j++) {
      ctx.beginPath();
      if (wood) {
        ctx.moveTo(-d, j*d*.23);
        ctx.bezierCurveTo(-d*.2,j*d*.22-d*.21,0,j*d*.22+d*.22,d,j*d*.22-d*.1);
      } else {
        ctx.moveTo(d*(j*.32+.36), -d*.56);
        ctx.lineTo(d*(j*.32-.36), d*.56);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function build(part: Pick<typeof shop, 'selection' | 'style' | 'catalog'>) {
    const idx = Math.max(0, FACILITIES.findIndex(f => f.id === part.selection));
    const f = FACILITIES[idx];
    const count = FACILITIES.length;
    if (part.catalog) {
      text('全部装修', cx, sheetY + inside * .09, 21 * s, W * .7);
      const rh = inside * .16;
      FACILITIES.forEach((item, i) => {
        const x = column(i % 3);
        const y = sheetY + inside * .26 + rh * Math.floor(i / 3);
        const placed = shop.built[item.id] != null;
        const locked = st.completedIds.size < item.level;
        button('shop_build', x, y, cellW, rh - 3, () => {
          ivory(ctx, x - cellW / 2, y - rh / 2 + 2, cellW, rh - 5, item.id === f.id, 14);
          const tx = x + cellW*.16;
          const need = prerequisite(item.id, shop.built);
          const label = placed ? '已装' : locked ? '通关' + item.level + '关' : need ? '先装' + need.name : n(item.price);
          const price = !placed && !locked && !need;
          const sz = Math.min(cellW*.36,rh*.8);
          kit.drawContain(ctx, `shop_${item.id}`, x-cellW*.294,y,sz,sz,-.046);
          text(item.name,tx,y-rh*.15,Math.min(14*s,rh*.3),cellW*.58);
          if (placed || price) kit.drawContain(ctx, placed ? 'icon_check_green' : 'shop_shell', tx-cellW*.18, y+rh*.176, rh*.29,rh*.29);
          const ink = placed || (price && item.price <= shop.shells) ? '#13856e' : '#996d4d';
          text(label,tx+(placed || price ? cellW*.08 : 0),y+rh*.176,Math.min(12*s,rh*.24),cellW*(placed || price ? .4 : .56),ink);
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
    const icon = Math.min(inside*.16, 55*s);
    kit.drawContain(ctx,`shop_${f.id}`,W*.228,titleY+1,icon,icon,-.05);
    text(f.name, W*.41, titleY, 23*s, W*.235);
    const bw = W*.264, bh = Math.min(inside*.127,38*s);
    button('shop_catalog', W*.704, titleY, bw+4, bh+7, () => {
      ivory(ctx, W*.704-bw/2,titleY-bh/2,bw,bh);
      text('全部装修', W*.68, titleY, 14*s, bw*.7, '#147d6d');
      arrow(ctx,W*.794,titleY,7*s,true,'#147d6d');
    });
    const owned = shop.built[f.id];
    const cardH = inside * .395;
    const cardY = sheetY + inside * .254;
    f.styles.forEach((name, i) => {
      const x = column(i);
      button('shop_style', x, cardY + cardH / 2, cellW, cardH, () => {
        ivory(ctx, x - cellW / 2, cardY, cellW, cardH, i === part.style, 23 * s);
        styleIcon(f.id, i, x, cardY + cardH * .392, Math.min(cellW * .87, cardH * .71));
        text(name, x, cardY + cardH * .84, 17 * s, cellW * .88);
        if (owned === i) kit.drawContain(ctx, 'icon_check_green', x + cellW * .326, cardY + 14, 23 * s, 23 * s);
      }, i);
    });
    const locked = st.completedIds.size < f.level;
    const need = !locked && prerequisite(f.id, shop.built);
    const short = !need && owned == null && shop.shells < f.price;
    const placed = owned === part.style;
    text((placed ? '使用中' : '预览') + ' · ' + f.note, cx, sheetY + inside * .715, 14 * s, W * .86, '#91552d');
    const copy = locked ? '通关 ' + f.level + ' 关后解锁' : need ? '去装' + need.name : short ? '还差 ' + n(f.price - shop.shells) + ' 贝壳'
      : placed ? '已换上' : owned != null ? '免费换上' : '确认装修';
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
    const current = picking && shop.dishes[shop.slot] === sku;
    const message = !available ? '先解锁展示位' : picking ? !sold ? '打包后可展示' : current ? '已在这个位置'
      : '换到第 ' + (shop.slot + 1) + ' 个展示位' : shop.dishes[shop.slot] ? '更换招牌' : '选择招牌';
    action(picking ? 'shop_equip' : 'shop_pick', y(.904), inside * .19, message, undefined, undefined,
      !available || current || (picking && !sold));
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
    if (t < start || t >= end) return;
    button('intro_next', cx, y + .5*h, w, h + 25, () => {
      const enter = Math.min(1, (t - start)/.31);
      const exit = Math.min(1, (end - t)/.17);
      const copy = guest ? '请帮我打包 ' + packTarget(LEVELS[0]) + ' 盒，口味你来选！'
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
  if (shop.page === 'build') hits.push({ id: 'dismiss_build', x: 0, y: 0, w: W, h: H });
  header();
  if (shop.page === 'guest') return handover();
  const transition = st.motion.shop;
  const shift = menu ? 0 : (1 - easeOutBack(transition.sheet, 1.1)) * inside * .25;
  ctx.save();
  if (!menu) {
    hits.push({ id: 'shop_panel', x: 0, y: sheetY, w: W, h: H - sheetY });
    ctx.globalAlpha *= Math.min(1, transition.sheet * 2.2);
    ctx.translate(0, shift);
  }
  ivory(ctx, 0, sheetY, W, sheetH + 65, false, W * .106);
  slab(ctx, cx - 20 * s, sheetY + inside * .021, 40 * s, 5, 3, '#e8a352');
  if (menu) dishes();
  else {
    const start = hits.length;
    const t = transition.item;
    if (transition.outgoing && t < .55) {
      ctx.save();
      ctx.globalAlpha *= 1 - t / .55;
      ctx.translate(0, -12 * s * t);
      build(transition.outgoing);
      ctx.restore();
      hits.length = start;
    }
    const offset = 16 * s * (1 - t) ** 2;
    const alpha = t * t * (3 - 2 * t);
    ctx.globalAlpha *= alpha;
    ctx.translate(0, offset);
    build(shop);
    // Hidden controls must never intercept a second tap on the outgoing card.
    if (alpha < .5 || transition.sheet < .3) hits.length = start;
    else for (let i = start; i < hits.length; i++) hits[i].y += shift + offset;
  }
  ctx.restore();
}
