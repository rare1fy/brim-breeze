import { IAA_RULES, type AdReward } from '../../core/roundRewards';
import { getMessages, isEn } from '../../i18n/index';
import { drawStripedProgress, drawVideoBadge, type HitRegion } from './metaScreens';
import { drawRoundedText, roundRectPath, type BrimSpriteKit, type BrimSpriteId } from './spriteKit';
import { easeOutBack, type UiMotionController } from './uiMotion';

export interface AdSession {
  reward: AdReward | { kind: 'stamina'; revive?: boolean; run: () => void };
  from: Exclude<import('./metaScreens').UiScreenId, 'ad' | 'splash'>;
  phase: 'confirm' | 'promo' | 'provider';
  external: boolean;
  elapsed: number;
}

function offerText(reward: AdSession['reward']): [string, string] {
  const m = getMessages();
  const a = m.adModal;
  switch (reward.kind) {
    case 'stamina':
      if (isEn()) return ['Out of energy', reward.revive ? 'Watch to undo once. Free tries reset daily.' : 'Watch to start once. Free tries reset daily.'];
      return ['今日体力用完啦', reward.revive ? '看完短片撤回一步，明天恢复 3 次' : '看完短片再开一局，明天恢复 3 次'];
    case 'cell': return [a.offerCellTitle, a.offerCellDetail];
    case 'refill': return [a.offerRefillTitle, a.offerRefillDetail(m.tools[reward.tool])];
    case 'rescue': return [a.offerRescueTitle, a.offerRescueDetail(IAA_RULES.rescueMinSpaces)];
    case 'victory': return [a.offerVictoryTitle, a.offerVictoryDetail];
  }
}

export { drawVideoBadge };

/** Six-second, three-shot in-game spot. All positions follow the foreground playback timeline. */
function dailySpot(ctx: CanvasRenderingContext2D, kit: BrimSpriteKit, t: number, w: number) {
  const shot = Math.min(2, Math.floor(t / 2));
  const u = t - shot * 2;
  const appear = easeOutBack(u * 2.7);
  const exit = Math.max(0, u - 1.8) * 5;
  const art = (id: BrimSpriteId, x: number, y: number, size: number, rot = 0) =>
    kit.drawContain(ctx, id, x, y, size, size, rot);
  ctx.save();
  ctx.globalAlpha *= Math.max(0, 1 - exit);
  ctx.translate(0, 12 * (1 - appear) - 14 * exit);
  if (shot === 0) {
    art('art_daily_peach_cocktail', 0, -37 + 4 * Math.cos(t * 4), 141 * appear, -.12 + .12 * Math.sin(t * 3));
  } else if (shot === 1) {
    // Six cocktails fly into a single packed order.
    const pack = easeOutBack((u - 1.06) * 3.5);
    for (let i = 0; i < 6; i++) {
      const k = easeOutBack((u - i * .095) * 3.2);
      const a = i * Math.PI / 3 + .45 * u;
      const radius = (1 - pack) * (1.9 - .9 * k);
      if (pack < 1) art('sku_blue_mojito', Math.cos(a) * 81 * radius, -39 + Math.sin(a) * 41 * radius, 49 * k * (1 - pack), a * .05);
    }
    if (pack > 0) art('icon_milestone_gift_7d', 0, -38, pack * 112, (pack - 1) * .5);
  } else {
    art('cal_day_stamped_green', 0, -35, appear * 100, -.09);
    drawRoundedText(ctx, String(new Date().getDate()), 0, -34, { weight: 900, size: 38, color: '#fffbed' });
    art('icon_crown_gold', 38, -79, 58 * easeOutBack((u - .38) * 3), .22);
  }
  for (let j = 0; j < 6; j++) {
    const a = j * Math.PI / 3 + t * .62;
    art('vfx_pt_star_gold', Math.cos(a) * w * .36, -41 + Math.sin(a) * 57, 13 + 6 * Math.sin(5 * t + j), a);
  }
  const am = getMessages().adModal;
  drawRoundedText(ctx, am.promoTitles[shot], 0, 51, {
    weight: 900, size: isEn() ? 20 : 23, color: '#5a3926', maxWidth: w - 32,
  });
  drawRoundedText(ctx, am.promoSubs[shot], 0, 81, {
    weight: 800, size: isEn() ? 13.5 : 15, color: '#17786e', maxWidth: w - 28,
  });
  ctx.restore();
}

export function drawAdModal(
  ctx: CanvasRenderingContext2D, kit: BrimSpriteKit, motion: UiMotionController,
  ad: AdSession, W: number, H: number, hits: HitRegion[],
) {
  const ent = motion.getModalEntrance();
  const cx = W / 2, cy = H / 2, w = Math.min(W - 36, 348);
  const playing = ad.phase === 'promo';
  const h = playing ? 360 : 292;
  ctx.save();
  ctx.globalAlpha *= ent.alpha;
  ctx.fillStyle = 'rgba(26,45,56,.54)';
  ctx.fillRect(0, 0, W, H);
  ctx.translate(cx, cy + ent.offsetY);
  ctx.scale(ent.scaleX, ent.scaleY);
  roundRectPath(ctx, -w/2, -h/2, w, h, 32);
  ctx.shadowColor = 'rgba(53,34,23,.28)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#fff8e6';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#fffef4';
  ctx.stroke();

  function button(id: string, label: string, x: number, y: number, bw: number, primary = false) {
    motion.withButtonTransform(ctx, id, x, y, () => {
      if (primary) {
        kit.drawPill(ctx, 'cta_primary_teal_arched', x - bw / 2, y - 25, bw, 50, .3);
        drawVideoBadge(ctx, x - (isEn() ? bw * .33 : 41), y - 2, .85);
      } else {
        roundRectPath(ctx, x - bw/2, y - 21, bw, 42, 21);
        ctx.fillStyle = '#f3e6cc';
        ctx.fill();
      }
      drawRoundedText(ctx, label, primary ? x + 14 : x, y - (primary ? 2 : 0), {
        weight: 900, size: primary ? (isEn() ? 16 : 18) : (isEn() ? 14 : 15), color: primary ? '#fffef8' : '#765237',
        maxWidth: primary ? bw - 48 : bw - 18,
      });
    });
    if (motion.modalOpenT > .7) hits.push({ id, x: cx + x - bw/2, y: cy + y - 24, w: bw, h: 48 });
  }

  const am = getMessages().adModal;
  kit.drawContain(ctx, 'banner_daily_sunset_blank', 0, playing ? -45 : -84, w - 20, 120);
  if (playing) {
    const duration = IAA_RULES.promoSeconds;
    drawRoundedText(ctx, am.promoHeader, -w/2 + 22, -149, { align: 'left', weight: 800, size: 14, color: '#875334', maxWidth: w - 90 });
    drawRoundedText(ctx, am.secondsLeft(Math.ceil(duration - ad.elapsed)), w/2 - 22, -149, { align: 'right', weight: 900, size: 15, color: '#17786e' });
    dailySpot(ctx, kit, ad.elapsed, w);
    drawStripedProgress(ctx, kit, -w/2 + 25, 102, w - 50, 10, ad.elapsed / duration);
    button('ad_close', am.btnLeavePromo, 0, 144, isEn() ? 196 : 166);
  } else {
    kit.drawContain(ctx, 'art_daily_peach_cocktail', -9, -88, 105, 110, -.1);
    drawVideoBadge(ctx, 31, -56, 1.45);
    const [title, detail] = offerText(ad.reward);
    drawRoundedText(ctx, title, 0, -15, { weight: 900, size: isEn() ? 22 : 24, color: '#593925', maxWidth: w - 26 });
    drawRoundedText(ctx, detail, 0, 19, { weight: 800, size: isEn() ? 14 : 15, color: '#60432d', maxWidth: w - 28 });
    drawRoundedText(ctx, ad.external ? am.externalNote : am.promoNote(IAA_RULES.promoSeconds), 0, 48, {
      weight: 800, size: 12.5, color: '#17786e', maxWidth: w - 26,
    });
    if (ad.phase === 'confirm') {
      button('ad_close', am.btnDecline, -w * .245, 97, w * .36);
      button('ad_watch', am.btnWatch, w * .194, 97, w * .47, true);
    } else {
      drawRoundedText(ctx, am.playingAd, 0, 96, { weight: 900, size: 18, color: '#17786e' });
    }
  }
  ctx.restore();
}
