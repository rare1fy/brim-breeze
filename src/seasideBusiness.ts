import type { GuestAnimalId } from './assets/animalModelsData';
import { GUESTS, REGULARS, STAMPS_PER_GIFT } from './core/regulars';
import { SKU_LIST, type SkuId } from './core/skus';
import type { LevelDef } from './core/types';
import {
  buyProject, equipDish, FACILITIES, mastery, prerequisite, shopIncome, slotOpen,
  type Facility, type ShopPanel, type ShopProgress, type ShopSave, type ShopView,
} from './core/shop';
import {
  getMessages,
  localizedBond,
  localizedFacility,
  localizedGuest,
  localizedSkuShort,
} from './i18n/index';

type Profile = ShopProgress & { shop: ShopSave; dailyLastDate: string };
const project = (id: Facility) => FACILITIES.find(f => f.id === id)!;

function shopTier(b: ShopSave['built'], wins: number) {
  if (b.stage != null) return 5;
  if (b.pier != null) return 4;
  if (b.roof != null) return 3;
  return wins >= 20 && b.counter != null ? 2 : 1;
}

/** The HUD and the 3D preview share a selection. Only a confirmed purchase changes the save. */
export class SeasideBusiness {
  readonly panel: ShopPanel;
  private readonly store: ShopSave;
  private partyTime = 0;
  private view: ShopView;
  private readonly orderCount: () => number;

  constructor(private player: Profile, completed: Set<number>) {
    this.orderCount = () => completed.size;
    this.store = player.shop;
    const { shells, dishes, gifts, built } = this.store;
    this.panel = {
      page: 'lobby', tier: 1, shells, built, dishes, gifts, selection: 'umbrella', style: 0, slot: 0,
      dish: 'berry_cake', guest: 'red_panda', intro: 0, picking: false, catalog: false,
      party: false, income: 0, incomeNote: '', winsBefore: completed.size, suggestion: '', canBuild: false,
      hasGift: false, rewardsOpen: false, bonds: {} as ShopPanel['bonds'],
    };
    this.view = this.compose();
  }

  private recommended() {
    const { built, shells } = this.store;
    const unbuilt = FACILITIES.filter(f => built[f.id] == null);
    const ready = unbuilt.filter(f => this.orderCount() >= f.level && !prerequisite(f.id, built));
    return ready.find(f => shells >= f.price) ?? ready[0] ?? unbuilt[0];
  }

  private compose(): ShopView {
    const p = this.panel;
    const s = this.store;
    const wins = this.orderCount();
    p.shells = s.shells;
    p.hasGift = !!s.pendingGift;
    p.tier = shopTier(s.built, wins);
    const sh = getMessages().shop;
    const next = this.recommended();
    const nextName = next ? localizedFacility(next.id).name : '';
    p.goal = next;
    p.canBuild = !!next && wins >= next.level && next.price <= s.shells;
    p.suggestion = !next ? sh.suggestAllDone : p.canBuild ? sh.suggestCanBuild(nextName)
      : wins < next.level ? sh.suggestNeedLevels(next.level - wins, nextName)
      : sh.suggestNeedShells(nextName, next.price - s.shells);
    p.party = p.page === 'lobby' && (this.partyTime > 0 || !!p.reveal);
    const built = p.page === 'intro' ? {} : { ...s.built };
    if (p.page === 'build') {
      built[p.selection] = p.style;
      for (let prev = prerequisite(p.selection, built); prev; prev = prerequisite(prev.id, built)) built[prev.id] = 0;
    }
    const tier = p.page === 'intro' ? 1 : shopTier(built, wins);
    const stamps = this.player.guestBook.stamps;
    const bond = (id: GuestAnimalId) => (s.friendship[id] ?? 0) + stamps[id];
    for (const id of REGULARS) p.bonds[id] = localizedBond(bond(id));
    const dishes = p.dishes.filter((id): id is SkuId => id != null);
    // A signature brings its fan to the counter. Rotate equally close friends between wins.
    const priority = (id: GuestAnimalId) => (dishes.includes(GUESTS[id].favorite) ? 6 : 0) + Math.min(5, bond(id));
    const offset = wins % REGULARS.length;
    const visitors = [...REGULARS.slice(offset), ...REGULARS.slice(0, offset)]
      .filter(id => bond(id) >= 2).sort((a, b) => priority(b) - priority(a));
    return {
      tier, built, focus: p.page, selected: p.selection, guest: p.guest, intro: p.intro,
      rank: mastery(this.player.skuServedCounts[p.dish]).rank,
      growth: Math.min(1, Math.max(0, wins - s.giftDay) / 5), party: p.party,
      dish: p.dish, dishes: p.page === 'intro' ? [] : dishes,
      gifts: p.page === 'intro' ? [] : [...p.gifts], visitors: p.page === 'intro' ? [] : visitors,
    };
  }

  refresh() { this.view = this.compose(); }

  frame(dt: number) {
    const p = this.panel;
    if (p.reveal && p.page === 'lobby' && (p.reveal.elapsed += dt) >= 2.8) {
      p.reveal = undefined;
      this.refresh();
    }
    if (this.partyTime > 0 && this.panel.page === 'lobby') {
      this.partyTime -= dt;
      if (this.partyTime <= 0) this.refresh();
    }
    this.view.intro = this.panel.intro;
    return this.view;
  }

  private celebrate() {
    this.partyTime = 6;
  }

  /** Called before mutating previous stars, completion and daily date. */
  settle(level: LevelDef, previous: number, stars: number, date: string, guest: GuestAnimalId) {
    const p = this.panel;
    const s = this.store;
    p.income = 0;
    p.incomeNote = '';
    p.winsBefore = this.orderCount();
    if (level.visit || level.tasting) return;
    if (level.id === 999) {
      if (date !== this.player.dailyLastDate) {
        p.income = 150;
        p.incomeNote = getMessages().shop.incomeDaily;
      }
    } else {
      Object.assign(p, shopIncome(level, previous, stars));
      if (!previous) {
        s.friendship[guest] = Math.min(5, (s.friendship[guest] ?? 0) + 1);
        const count = this.orderCount() + 1;
        if ((count === 10 || count % 20 === 0) && count > s.celebration) {
          s.celebration = count;
          this.celebrate();
        }
      }
    }
    s.shells += p.income;
  }

  /** Returning from a fifth order shows one keepsake handover, even after a restart. */
  home(showGift = true) {
    const p = this.panel;
    p.picking = p.catalog = p.rewardsOpen = false;
    p.menuOrigin = undefined;
    p.reveal = undefined;
    if (showGift && this.store.pendingGift) {
      p.guest = this.store.pendingGift;
      p.page = 'guest';
    } else p.page = 'lobby';
    this.refresh();
  }

  placeGift() {
    const s = this.store;
    const id = s.pendingGift;
    if (!id || this.player.guestBook.stamps[id] !== STAMPS_PER_GIFT) return;
    if (!s.gifts.includes(id)) s.gifts.push(id);
    if (id === 'red_panda') s.giftDay = this.orderCount();
    this.player.guestBook.display = id;
    s.pendingGift = REGULARS.find(other =>
      this.player.guestBook.stamps[other] === STAMPS_PER_GIFT && !s.gifts.includes(other));
    this.home(false);
    return localizedGuest(id).thanks;
  }

  browse(id?: Facility) {
    const p = this.panel;
    p.reveal = undefined;
    p.menuOrigin = undefined;
    p.page = 'build';
    p.picking = p.catalog = false;
    p.selection = id ?? this.recommended()?.id ?? 'umbrella';
    p.style = p.built[p.selection] ?? 0;
    this.refresh();
  }

  purchase() {
    const p = this.panel;
    const f = project(p.selection);
    const sh = getMessages().shop;
    if (p.built[f.id] === p.style) return sh.btnEquipped;
    if (this.orderCount() < f.level) return sh.purchaseUnlockLv(f.level);
    const need = prerequisite(f.id, p.built);
    if (need) {
      this.browse(need.id);
      return sh.btnNeedPrereq(localizedFacility(need.id).name);
    }
    const first = p.built[f.id] == null;
    const before = p.tier;
    if (!buyProject(this.store, f, p.style, this.orderCount())) return sh.btnShortShells(String(f.price - p.shells));
    const upgraded = first && shopTier(p.built, this.orderCount()) > before;
    if (upgraded) this.celebrate();
    this.home(false);
    if (first) {
      p.reveal = { project: f, elapsed: 0, upgraded };
      this.refresh();
    }
    return '';
  }

  menu(id?: SkuId, origin?: ShopPanel['menuOrigin']) {
    const p = this.panel;
    p.reveal = undefined;
    p.menuOrigin = origin;
    p.page = 'menu';
    p.picking = p.catalog = false;
    const occupied = id ? p.dishes.indexOf(id) : -1;
    const free = p.dishes.findIndex((item,i) => !item && slotOpen(i, p.built, this.orderCount()));
    p.slot = occupied >= 0 ? occupied : Math.max(0, free);
    p.dish = id ?? p.dishes[p.slot] ?? SKU_LIST.find(s => this.player.skuServedCounts[s.id] > 0)?.id ?? 'berry_cake';
    p.picking = !!id && occupied < 0 && slotOpen(p.slot, p.built, this.orderCount());
    this.refresh();
  }

  chooseSlot(slot: number) {
    const p = this.panel;
    if (!slotOpen(slot, p.built, this.orderCount())) return getMessages().shop.slotLockToast[slot];
    p.slot = slot;
    p.dish = p.dishes[slot] ?? p.dish;
    p.picking = !p.dishes[slot];
    this.refresh();
    return '';
  }

  equip() {
    const p = this.panel;
    const sh = getMessages().shop;
    if (!this.orderCount()) return sh.slotLockToast[0];
    if (p.dishes[p.slot] === p.dish) return sh.btnEquipped;
    if (!equipDish(this.store, p.slot, p.dish, this.orderCount(), this.player.skuServedCounts)) return sh.equipNeedPack;
    p.picking = false;
    this.refresh();
    return '';
  }

  // A guest can be greeted from the scene even before taking their first side order.
  greeting(id: GuestAnimalId) {
    const g = GUESTS[id];
    const dish = this.store.dishes.find(d => d === g.favorite || (d && g.sides.includes(d)));
    const favName = dish && mastery(this.player.skuServedCounts[dish]).rank >= 4 ? localizedSkuShort(dish) : null;
    return getMessages().shop.guestGreeting(localizedGuest(id).name, this.panel.bonds[id], favName);
  }
}
