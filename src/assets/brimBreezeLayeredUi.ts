// Auto-generated from Google AI Studio `gemini-nano-banana-3` Native RGBA Layer Decomposition
// 《满杯海风》Brim & Breeze — Deduplicated Reusable UI Sprite Library + Live Rounded Font Spec
// Background Policy: 0 2D scene backgrounds (100% Live 3D). Typography Policy: 100% Live ResourceHanRoundedCN.

export const BRIM_BREEZE_FONT = {
  "family": "BrimBreezeRounded",
  "source_font": "ResourceHanRoundedCN (源泉圆体 · SIL OFL 1.1 免费可商用圆体)",
  "weights": {
    "medium": "fonts/BrimBreezeRounded-Medium.woff2",
    "bold": "fonts/BrimBreezeRounded-Bold.woff2",
    "heavy": "fonts/BrimBreezeRounded-Heavy.woff2"
  },
  "rule": "除漂流木主标 Logo 外，全游 100% 文案/数字/榜单/弹窗标题均使用真圆体字体实时渲染，绝不使用死美术字图片！"
} as const;

export const BRIM_BREEZE_KIT_SUMMARY = {
  "screens_covered": 15,
  "unique_reusable_sprites": 106,
  "total_cross_screen_instances": 250,
  "dedup_savings_pct": 57.6,
  "total_png_kb": 26682.4,
  "total_webp_kb": 1245.9
} as const;

export interface ReusableUiSprite {
  id: string;
  category: string;
  label_cn: string;
  donor_screen: string;
  source_layer: string;
  slice: 'sprite' | '3-slice' | '9-slice' | 'tile-x';
  file_png: string;
  file_webp: string;
  size: [number, number];
  bbox_norm_in_donor: [number, number, number, number] | null;
  used_in: string[];
  reuse_count: number;
  png_kb: number;
  webp_kb: number;
}

export const BRIM_BREEZE_SPRITES: readonly ReusableUiSprite[] = [
  {
    "id": "logo_brim_breeze_driftwood",
    "category": "brand",
    "label_cn": "满杯海风漂流木主标",
    "donor_screen": "U01",
    "source_layer": "U01/L01_logo_driftwood.png",
    "slice": "sprite",
    "file_png": "brand/logo_brim_breeze_driftwood.png",
    "file_webp": "brand/logo_brim_breeze_driftwood.webp",
    "size": [
      1322,
      725
    ],
    "bbox_norm_in_donor": [
      0.0739,
      0.1647,
      0.8641,
      0.2665
    ],
    "used_in": [
      "U01",
      "U02"
    ],
    "reuse_count": 2,
    "png_kb": 1470.4,
    "webp_kb": 93.1
  },
  {
    "id": "panel_loading_cloud",
    "category": "common",
    "label_cn": "加载云朵底板",
    "donor_screen": "U01",
    "source_layer": "U01/L02_loading_panel_blank.png",
    "slice": "9-slice",
    "file_png": "common/panel_loading_cloud.png",
    "file_webp": "common/panel_loading_cloud.webp",
    "size": [
      1388,
      402
    ],
    "bbox_norm_in_donor": [
      0.0425,
      0.7342,
      0.9072,
      0.1478
    ],
    "used_in": [
      "U01"
    ],
    "reuse_count": 1,
    "png_kb": 656.8,
    "webp_kb": 28.6
  },
  {
    "id": "bar_loading_fill_stripe",
    "category": "common",
    "label_cn": "斜纹加载进度填充",
    "donor_screen": "U01",
    "source_layer": "U01/L03_loading_fill_and_crab.png",
    "slice": "3-slice",
    "file_png": "common/bar_loading_fill_stripe.png",
    "file_webp": "common/bar_loading_fill_stripe.webp",
    "size": [
      800,
      97
    ],
    "bbox_norm_in_donor": [
      0.1072,
      0.8055,
      0.5229,
      0.0357
    ],
    "used_in": [
      "U01",
      "U09",
      "U13"
    ],
    "reuse_count": 3,
    "png_kb": 105.3,
    "webp_kb": 7.1
  },
  {
    "id": "icon_crab_slider",
    "category": "icons",
    "label_cn": "沙滩小螃蟹滑块",
    "donor_screen": "U01",
    "source_layer": "U01/L03_loading_fill_and_crab.png",
    "slice": "sprite",
    "file_png": "icons/icon_crab_slider.png",
    "file_webp": "icons/icon_crab_slider.webp",
    "size": [
      168,
      131
    ],
    "bbox_norm_in_donor": [
      0.6248,
      0.7963,
      0.1098,
      0.0482
    ],
    "used_in": [
      "U01"
    ],
    "reuse_count": 1,
    "png_kb": 44.4,
    "webp_kb": 6.8
  },
  {
    "id": "cta_primary_teal_arched",
    "category": "common",
    "label_cn": "全局青绿斜纹主CTA",
    "donor_screen": "U02",
    "source_layer": "U02/L01_shared_containers_blank.png",
    "slice": "9-slice",
    "file_png": "common/cta_primary_teal_arched.png",
    "file_webp": "common/cta_primary_teal_arched.webp",
    "size": [
      1172,
      351
    ],
    "bbox_norm_in_donor": [
      0.1163,
      0.7607,
      0.766,
      0.129
    ],
    "used_in": [
      "U02",
      "U07",
      "U09",
      "U10",
      "U11",
      "U13",
      "U14",
      "U15"
    ],
    "reuse_count": 8,
    "png_kb": 491.1,
    "webp_kb": 25.3
  },
  {
    "id": "pill_secondary_cream",
    "category": "common",
    "label_cn": "全局暖沙次按钮胶囊",
    "donor_screen": "U02",
    "source_layer": "U02/L01_shared_containers_blank.png",
    "slice": "9-slice",
    "file_png": "common/pill_secondary_cream.png",
    "file_webp": "common/pill_secondary_cream.webp",
    "size": [
      588,
      170
    ],
    "bbox_norm_in_donor": [
      0.1111,
      0.893,
      0.3843,
      0.0625
    ],
    "used_in": [
      "U02",
      "U03A",
      "U07",
      "U13",
      "U14"
    ],
    "reuse_count": 5,
    "png_kb": 128.1,
    "webp_kb": 9.7
  },
  {
    "id": "panel_player_top_bar",
    "category": "common",
    "label_cn": "左上玩家星数栏底板",
    "donor_screen": "U02",
    "source_layer": "U02/L01_shared_containers_blank.png",
    "slice": "3-slice",
    "file_png": "common/panel_player_top_bar.png",
    "file_webp": "common/panel_player_top_bar.webp",
    "size": [
      379,
      135
    ],
    "bbox_norm_in_donor": [
      0.0386,
      0.0783,
      0.2477,
      0.0496
    ],
    "used_in": [
      "U02"
    ],
    "reuse_count": 1,
    "png_kb": 68.3,
    "webp_kb": 5.6
  },
  {
    "id": "btn_gear_circle_base",
    "category": "common",
    "label_cn": "圆底按钮底座",
    "donor_screen": "U02",
    "source_layer": "U02/L01_shared_containers_blank.png",
    "slice": "sprite",
    "file_png": "common/btn_gear_circle_base.png",
    "file_webp": "common/btn_gear_circle_base.webp",
    "size": [
      111,
      113
    ],
    "bbox_norm_in_donor": [
      0.2869,
      0.0824,
      0.0725,
      0.0415
    ],
    "used_in": [
      "U02"
    ],
    "reuse_count": 1,
    "png_kb": 21.9,
    "webp_kb": 3.0
  },
  {
    "id": "wing_circle_base",
    "category": "common",
    "label_cn": "IAA两翼悬浮圆底(4×复用)",
    "donor_screen": "U02",
    "source_layer": "U02/L01_shared_containers_blank.png",
    "slice": "sprite",
    "file_png": "common/wing_circle_base.png",
    "file_webp": "common/wing_circle_base.webp",
    "size": [
      254,
      248
    ],
    "bbox_norm_in_donor": [
      0.0209,
      0.2875,
      0.166,
      0.0912
    ],
    "used_in": [
      "U02",
      "U02",
      "U02",
      "U02"
    ],
    "reuse_count": 4,
    "png_kb": 87.7,
    "webp_kb": 6.6
  },
  {
    "id": "tag_streak_coral",
    "category": "common",
    "label_cn": "珊瑚红连胜/限定斜标",
    "donor_screen": "U02",
    "source_layer": "U02/L02_wing_icons_and_badges.png",
    "slice": "3-slice",
    "file_png": "common/tag_streak_coral.png",
    "file_webp": "common/tag_streak_coral.webp",
    "size": [
      312,
      158
    ],
    "bbox_norm_in_donor": [
      0.6536,
      0.7438,
      0.2039,
      0.0581
    ],
    "used_in": [
      "U02",
      "U09"
    ],
    "reuse_count": 2,
    "png_kb": 63.5,
    "webp_kb": 4.7
  },
  {
    "id": "icon_player_avatar_hat",
    "category": "icons",
    "label_cn": "玩家戴帽小熊头像",
    "donor_screen": "U02",
    "source_layer": "U02/L02_wing_icons_and_badges.png",
    "slice": "sprite",
    "file_png": "icons/icon_player_avatar_hat.png",
    "file_webp": "icons/icon_player_avatar_hat.webp",
    "size": [
      152,
      142
    ],
    "bbox_norm_in_donor": [
      0.0405,
      0.075,
      0.0993,
      0.0522
    ],
    "used_in": [
      "U02"
    ],
    "reuse_count": 1,
    "png_kb": 44.2,
    "webp_kb": 5.5
  },
  {
    "id": "icon_gear_settings",
    "category": "icons",
    "label_cn": "设置齿轮图标",
    "donor_screen": "U02",
    "source_layer": "U02/L02_wing_icons_and_badges.png",
    "slice": "sprite",
    "file_png": "icons/icon_gear_settings.png",
    "file_webp": "icons/icon_gear_settings.webp",
    "size": [
      69,
      68
    ],
    "bbox_norm_in_donor": [
      0.3,
      0.089,
      0.0451,
      0.025
    ],
    "used_in": [
      "U02"
    ],
    "reuse_count": 1,
    "png_kb": 8.9,
    "webp_kb": 1.4
  },
  {
    "id": "icon_trophy_shell",
    "category": "icons",
    "label_cn": "贝壳金奖杯图标",
    "donor_screen": "U02",
    "source_layer": "U02/L02_wing_icons_and_badges.png",
    "slice": "sprite",
    "file_png": "icons/icon_trophy_shell.png",
    "file_webp": "icons/icon_trophy_shell.webp",
    "size": [
      128,
      111
    ],
    "bbox_norm_in_donor": [
      0.0627,
      0.2996,
      0.0837,
      0.0408
    ],
    "used_in": [
      "U02",
      "U10",
      "U14"
    ],
    "reuse_count": 3,
    "png_kb": 24.0,
    "webp_kb": 2.7
  },
  {
    "id": "icon_book_leaf",
    "category": "icons",
    "label_cn": "吧台图鉴手账图标",
    "donor_screen": "U02",
    "source_layer": "U02/L02_wing_icons_and_badges.png",
    "slice": "sprite",
    "file_png": "icons/icon_book_leaf.png",
    "file_webp": "icons/icon_book_leaf.webp",
    "size": [
      141,
      137
    ],
    "bbox_norm_in_donor": [
      0.0608,
      0.3904,
      0.0922,
      0.0504
    ],
    "used_in": [
      "U02",
      "U08"
    ],
    "reuse_count": 2,
    "png_kb": 30.0,
    "webp_kb": 3.0
  },
  {
    "id": "icon_supply_bag",
    "category": "icons",
    "label_cn": "补给/星袋图标",
    "donor_screen": "U02",
    "source_layer": "U02/L02_wing_icons_and_badges.png",
    "slice": "sprite",
    "file_png": "icons/icon_supply_bag.png",
    "file_webp": "icons/icon_supply_bag.webp",
    "size": [
      128,
      130
    ],
    "bbox_norm_in_donor": [
      0.8458,
      0.2945,
      0.0837,
      0.0478
    ],
    "used_in": [
      "U02",
      "U07"
    ],
    "reuse_count": 2,
    "png_kb": 30.1,
    "webp_kb": 3.2
  },
  {
    "id": "badge_coral_dot_blank",
    "category": "common",
    "label_cn": "全局空白珊瑚红圆角标(动态数字)",
    "donor_screen": "U06",
    "source_layer": "U06/L01_targeting_vfx_and_hint_blank.png",
    "slice": "sprite",
    "file_png": "common/badge_coral_dot_blank.png",
    "file_webp": "common/badge_coral_dot_blank.webp",
    "size": [
      100,
      108
    ],
    "bbox_norm_in_donor": [
      0.415,
      0.8364,
      0.0654,
      0.0397
    ],
    "used_in": [
      "U02",
      "U04",
      "U05",
      "U06"
    ],
    "reuse_count": 4,
    "png_kb": 17.0,
    "webp_kb": 2.1
  },
  {
    "id": "icon_vinyl_disc_note",
    "category": "icons",
    "label_cn": "黑胶点唱机图标",
    "donor_screen": "U02",
    "source_layer": "U02/L02_wing_icons_and_badges.png",
    "slice": "sprite",
    "file_png": "icons/icon_vinyl_disc_note.png",
    "file_webp": "icons/icon_vinyl_disc_note.webp",
    "size": [
      164,
      136
    ],
    "bbox_norm_in_donor": [
      0.8438,
      0.3915,
      0.1072,
      0.05
    ],
    "used_in": [
      "U02",
      "U09",
      "U11"
    ],
    "reuse_count": 3,
    "png_kb": 37.4,
    "webp_kb": 4.3
  },
  {
    "id": "awning_top_strip",
    "category": "hud",
    "label_cn": "顶部条纹海滩雨棚(平铺复用)",
    "donor_screen": "U04",
    "source_layer": "U04/L01_awning_top_strip.png",
    "slice": "tile-x",
    "file_png": "hud/awning_top_strip.png",
    "file_webp": "hud/awning_top_strip.webp",
    "size": [
      1530,
      424
    ],
    "bbox_norm_in_donor": [
      0.0,
      0.0,
      1.0,
      0.1559
    ],
    "used_in": [
      "U03A",
      "U04",
      "U05",
      "U06"
    ],
    "reuse_count": 4,
    "png_kb": 627.1,
    "webp_kb": 20.0
  },
  {
    "id": "btn_pause_pebble",
    "category": "hud",
    "label_cn": "局内暂停按钮⏸",
    "donor_screen": "U04",
    "source_layer": "U04/L02_hud_containers_blank.png",
    "slice": "sprite",
    "file_png": "hud/btn_pause_pebble.png",
    "file_webp": "hud/btn_pause_pebble.webp",
    "size": [
      162,
      127
    ],
    "bbox_norm_in_donor": [
      0.0399,
      0.0813,
      0.1059,
      0.0467
    ],
    "used_in": [
      "U03A",
      "U04",
      "U05",
      "U06"
    ],
    "reuse_count": 4,
    "png_kb": 34.4,
    "webp_kb": 4.5
  },
  {
    "id": "badge_level_plaque",
    "category": "hud",
    "label_cn": "局内静态关数底板",
    "donor_screen": "U04",
    "source_layer": "U04/L02_hud_containers_blank.png",
    "slice": "3-slice",
    "file_png": "hud/badge_level_plaque.png",
    "file_webp": "hud/badge_level_plaque.webp",
    "size": [
      403,
      125
    ],
    "bbox_norm_in_donor": [
      0.1647,
      0.0816,
      0.2634,
      0.046
    ],
    "used_in": [
      "U03A",
      "U04",
      "U05",
      "U06"
    ],
    "reuse_count": 4,
    "png_kb": 66.0,
    "webp_kb": 6.0
  },
  {
    "id": "goal_card_wave_mint",
    "category": "hud",
    "label_cn": "目标波浪卡底·薄荷",
    "donor_screen": "U04",
    "source_layer": "U04/L02_hud_containers_blank.png",
    "slice": "9-slice",
    "file_png": "hud/goal_card_wave_mint.png",
    "file_webp": "hud/goal_card_wave_mint.webp",
    "size": [
      656,
      255
    ],
    "bbox_norm_in_donor": [
      0.0634,
      0.1776,
      0.4288,
      0.0938
    ],
    "used_in": [
      "U03A",
      "U04",
      "U06"
    ],
    "reuse_count": 3,
    "png_kb": 201.2,
    "webp_kb": 11.8
  },
  {
    "id": "goal_card_wave_yellow",
    "category": "hud",
    "label_cn": "目标波浪卡底·暖黄",
    "donor_screen": "U04",
    "source_layer": "U04/L02_hud_containers_blank.png",
    "slice": "9-slice",
    "file_png": "hud/goal_card_wave_yellow.png",
    "file_webp": "hud/goal_card_wave_yellow.webp",
    "size": [
      655,
      255
    ],
    "bbox_norm_in_donor": [
      0.5,
      0.1776,
      0.4281,
      0.0938
    ],
    "used_in": [
      "U04",
      "U06"
    ],
    "reuse_count": 2,
    "png_kb": 199.5,
    "webp_kb": 11.7
  },
  {
    "id": "tool_pebble_wave_blank",
    "category": "hud",
    "label_cn": "底部梨形海浪道具底板(4×复用)",
    "donor_screen": "U04",
    "source_layer": "U04/L02_hud_containers_blank.png",
    "slice": "sprite",
    "file_png": "hud/tool_pebble_wave_blank.png",
    "file_webp": "hud/tool_pebble_wave_blank.webp",
    "size": [
      334,
      254
    ],
    "bbox_norm_in_donor": [
      0.032,
      0.8776,
      0.2183,
      0.0934
    ],
    "used_in": [
      "U03A",
      "U04",
      "U05",
      "U06"
    ],
    "reuse_count": 4,
    "png_kb": 109.4,
    "webp_kb": 8.5
  },
  {
    "id": "icon_goal_cocktail",
    "category": "hud",
    "label_cn": "局内目标·特调鸡尾酒图标",
    "donor_screen": "U04",
    "source_layer": "U04/L03_hud_icons_and_badges.png",
    "slice": "sprite",
    "file_png": "hud/icon_goal_cocktail.png",
    "file_webp": "hud/icon_goal_cocktail.webp",
    "size": [
      148,
      158
    ],
    "bbox_norm_in_donor": [
      0.083,
      0.1618,
      0.0967,
      0.0581
    ],
    "used_in": [
      "U03A",
      "U04",
      "U06"
    ],
    "reuse_count": 3,
    "png_kb": 40.9,
    "webp_kb": 5.5
  },
  {
    "id": "icon_goal_cooler",
    "category": "hud",
    "label_cn": "局内目标·海滩麻绳冰桶图标",
    "donor_screen": "U04",
    "source_layer": "U04/L03_hud_icons_and_badges.png",
    "slice": "sprite",
    "file_png": "hud/icon_goal_cooler.png",
    "file_webp": "hud/icon_goal_cooler.webp",
    "size": [
      143,
      102
    ],
    "bbox_norm_in_donor": [
      0.5366,
      0.1676,
      0.0935,
      0.0375
    ],
    "used_in": [
      "U04",
      "U06"
    ],
    "reuse_count": 2,
    "png_kb": 25.3,
    "webp_kb": 3.5
  },
  {
    "id": "bar_goal_star_progress",
    "category": "hud",
    "label_cn": "目标迷你星级进度条",
    "donor_screen": "U04",
    "source_layer": "U04/L03_hud_icons_and_badges.png",
    "slice": "sprite",
    "file_png": "hud/bar_goal_star_progress.png",
    "file_webp": "hud/bar_goal_star_progress.webp",
    "size": [
      464,
      58
    ],
    "bbox_norm_in_donor": [
      0.1235,
      0.2287,
      0.3033,
      0.0213
    ],
    "used_in": [
      "U04",
      "U06"
    ],
    "reuse_count": 2,
    "png_kb": 45.1,
    "webp_kb": 5.4
  },
  {
    "id": "dots_goal_cooler_checks",
    "category": "hud",
    "label_cn": "开冰箱目标进度点组",
    "donor_screen": "U04",
    "source_layer": "U04/L03_hud_icons_and_badges.png",
    "slice": "sprite",
    "file_png": "hud/dots_goal_cooler_checks.png",
    "file_webp": "hud/dots_goal_cooler_checks.webp",
    "size": [
      270,
      70
    ],
    "bbox_norm_in_donor": [
      0.6346,
      0.225,
      0.1765,
      0.0257
    ],
    "used_in": [
      "U04",
      "U06"
    ],
    "reuse_count": 2,
    "png_kb": 29.3,
    "webp_kb": 2.9
  },
  {
    "id": "icon_tool_undo",
    "category": "hud",
    "label_cn": "工具图标·撤回箭头",
    "donor_screen": "U04",
    "source_layer": "U04/L03_hud_icons_and_badges.png",
    "slice": "sprite",
    "file_png": "hud/icon_tool_undo.png",
    "file_webp": "hud/icon_tool_undo.webp",
    "size": [
      119,
      110
    ],
    "bbox_norm_in_donor": [
      0.1052,
      0.8864,
      0.0778,
      0.0404
    ],
    "used_in": [
      "U03A",
      "U04",
      "U05",
      "U06",
      "U15"
    ],
    "reuse_count": 5,
    "png_kb": 21.9,
    "webp_kb": 2.5
  },
  {
    "id": "icon_tool_hammer",
    "category": "hud",
    "label_cn": "工具图标·碎盘木锤",
    "donor_screen": "U04",
    "source_layer": "U04/L03_hud_icons_and_badges.png",
    "slice": "sprite",
    "file_png": "hud/icon_tool_hammer.png",
    "file_webp": "hud/icon_tool_hammer.webp",
    "size": [
      137,
      120
    ],
    "bbox_norm_in_donor": [
      0.3307,
      0.8816,
      0.0895,
      0.0441
    ],
    "used_in": [
      "U03A",
      "U04",
      "U05",
      "U06",
      "U15"
    ],
    "reuse_count": 5,
    "png_kb": 29.1,
    "webp_kb": 2.9
  },
  {
    "id": "icon_tool_reroll",
    "category": "hud",
    "label_cn": "工具图标·换一批循环箭",
    "donor_screen": "U04",
    "source_layer": "U04/L03_hud_icons_and_badges.png",
    "slice": "sprite",
    "file_png": "hud/icon_tool_reroll.png",
    "file_webp": "hud/icon_tool_reroll.webp",
    "size": [
      115,
      109
    ],
    "bbox_norm_in_donor": [
      0.566,
      0.8857,
      0.0752,
      0.0401
    ],
    "used_in": [
      "U03A",
      "U04",
      "U05",
      "U06"
    ],
    "reuse_count": 4,
    "png_kb": 24.2,
    "webp_kb": 3.4
  },
  {
    "id": "icon_tool_wand",
    "category": "hud",
    "label_cn": "工具图标·清整列魔法棒",
    "donor_screen": "U04",
    "source_layer": "U04/L03_hud_icons_and_badges.png",
    "slice": "sprite",
    "file_png": "hud/icon_tool_wand.png",
    "file_webp": "hud/icon_tool_wand.webp",
    "size": [
      135,
      114
    ],
    "bbox_norm_in_donor": [
      0.7948,
      0.8842,
      0.0882,
      0.0419
    ],
    "used_in": [
      "U03A",
      "U04",
      "U05",
      "U06"
    ],
    "reuse_count": 4,
    "png_kb": 27.7,
    "webp_kb": 3.3
  },
  {
    "id": "ftue_goal_single_cloud",
    "category": "hud",
    "label_cn": "新手单目标云朵底板",
    "donor_screen": "U03A",
    "source_layer": "U03A/L01_ftue_unique_overlay.png",
    "slice": "9-slice",
    "file_png": "hud/ftue_goal_single_cloud.png",
    "file_webp": "hud/ftue_goal_single_cloud.webp",
    "size": [
      1033,
      337
    ],
    "bbox_norm_in_donor": [
      0.1503,
      0.118,
      0.6752,
      0.1239
    ],
    "used_in": [
      "U03A"
    ],
    "reuse_count": 1,
    "png_kb": 396.4,
    "webp_kb": 14.5
  },
  {
    "id": "ftue_guide_cloud_blank",
    "category": "hud",
    "label_cn": "新手引导云朵对话框底",
    "donor_screen": "U03A",
    "source_layer": "U03A/L01_ftue_unique_overlay.png",
    "slice": "9-slice",
    "file_png": "hud/ftue_guide_cloud_blank.png",
    "file_webp": "hud/ftue_guide_cloud_blank.webp",
    "size": [
      1193,
      336
    ],
    "bbox_norm_in_donor": [
      0.0425,
      0.2279,
      0.7797,
      0.1235
    ],
    "used_in": [
      "U03A"
    ],
    "reuse_count": 1,
    "png_kb": 491.1,
    "webp_kb": 26.7
  },
  {
    "id": "ftue_slot_glow_frame",
    "category": "hud",
    "label_cn": "新手盘面发光高亮框",
    "donor_screen": "U03A",
    "source_layer": "U03A/L01_ftue_unique_overlay.png",
    "slice": "9-slice",
    "file_png": "hud/ftue_slot_glow_frame.png",
    "file_webp": "hud/ftue_slot_glow_frame.webp",
    "size": [
      445,
      269
    ],
    "bbox_norm_in_donor": [
      0.3536,
      0.4787,
      0.2908,
      0.0989
    ],
    "used_in": [
      "U03A"
    ],
    "reuse_count": 1,
    "png_kb": 146.9,
    "webp_kb": 12.8
  },
  {
    "id": "ftue_drag_arc_arrow",
    "category": "hud",
    "label_cn": "新手拖拽虚线弧箭头",
    "donor_screen": "U03A",
    "source_layer": "U03A/L02_ftue_hand_and_arc.png",
    "slice": "sprite",
    "file_png": "hud/ftue_drag_arc_arrow.png",
    "file_webp": "hud/ftue_drag_arc_arrow.webp",
    "size": [
      484,
      486
    ],
    "bbox_norm_in_donor": [
      0.2007,
      0.5331,
      0.3163,
      0.1787
    ],
    "used_in": [
      "U03A"
    ],
    "reuse_count": 1,
    "png_kb": 268.3,
    "webp_kb": 18.3
  },
  {
    "id": "ftue_pointer_glove",
    "category": "hud",
    "label_cn": "新手引导白手套指针",
    "donor_screen": "U03A",
    "source_layer": "U03A/L02_ftue_hand_and_arc.png",
    "slice": "sprite",
    "file_png": "hud/ftue_pointer_glove.png",
    "file_webp": "hud/ftue_pointer_glove.webp",
    "size": [
      137,
      148
    ],
    "bbox_norm_in_donor": [
      0.5216,
      0.5467,
      0.0895,
      0.0544
    ],
    "used_in": [
      "U03A"
    ],
    "reuse_count": 1,
    "png_kb": 32.3,
    "webp_kb": 4.8
  },
  {
    "id": "order_dual_cards_blank",
    "category": "hud",
    "label_cn": "B+双单点单组合卡底(含桥接条)",
    "donor_screen": "U05",
    "source_layer": "U05/L01_order_cards_blank.png",
    "slice": "9-slice",
    "file_png": "hud/order_dual_cards_blank.png",
    "file_webp": "hud/order_dual_cards_blank.webp",
    "size": [
      1357,
      356
    ],
    "bbox_norm_in_donor": [
      0.0549,
      0.1357,
      0.8869,
      0.1309
    ],
    "used_in": [
      "U05"
    ],
    "reuse_count": 1,
    "png_kb": 558.2,
    "webp_kb": 33.6
  },
  {
    "id": "tool_target_dashed_box",
    "category": "hud",
    "label_cn": "道具瞄准珊瑚虚线靶框",
    "donor_screen": "U06",
    "source_layer": "U06/L01_targeting_vfx_and_hint_blank.png",
    "slice": "9-slice",
    "file_png": "hud/tool_target_dashed_box.png",
    "file_webp": "hud/tool_target_dashed_box.webp",
    "size": [
      421,
      260
    ],
    "bbox_norm_in_donor": [
      0.3608,
      0.3478,
      0.2752,
      0.0956
    ],
    "used_in": [
      "U06"
    ],
    "reuse_count": 1,
    "png_kb": 179.5,
    "webp_kb": 25.3
  },
  {
    "id": "tool_hint_cloud_blank",
    "category": "hud",
    "label_cn": "道具操作提示云朵横条",
    "donor_screen": "U06",
    "source_layer": "U06/L01_targeting_vfx_and_hint_blank.png",
    "slice": "9-slice",
    "file_png": "hud/tool_hint_cloud_blank.png",
    "file_webp": "hud/tool_hint_cloud_blank.webp",
    "size": [
      1165,
      261
    ],
    "bbox_norm_in_donor": [
      0.117,
      0.7441,
      0.7614,
      0.096
    ],
    "used_in": [
      "U06"
    ],
    "reuse_count": 1,
    "png_kb": 342.2,
    "webp_kb": 13.9
  },
  {
    "id": "tool_active_coral_ring",
    "category": "hud",
    "label_cn": "道具激活态珊瑚高亮外圈",
    "donor_screen": "U06",
    "source_layer": "U06/L01_targeting_vfx_and_hint_blank.png",
    "slice": "sprite",
    "file_png": "hud/tool_active_coral_ring.png",
    "file_webp": "hud/tool_active_coral_ring.webp",
    "size": [
      361,
      317
    ],
    "bbox_norm_in_donor": [
      0.2523,
      0.8338,
      0.2359,
      0.1165
    ],
    "used_in": [
      "U06"
    ],
    "reuse_count": 1,
    "png_kb": 147.7,
    "webp_kb": 9.4
  },
  {
    "id": "panel_cloud_wave_cream",
    "category": "panels",
    "label_cn": "全局波浪云朵手账大面板(5屏复用)",
    "donor_screen": "U07",
    "source_layer": "U07/L01_panel_cloud_wave_blank.png",
    "slice": "9-slice",
    "file_png": "panels/panel_cloud_wave_cream.png",
    "file_webp": "panels/panel_cloud_wave_cream.webp",
    "size": [
      1530,
      2356
    ],
    "bbox_norm_in_donor": [
      0.0,
      0.1077,
      1.0,
      0.8662
    ],
    "used_in": [
      "U07",
      "U08",
      "U09",
      "U10",
      "U11"
    ],
    "reuse_count": 5,
    "png_kb": 3232.2,
    "webp_kb": 37.8
  },
  {
    "id": "btn_close_x",
    "category": "common",
    "label_cn": "全局奶油关闭按钮×(6屏复用)",
    "donor_screen": "U07",
    "source_layer": "U07/L01_panel_cloud_wave_blank.png",
    "slice": "sprite",
    "file_png": "common/btn_close_x.png",
    "file_webp": "common/btn_close_x.webp",
    "size": [
      152,
      149
    ],
    "bbox_norm_in_donor": [
      0.8549,
      0.1592,
      0.0993,
      0.0548
    ],
    "used_in": [
      "U07",
      "U08",
      "U09",
      "U10",
      "U11",
      "U13"
    ],
    "reuse_count": 6,
    "png_kb": 30.4,
    "webp_kb": 2.5
  },
  {
    "id": "pill_olive_badge",
    "category": "common",
    "label_cn": "全局橄榄金计数胶囊",
    "donor_screen": "U07",
    "source_layer": "U07/L01_panel_cloud_wave_blank.png",
    "slice": "9-slice",
    "file_png": "common/pill_olive_badge.png",
    "file_webp": "common/pill_olive_badge.webp",
    "size": [
      335,
      164
    ],
    "bbox_norm_in_donor": [
      0.6124,
      0.1588,
      0.219,
      0.0603
    ],
    "used_in": [
      "U07",
      "U08",
      "U09"
    ],
    "reuse_count": 3,
    "png_kb": 61.9,
    "webp_kb": 3.6
  },
  {
    "id": "tab_cloud_strip_fused",
    "category": "common",
    "label_cn": "融云标签整条(3屏复用)",
    "donor_screen": "U07",
    "source_layer": "U07/L02_tabs_and_cards_blank.png",
    "slice": "9-slice",
    "file_png": "common/tab_cloud_strip_fused.png",
    "file_webp": "common/tab_cloud_strip_fused.webp",
    "size": [
      1383,
      177
    ],
    "bbox_norm_in_donor": [
      0.0484,
      0.2496,
      0.9039,
      0.0651
    ],
    "used_in": [
      "U07",
      "U08",
      "U10"
    ],
    "reuse_count": 3,
    "png_kb": 289.8,
    "webp_kb": 12.8
  },
  {
    "id": "card_wave_mint",
    "category": "cards",
    "label_cn": "粉彩波浪卡底·薄荷(100关/图鉴复用)",
    "donor_screen": "U07",
    "source_layer": "U07/L02_tabs_and_cards_blank.png",
    "slice": "9-slice",
    "file_png": "cards/card_wave_mint.png",
    "file_webp": "cards/card_wave_mint.webp",
    "size": [
      280,
      285
    ],
    "bbox_norm_in_donor": [
      0.0333,
      0.4,
      0.183,
      0.1048
    ],
    "used_in": [
      "U07",
      "U08"
    ],
    "reuse_count": 2,
    "png_kb": 93.6,
    "webp_kb": 4.7
  },
  {
    "id": "card_wave_yellow",
    "category": "cards",
    "label_cn": "粉彩波浪卡底·明黄(100关/图鉴复用)",
    "donor_screen": "U07",
    "source_layer": "U07/L02_tabs_and_cards_blank.png",
    "slice": "9-slice",
    "file_png": "cards/card_wave_yellow.png",
    "file_webp": "cards/card_wave_yellow.webp",
    "size": [
      271,
      283
    ],
    "bbox_norm_in_donor": [
      0.4085,
      0.4007,
      0.1771,
      0.104
    ],
    "used_in": [
      "U07",
      "U08"
    ],
    "reuse_count": 2,
    "png_kb": 93.8,
    "webp_kb": 4.8
  },
  {
    "id": "card_wave_peach",
    "category": "cards",
    "label_cn": "粉彩波浪卡底·蜜桃(100关/图鉴复用)",
    "donor_screen": "U07",
    "source_layer": "U07/L02_tabs_and_cards_blank.png",
    "slice": "9-slice",
    "file_png": "cards/card_wave_peach.png",
    "file_webp": "cards/card_wave_peach.webp",
    "size": [
      268,
      282
    ],
    "bbox_norm_in_donor": [
      0.5915,
      0.4011,
      0.1752,
      0.1037
    ],
    "used_in": [
      "U07",
      "U08"
    ],
    "reuse_count": 2,
    "png_kb": 90.0,
    "webp_kb": 4.8
  },
  {
    "id": "card_wave_sky",
    "category": "cards",
    "label_cn": "粉彩波浪卡底·海蓝(Boss关复用)",
    "donor_screen": "U07",
    "source_layer": "U07/L02_tabs_and_cards_blank.png",
    "slice": "9-slice",
    "file_png": "cards/card_wave_sky.png",
    "file_webp": "cards/card_wave_sky.webp",
    "size": [
      276,
      268
    ],
    "bbox_norm_in_donor": [
      0.783,
      0.5154,
      0.1804,
      0.0985
    ],
    "used_in": [
      "U07"
    ],
    "reuse_count": 1,
    "png_kb": 88.2,
    "webp_kb": 4.6
  },
  {
    "id": "card_current_yellow_stripe",
    "category": "cards",
    "label_cn": "高亮斜纹卡底·青边明黄(当前关/选中态)",
    "donor_screen": "U07",
    "source_layer": "U07/L02_tabs_and_cards_blank.png",
    "slice": "9-slice",
    "file_png": "cards/card_current_yellow_stripe.png",
    "file_webp": "cards/card_current_yellow_stripe.webp",
    "size": [
      319,
      307
    ],
    "bbox_norm_in_donor": [
      0.7673,
      0.3897,
      0.2085,
      0.1129
    ],
    "used_in": [
      "U07",
      "U08"
    ],
    "reuse_count": 2,
    "png_kb": 120.4,
    "webp_kb": 8.2
  },
  {
    "id": "icon_star_filled",
    "category": "icons",
    "label_cn": "全局实体立体金星",
    "donor_screen": "U07",
    "source_layer": "U07/L03_shared_micro_icons.png",
    "slice": "sprite",
    "file_png": "icons/icon_star_filled.png",
    "file_webp": "icons/icon_star_filled.webp",
    "size": [
      78,
      73
    ],
    "bbox_norm_in_donor": [
      0.9118,
      0.5136,
      0.051,
      0.0268
    ],
    "used_in": [
      "U02",
      "U07",
      "U14"
    ],
    "reuse_count": 3,
    "png_kb": 11.4,
    "webp_kb": 1.5
  },
  {
    "id": "icon_star_empty",
    "category": "icons",
    "label_cn": "全局空心待冲星槽",
    "donor_screen": "U07",
    "source_layer": "U07/L03_shared_micro_icons.png",
    "slice": "sprite",
    "file_png": "icons/icon_star_empty.png",
    "file_webp": "icons/icon_star_empty.webp",
    "size": [
      70,
      66
    ],
    "bbox_norm_in_donor": [
      0.8967,
      0.4522,
      0.0458,
      0.0243
    ],
    "used_in": [
      "U07",
      "U14"
    ],
    "reuse_count": 2,
    "png_kb": 9.4,
    "webp_kb": 1.5
  },
  {
    "id": "icon_crown_gold",
    "category": "icons",
    "label_cn": "全局金色小皇冠",
    "donor_screen": "U07",
    "source_layer": "U07/L03_shared_micro_icons.png",
    "slice": "sprite",
    "file_png": "icons/icon_crown_gold.png",
    "file_webp": "icons/icon_crown_gold.webp",
    "size": [
      113,
      80
    ],
    "bbox_norm_in_donor": [
      0.8935,
      0.3757,
      0.0739,
      0.0294
    ],
    "used_in": [
      "U07",
      "U09",
      "U10"
    ],
    "reuse_count": 3,
    "png_kb": 17.6,
    "webp_kb": 2.4
  },
  {
    "id": "icon_check_green",
    "category": "icons",
    "label_cn": "全局通关绿对勾",
    "donor_screen": "U07",
    "source_layer": "U07/L03_shared_micro_icons.png",
    "slice": "sprite",
    "file_png": "icons/icon_check_green.png",
    "file_webp": "icons/icon_check_green.webp",
    "size": [
      87,
      76
    ],
    "bbox_norm_in_donor": [
      0.1647,
      0.3974,
      0.0569,
      0.0279
    ],
    "used_in": [
      "U07",
      "U11"
    ],
    "reuse_count": 2,
    "png_kb": 11.3,
    "webp_kb": 1.5
  },
  {
    "id": "icon_leaf_mint",
    "category": "icons",
    "label_cn": "全局动森薄荷叶章",
    "donor_screen": "U07",
    "source_layer": "U07/L03_shared_micro_icons.png",
    "slice": "sprite",
    "file_png": "icons/icon_leaf_mint.png",
    "file_webp": "icons/icon_leaf_mint.webp",
    "size": [
      68,
      68
    ],
    "bbox_norm_in_donor": [
      0.1078,
      0.3305,
      0.0444,
      0.025
    ],
    "used_in": [
      "U04",
      "U07",
      "U09"
    ],
    "reuse_count": 3,
    "png_kb": 8.4,
    "webp_kb": 1.1
  },
  {
    "id": "sku_rose_martini",
    "category": "skus",
    "label_cn": "立绘·红粉佳人",
    "donor_screen": "U08",
    "source_layer": "U08/L01_sku_portraits_and_locked.png",
    "slice": "sprite",
    "file_png": "skus/sku_rose_martini.png",
    "file_webp": "skus/sku_rose_martini.webp",
    "size": [
      251,
      323
    ],
    "bbox_norm_in_donor": [
      0.0882,
      0.2952,
      0.1641,
      0.1187
    ],
    "used_in": [
      "U04",
      "U08"
    ],
    "reuse_count": 2,
    "png_kb": 133.4,
    "webp_kb": 10.8
  },
  {
    "id": "sku_blue_mojito",
    "category": "skus",
    "label_cn": "立绘·海盐莫吉托",
    "donor_screen": "U08",
    "source_layer": "U08/L01_sku_portraits_and_locked.png",
    "slice": "sprite",
    "file_png": "skus/sku_blue_mojito.png",
    "file_webp": "skus/sku_blue_mojito.webp",
    "size": [
      232,
      313
    ],
    "bbox_norm_in_donor": [
      0.5516,
      0.2952,
      0.1516,
      0.1151
    ],
    "used_in": [
      "U05",
      "U08"
    ],
    "reuse_count": 2,
    "png_kb": 128.3,
    "webp_kb": 12.2
  },
  {
    "id": "sku_berry_cake",
    "category": "skus",
    "label_cn": "立绘·草莓奶油蛋糕",
    "donor_screen": "U08",
    "source_layer": "U08/L01_sku_portraits_and_locked.png",
    "slice": "sprite",
    "file_png": "skus/sku_berry_cake.png",
    "file_webp": "skus/sku_berry_cake.webp",
    "size": [
      325,
      313
    ],
    "bbox_norm_in_donor": [
      0.0569,
      0.4353,
      0.2124,
      0.1151
    ],
    "used_in": [
      "U05",
      "U08"
    ],
    "reuse_count": 2,
    "png_kb": 164.0,
    "webp_kb": 12.6
  },
  {
    "id": "sku_caramel_pudding",
    "category": "skus",
    "label_cn": "立绘·焦糖布丁",
    "donor_screen": "U08",
    "source_layer": "U08/L01_sku_portraits_and_locked.png",
    "slice": "sprite",
    "file_png": "skus/sku_caramel_pudding.png",
    "file_webp": "skus/sku_caramel_pudding.webp",
    "size": [
      347,
      274
    ],
    "bbox_norm_in_donor": [
      0.5203,
      0.4449,
      0.2268,
      0.1007
    ],
    "used_in": [
      "U05",
      "U08"
    ],
    "reuse_count": 2,
    "png_kb": 149.8,
    "webp_kb": 11.2
  },
  {
    "id": "sku_peach_bellini",
    "category": "skus",
    "label_cn": "立绘·蜜桃贝里尼",
    "donor_screen": "U08",
    "source_layer": "U08/L01_sku_portraits_and_locked.png",
    "slice": "sprite",
    "file_png": "skus/sku_peach_bellini.png",
    "file_webp": "skus/sku_peach_bellini.webp",
    "size": [
      213,
      361
    ],
    "bbox_norm_in_donor": [
      0.1059,
      0.5684,
      0.1392,
      0.1327
    ],
    "used_in": [
      "U05",
      "U08",
      "U09"
    ],
    "reuse_count": 3,
    "png_kb": 121.7,
    "webp_kb": 9.8
  },
  {
    "id": "sku_matcha_mousse",
    "category": "skus",
    "label_cn": "立绘·抹茶千层",
    "donor_screen": "U08",
    "source_layer": "U08/L01_sku_portraits_and_locked.png",
    "slice": "sprite",
    "file_png": "skus/sku_matcha_mousse.png",
    "file_webp": "skus/sku_matcha_mousse.webp",
    "size": [
      357,
      288
    ],
    "bbox_norm_in_donor": [
      0.5176,
      0.5853,
      0.2333,
      0.1059
    ],
    "used_in": [
      "U08"
    ],
    "reuse_count": 1,
    "png_kb": 174.5,
    "webp_kb": 13.1
  },
  {
    "id": "sku_locked_cocktail",
    "category": "skus",
    "label_cn": "未解锁问号剪影(杯型)",
    "donor_screen": "U08",
    "source_layer": "U08/L01_sku_portraits_and_locked.png",
    "slice": "sprite",
    "file_png": "skus/sku_locked_cocktail.png",
    "file_webp": "skus/sku_locked_cocktail.webp",
    "size": [
      228,
      305
    ],
    "bbox_norm_in_donor": [
      0.0843,
      0.7243,
      0.149,
      0.1121
    ],
    "used_in": [
      "U08"
    ],
    "reuse_count": 1,
    "png_kb": 88.4,
    "webp_kb": 5.5
  },
  {
    "id": "sku_locked_cup",
    "category": "skus",
    "label_cn": "未解锁问号剪影(饮杯)",
    "donor_screen": "U08",
    "source_layer": "U08/L01_sku_portraits_and_locked.png",
    "slice": "sprite",
    "file_png": "skus/sku_locked_cup.png",
    "file_webp": "skus/sku_locked_cup.webp",
    "size": [
      200,
      302
    ],
    "bbox_norm_in_donor": [
      0.5595,
      0.7221,
      0.1307,
      0.111
    ],
    "used_in": [
      "U08"
    ],
    "reuse_count": 1,
    "png_kb": 76.7,
    "webp_kb": 5.0
  },
  {
    "id": "strip_tasting_mint",
    "category": "common",
    "label_cn": "底部品鉴薄荷波浪条",
    "donor_screen": "U08",
    "source_layer": "U08/L02_tasting_strip_blank.png",
    "slice": "9-slice",
    "file_png": "common/strip_tasting_mint.png",
    "file_webp": "common/strip_tasting_mint.webp",
    "size": [
      1481,
      338
    ],
    "bbox_norm_in_donor": [
      0.0157,
      0.854,
      0.968,
      0.1243
    ],
    "used_in": [
      "U08",
      "U14"
    ],
    "reuse_count": 2,
    "png_kb": 574.8,
    "webp_kb": 25.8
  },
  {
    "id": "banner_daily_sunset_blank",
    "category": "meta",
    "label_cn": "今日限定日落渐变横幅底",
    "donor_screen": "U09",
    "source_layer": "U09/L01_daily_banner_and_calendar_blank.png",
    "slice": "9-slice",
    "file_png": "meta/banner_daily_sunset_blank.png",
    "file_webp": "meta/banner_daily_sunset_blank.webp",
    "size": [
      1446,
      472
    ],
    "bbox_norm_in_donor": [
      0.0235,
      0.2437,
      0.9451,
      0.1735
    ],
    "used_in": [
      "U09"
    ],
    "reuse_count": 1,
    "png_kb": 669.4,
    "webp_kb": 14.8
  },
  {
    "id": "cal_day_stamped_green",
    "category": "meta",
    "label_cn": "日历已打卡绿格(复用)",
    "donor_screen": "U09",
    "source_layer": "U09/L01_daily_banner_and_calendar_blank.png",
    "slice": "sprite",
    "file_png": "meta/cal_day_stamped_green.png",
    "file_webp": "meta/cal_day_stamped_green.webp",
    "size": [
      204,
      179
    ],
    "bbox_norm_in_donor": [
      0.0418,
      0.6151,
      0.1333,
      0.0658
    ],
    "used_in": [
      "U09"
    ],
    "reuse_count": 1,
    "png_kb": 51.7,
    "webp_kb": 3.6
  },
  {
    "id": "cal_day_today_teal",
    "category": "meta",
    "label_cn": "日历今日青绿歪格",
    "donor_screen": "U09",
    "source_layer": "U09/L01_daily_banner_and_calendar_blank.png",
    "slice": "sprite",
    "file_png": "meta/cal_day_today_teal.png",
    "file_webp": "meta/cal_day_today_teal.webp",
    "size": [
      217,
      179
    ],
    "bbox_norm_in_donor": [
      0.3,
      0.6893,
      0.1418,
      0.0658
    ],
    "used_in": [
      "U09"
    ],
    "reuse_count": 1,
    "png_kb": 46.9,
    "webp_kb": 3.7
  },
  {
    "id": "cal_day_idle_cream",
    "category": "meta",
    "label_cn": "日历未打卡奶油格(复用)",
    "donor_screen": "U09",
    "source_layer": "U09/L01_daily_banner_and_calendar_blank.png",
    "slice": "sprite",
    "file_png": "meta/cal_day_idle_cream.png",
    "file_webp": "meta/cal_day_idle_cream.webp",
    "size": [
      188,
      166
    ],
    "bbox_norm_in_donor": [
      0.4458,
      0.6904,
      0.1229,
      0.061
    ],
    "used_in": [
      "U09"
    ],
    "reuse_count": 1,
    "png_kb": 42.3,
    "webp_kb": 2.9
  },
  {
    "id": "art_daily_peach_cocktail",
    "category": "meta",
    "label_cn": "日落蜜桃特调主插画",
    "donor_screen": "U09",
    "source_layer": "U09/L02_daily_unique_icons.png",
    "slice": "sprite",
    "file_png": "meta/art_daily_peach_cocktail.png",
    "file_webp": "meta/art_daily_peach_cocktail.webp",
    "size": [
      463,
      556
    ],
    "bbox_norm_in_donor": [
      0.0418,
      0.2118,
      0.3026,
      0.2044
    ],
    "used_in": [
      "U09"
    ],
    "reuse_count": 1,
    "png_kb": 427.1,
    "webp_kb": 34.1
  },
  {
    "id": "icon_milestone_gift_7d",
    "category": "icons",
    "label_cn": "7天里程碑礼盒图标",
    "donor_screen": "U09",
    "source_layer": "U09/L02_daily_unique_icons.png",
    "slice": "sprite",
    "file_png": "icons/icon_milestone_gift_7d.png",
    "file_webp": "icons/icon_milestone_gift_7d.webp",
    "size": [
      152,
      146
    ],
    "bbox_norm_in_donor": [
      0.3118,
      0.507,
      0.0993,
      0.0537
    ],
    "used_in": [
      "U09"
    ],
    "reuse_count": 1,
    "png_kb": 38.7,
    "webp_kb": 4.7
  },
  {
    "id": "icon_milestone_umbrella_30d",
    "category": "icons",
    "label_cn": "30天里程碑遮阳伞图标",
    "donor_screen": "U09",
    "source_layer": "U09/L02_daily_unique_icons.png",
    "slice": "sprite",
    "file_png": "icons/icon_milestone_umbrella_30d.png",
    "file_webp": "icons/icon_milestone_umbrella_30d.webp",
    "size": [
      205,
      191
    ],
    "bbox_norm_in_donor": [
      0.7922,
      0.4945,
      0.134,
      0.0702
    ],
    "used_in": [
      "U09"
    ],
    "reuse_count": 1,
    "png_kb": 65.4,
    "webp_kb": 5.9
  },
  {
    "id": "podium_beach_3tier_blank",
    "category": "meta",
    "label_cn": "海风高分榜沙滩三领奖台(无字)",
    "donor_screen": "U10",
    "source_layer": "U10/L01_podiums_and_myrank_blank.png",
    "slice": "sprite",
    "file_png": "meta/podium_beach_3tier_blank.png",
    "file_webp": "meta/podium_beach_3tier_blank.webp",
    "size": [
      1465,
      440
    ],
    "bbox_norm_in_donor": [
      0.0183,
      0.3776,
      0.9575,
      0.1618
    ],
    "used_in": [
      "U10"
    ],
    "reuse_count": 1,
    "png_kb": 823.6,
    "webp_kb": 41.6
  },
  {
    "id": "strip_my_rank_yellow_stripe",
    "category": "meta",
    "label_cn": "吸底自身排名明黄斜纹卡",
    "donor_screen": "U10",
    "source_layer": "U10/L01_podiums_and_myrank_blank.png",
    "slice": "9-slice",
    "file_png": "meta/strip_my_rank_yellow_stripe.png",
    "file_webp": "meta/strip_my_rank_yellow_stripe.webp",
    "size": [
      1401,
      314
    ],
    "bbox_norm_in_donor": [
      0.0412,
      0.7018,
      0.9157,
      0.1154
    ],
    "used_in": [
      "U10"
    ],
    "reuse_count": 1,
    "png_kb": 484.7,
    "webp_kb": 27.0
  },
  {
    "id": "avatar_fox_crown",
    "category": "avatars",
    "label_cn": "好友头像·冠军小狐狸",
    "donor_screen": "U10",
    "source_layer": "U10/L02_avatars_and_trophy.png",
    "slice": "sprite",
    "file_png": "avatars/avatar_fox_crown.png",
    "file_webp": "avatars/avatar_fox_crown.webp",
    "size": [
      386,
      315
    ],
    "bbox_norm_in_donor": [
      0.3536,
      0.2765,
      0.2523,
      0.1158
    ],
    "used_in": [
      "U10"
    ],
    "reuse_count": 1,
    "png_kb": 184.0,
    "webp_kb": 15.3
  },
  {
    "id": "avatar_cat_tabby",
    "category": "avatars",
    "label_cn": "好友头像·阿橘猫",
    "donor_screen": "U10",
    "source_layer": "U10/L02_avatars_and_trophy.png",
    "slice": "sprite",
    "file_png": "avatars/avatar_cat_tabby.png",
    "file_webp": "avatars/avatar_cat_tabby.webp",
    "size": [
      340,
      281
    ],
    "bbox_norm_in_donor": [
      0.0954,
      0.3213,
      0.2222,
      0.1033
    ],
    "used_in": [
      "U10"
    ],
    "reuse_count": 1,
    "png_kb": 140.3,
    "webp_kb": 10.8
  },
  {
    "id": "avatar_dog_puppy",
    "category": "avatars",
    "label_cn": "好友头像·椰子狗",
    "donor_screen": "U10",
    "source_layer": "U10/L02_avatars_and_trophy.png",
    "slice": "sprite",
    "file_png": "avatars/avatar_dog_puppy.png",
    "file_webp": "avatars/avatar_dog_puppy.webp",
    "size": [
      356,
      244
    ],
    "bbox_norm_in_donor": [
      0.6869,
      0.3426,
      0.2327,
      0.0897
    ],
    "used_in": [
      "U10"
    ],
    "reuse_count": 1,
    "png_kb": 127.5,
    "webp_kb": 9.9
  },
  {
    "id": "avatar_bunny_white",
    "category": "avatars",
    "label_cn": "好友头像·晚风小兔",
    "donor_screen": "U10",
    "source_layer": "U10/L02_avatars_and_trophy.png",
    "slice": "sprite",
    "file_png": "avatars/avatar_bunny_white.png",
    "file_webp": "avatars/avatar_bunny_white.webp",
    "size": [
      180,
      224
    ],
    "bbox_norm_in_donor": [
      0.1915,
      0.5368,
      0.1176,
      0.0824
    ],
    "used_in": [
      "U10"
    ],
    "reuse_count": 1,
    "png_kb": 67.3,
    "webp_kb": 6.9
  },
  {
    "id": "avatar_bear_stripe",
    "category": "avatars",
    "label_cn": "好友头像·青柠小熊",
    "donor_screen": "U10",
    "source_layer": "U10/L02_avatars_and_trophy.png",
    "slice": "sprite",
    "file_png": "avatars/avatar_bear_stripe.png",
    "file_webp": "avatars/avatar_bear_stripe.webp",
    "size": [
      202,
      200
    ],
    "bbox_norm_in_donor": [
      0.1804,
      0.6272,
      0.132,
      0.0735
    ],
    "used_in": [
      "U10"
    ],
    "reuse_count": 1,
    "png_kb": 67.7,
    "webp_kb": 6.8
  },
  {
    "id": "weather_card_sunny",
    "category": "weather",
    "label_cn": "天色明信片·晴空海风(无字洁净版)",
    "donor_screen": "U11",
    "source_layer": "U11/L01_weather_postcards_clean.png",
    "slice": "sprite",
    "file_png": "weather/weather_card_sunny.png",
    "file_webp": "weather/weather_card_sunny.webp",
    "size": [
      541,
      339
    ],
    "bbox_norm_in_donor": [
      0.1386,
      0.3342,
      0.3536,
      0.1246
    ],
    "used_in": [
      "U11"
    ],
    "reuse_count": 1,
    "png_kb": 252.6,
    "webp_kb": 20.2
  },
  {
    "id": "weather_card_sunset",
    "category": "weather",
    "label_cn": "天色明信片·樱花日落(无字洁净版)",
    "donor_screen": "U11",
    "source_layer": "U11/L01_weather_postcards_clean.png",
    "slice": "sprite",
    "file_png": "weather/weather_card_sunset.png",
    "file_webp": "weather/weather_card_sunset.webp",
    "size": [
      540,
      340
    ],
    "bbox_norm_in_donor": [
      0.5085,
      0.3335,
      0.3529,
      0.125
    ],
    "used_in": [
      "U11"
    ],
    "reuse_count": 1,
    "png_kb": 250.0,
    "webp_kb": 19.0
  },
  {
    "id": "weather_card_starry",
    "category": "weather",
    "label_cn": "天色明信片·星空露台(无字洁净版)",
    "donor_screen": "U11",
    "source_layer": "U11/L01_weather_postcards_clean.png",
    "slice": "sprite",
    "file_png": "weather/weather_card_starry.png",
    "file_webp": "weather/weather_card_starry.webp",
    "size": [
      540,
      323
    ],
    "bbox_norm_in_donor": [
      0.1379,
      0.4654,
      0.3529,
      0.1187
    ],
    "used_in": [
      "U11"
    ],
    "reuse_count": 1,
    "png_kb": 238.1,
    "webp_kb": 18.0
  },
  {
    "id": "weather_card_rain",
    "category": "weather",
    "label_cn": "天色明信片·薄荷细雨(无字洁净版)",
    "donor_screen": "U11",
    "source_layer": "U11/L01_weather_postcards_clean.png",
    "slice": "sprite",
    "file_png": "weather/weather_card_rain.png",
    "file_webp": "weather/weather_card_rain.webp",
    "size": [
      540,
      323
    ],
    "bbox_norm_in_donor": [
      0.5085,
      0.4654,
      0.3529,
      0.1187
    ],
    "used_in": [
      "U11"
    ],
    "reuse_count": 1,
    "png_kb": 245.4,
    "webp_kb": 18.0
  },
  {
    "id": "jukebox_player_bar_blank",
    "category": "meta",
    "label_cn": "黑胶播放器薄荷条(含黑胶与切曲钮)",
    "donor_screen": "U11",
    "source_layer": "U11/L02_jukebox_and_toggle_blank.png",
    "slice": "sprite",
    "file_png": "meta/jukebox_player_bar_blank.png",
    "file_webp": "meta/jukebox_player_bar_blank.webp",
    "size": [
      1231,
      263
    ],
    "bbox_norm_in_donor": [
      0.0895,
      0.6463,
      0.8046,
      0.0967
    ],
    "used_in": [
      "U11"
    ],
    "reuse_count": 1,
    "png_kb": 363.4,
    "webp_kb": 15.3
  },
  {
    "id": "toggle_switch_on_teal",
    "category": "common",
    "label_cn": "全局开关·开启态(复用U11/U13)",
    "donor_screen": "U11",
    "source_layer": "U11/L02_jukebox_and_toggle_blank.png",
    "slice": "sprite",
    "file_png": "common/toggle_switch_on_teal.png",
    "file_webp": "common/toggle_switch_on_teal.webp",
    "size": [
      222,
      103
    ],
    "bbox_norm_in_donor": [
      0.6948,
      0.7518,
      0.1451,
      0.0379
    ],
    "used_in": [
      "U11",
      "U13"
    ],
    "reuse_count": 2,
    "png_kb": 31.5,
    "webp_kb": 3.5
  },
  {
    "id": "panel_nookphone_pebble",
    "category": "panels",
    "label_cn": "狸端机软鹅卵石空白机身",
    "donor_screen": "U13",
    "source_layer": "U13/L01_nookphone_shell_blank.png",
    "slice": "9-slice",
    "file_png": "panels/panel_nookphone_pebble.png",
    "file_webp": "panels/panel_nookphone_pebble.webp",
    "size": [
      1264,
      2209
    ],
    "bbox_norm_in_donor": [
      0.0804,
      0.1224,
      0.8261,
      0.8121
    ],
    "used_in": [
      "U13"
    ],
    "reuse_count": 1,
    "png_kb": 3023.7,
    "webp_kb": 45.3
  },
  {
    "id": "slider_volume_kit",
    "category": "common",
    "label_cn": "全局斜纹音量滑条组(复用U01/U09/U13)",
    "donor_screen": "U13",
    "source_layer": "U13/L02_slider_kit_reusable.png",
    "slice": "3-slice",
    "file_png": "common/slider_volume_kit.png",
    "file_webp": "common/slider_volume_kit.webp",
    "size": [
      1020,
      113
    ],
    "bbox_norm_in_donor": [
      0.1608,
      0.3717,
      0.6667,
      0.0415
    ],
    "used_in": [
      "U01",
      "U09",
      "U13"
    ],
    "reuse_count": 3,
    "png_kb": 152.1,
    "webp_kb": 8.3
  },
  {
    "id": "pill_setting_value_beige",
    "category": "common",
    "label_cn": "设置项暖沙数值胶囊",
    "donor_screen": "U13",
    "source_layer": "U13/L02_slider_kit_reusable.png",
    "slice": "9-slice",
    "file_png": "common/pill_setting_value_beige.png",
    "file_webp": "common/pill_setting_value_beige.webp",
    "size": [
      400,
      108
    ],
    "bbox_norm_in_donor": [
      0.5739,
      0.5816,
      0.2614,
      0.0397
    ],
    "used_in": [
      "U13"
    ],
    "reuse_count": 1,
    "png_kb": 46.6,
    "webp_kb": 2.7
  },
  {
    "id": "panel_nook_miles_card",
    "category": "panels",
    "label_cn": "通关集章手账卡空白底",
    "donor_screen": "U14",
    "source_layer": "U14/L01_victory_card_and_ribbon_blank.png",
    "slice": "9-slice",
    "file_png": "panels/panel_nook_miles_card.png",
    "file_webp": "panels/panel_nook_miles_card.webp",
    "size": [
      1387,
      1626
    ],
    "bbox_norm_in_donor": [
      0.0458,
      0.2739,
      0.9065,
      0.5978
    ],
    "used_in": [
      "U14"
    ],
    "reuse_count": 1,
    "png_kb": 2262.8,
    "webp_kb": 48.8
  },
  {
    "id": "stamp_wells_arch_3x",
    "category": "meta",
    "label_cn": "通关拱桥三星空凹槽组(海浪/日落/山丘)",
    "donor_screen": "U14",
    "source_layer": "U14/L02_stamp_wells_empty.png",
    "slice": "sprite",
    "file_png": "meta/stamp_wells_arch_3x.png",
    "file_webp": "meta/stamp_wells_arch_3x.webp",
    "size": [
      1258,
      491
    ],
    "bbox_norm_in_donor": [
      0.0863,
      0.4533,
      0.8222,
      0.1805
    ],
    "used_in": [
      "U14"
    ],
    "reuse_count": 1,
    "png_kb": 801.9,
    "webp_kb": 34.4
  },
  {
    "id": "panel_cloud_rescue_blank",
    "category": "panels",
    "label_cn": "有机云朵挽救/提示大框(空白可复用)",
    "donor_screen": "U15",
    "source_layer": "U15/L01_rescue_cloud_and_tags_blank.png",
    "slice": "9-slice",
    "file_png": "panels/panel_cloud_rescue_blank.png",
    "file_webp": "panels/panel_cloud_rescue_blank.webp",
    "size": [
      1347,
      1127
    ],
    "bbox_norm_in_donor": [
      0.0575,
      0.3743,
      0.8804,
      0.4143
    ],
    "used_in": [
      "U15"
    ],
    "reuse_count": 1,
    "png_kb": 1517.0,
    "webp_kb": 35.3
  },
  {
    "id": "btn_cta_yellow_stripe",
    "category": "common",
    "label_cn": "明黄斜纹强调按钮(敲开空位)",
    "donor_screen": "U15",
    "source_layer": "U15/L01_rescue_cloud_and_tags_blank.png",
    "slice": "9-slice",
    "file_png": "common/btn_cta_yellow_stripe.png",
    "file_webp": "common/btn_cta_yellow_stripe.webp",
    "size": [
      570,
      174
    ],
    "bbox_norm_in_donor": [
      0.5013,
      0.6401,
      0.3725,
      0.064
    ],
    "used_in": [
      "U15"
    ],
    "reuse_count": 1,
    "png_kb": 95.9,
    "webp_kb": 5.3
  },
  {
    "id": "vfx_pt_confetti_quad",
    "category": "vfx",
    "label_cn": "VFX·pt_confetti_quad",
    "donor_screen": "VFX",
    "source_layer": "VFX_stickers_elements_sheet.png (lossless direct slice)",
    "slice": "sprite",
    "file_png": "vfx/vfx_pt_confetti_quad.png",
    "file_webp": "vfx/vfx_pt_confetti_quad.webp",
    "size": [
      163,
      149
    ],
    "bbox_norm_in_donor": null,
    "used_in": [
      "U04",
      "U05",
      "U06",
      "U14"
    ],
    "reuse_count": 4,
    "png_kb": 24.5,
    "webp_kb": 3.4
  },
  {
    "id": "vfx_pt_hemp_rope",
    "category": "vfx",
    "label_cn": "VFX·pt_hemp_rope",
    "donor_screen": "VFX",
    "source_layer": "VFX_stickers_elements_sheet.png (lossless direct slice)",
    "slice": "sprite",
    "file_png": "vfx/vfx_pt_hemp_rope.png",
    "file_webp": "vfx/vfx_pt_hemp_rope.webp",
    "size": [
      231,
      105
    ],
    "bbox_norm_in_donor": null,
    "used_in": [
      "U04",
      "U05",
      "U06",
      "U14"
    ],
    "reuse_count": 4,
    "png_kb": 30.9,
    "webp_kb": 3.4
  },
  {
    "id": "vfx_pt_ice_cube",
    "category": "vfx",
    "label_cn": "VFX·pt_ice_cube",
    "donor_screen": "VFX",
    "source_layer": "VFX_stickers_elements_sheet.png (lossless direct slice)",
    "slice": "sprite",
    "file_png": "vfx/vfx_pt_ice_cube.png",
    "file_webp": "vfx/vfx_pt_ice_cube.webp",
    "size": [
      167,
      165
    ],
    "bbox_norm_in_donor": null,
    "used_in": [
      "U04",
      "U05",
      "U06",
      "U14"
    ],
    "reuse_count": 4,
    "png_kb": 26.7,
    "webp_kb": 3.0
  },
  {
    "id": "vfx_pt_mint_leaf",
    "category": "vfx",
    "label_cn": "VFX·pt_mint_leaf",
    "donor_screen": "VFX",
    "source_layer": "VFX_stickers_elements_sheet.png (lossless direct slice)",
    "slice": "sprite",
    "file_png": "vfx/vfx_pt_mint_leaf.png",
    "file_webp": "vfx/vfx_pt_mint_leaf.webp",
    "size": [
      156,
      143
    ],
    "bbox_norm_in_donor": null,
    "used_in": [
      "U04",
      "U05",
      "U06",
      "U14"
    ],
    "reuse_count": 4,
    "png_kb": 23.6,
    "webp_kb": 2.8
  },
  {
    "id": "vfx_pt_soap_bubble",
    "category": "vfx",
    "label_cn": "VFX·pt_soap_bubble",
    "donor_screen": "VFX",
    "source_layer": "VFX_stickers_elements_sheet.png (lossless direct slice)",
    "slice": "sprite",
    "file_png": "vfx/vfx_pt_soap_bubble.png",
    "file_webp": "vfx/vfx_pt_soap_bubble.webp",
    "size": [
      185,
      181
    ],
    "bbox_norm_in_donor": null,
    "used_in": [
      "U04",
      "U05",
      "U06",
      "U14"
    ],
    "reuse_count": 4,
    "png_kb": 32.5,
    "webp_kb": 2.8
  },
  {
    "id": "vfx_pt_star_gold",
    "category": "vfx",
    "label_cn": "VFX·pt_star_gold",
    "donor_screen": "VFX",
    "source_layer": "VFX_stickers_elements_sheet.png (lossless direct slice)",
    "slice": "sprite",
    "file_png": "vfx/vfx_pt_star_gold.png",
    "file_webp": "vfx/vfx_pt_star_gold.webp",
    "size": [
      158,
      160
    ],
    "bbox_norm_in_donor": null,
    "used_in": [
      "U04",
      "U05",
      "U06",
      "U14"
    ],
    "reuse_count": 4,
    "png_kb": 22.6,
    "webp_kb": 2.2
  },
  {
    "id": "vfx_pt_water_splash",
    "category": "vfx",
    "label_cn": "VFX·pt_water_splash",
    "donor_screen": "VFX",
    "source_layer": "VFX_stickers_elements_sheet.png (lossless direct slice)",
    "slice": "sprite",
    "file_png": "vfx/vfx_pt_water_splash.png",
    "file_webp": "vfx/vfx_pt_water_splash.webp",
    "size": [
      192,
      143
    ],
    "bbox_norm_in_donor": null,
    "used_in": [
      "U04",
      "U05",
      "U06",
      "U14"
    ],
    "reuse_count": 4,
    "png_kb": 31.9,
    "webp_kb": 5.1
  },
  {
    "id": "vfx_pt_wind_ring",
    "category": "vfx",
    "label_cn": "VFX·pt_wind_ring",
    "donor_screen": "VFX",
    "source_layer": "VFX_stickers_elements_sheet.png (lossless direct slice)",
    "slice": "sprite",
    "file_png": "vfx/vfx_pt_wind_ring.png",
    "file_webp": "vfx/vfx_pt_wind_ring.webp",
    "size": [
      183,
      175
    ],
    "bbox_norm_in_donor": null,
    "used_in": [
      "U04",
      "U05",
      "U06",
      "U14"
    ],
    "reuse_count": 4,
    "png_kb": 37.1,
    "webp_kb": 4.0
  },
  {
    "id": "vfx_stamp_served_ok",
    "category": "vfx",
    "label_cn": "VFX·stamp_served_ok",
    "donor_screen": "VFX",
    "source_layer": "VFX_stickers_elements_sheet.png (lossless direct slice)",
    "slice": "sprite",
    "file_png": "vfx/vfx_stamp_served_ok.png",
    "file_webp": "vfx/vfx_stamp_served_ok.webp",
    "size": [
      217,
      226
    ],
    "bbox_norm_in_donor": null,
    "used_in": [
      "U04",
      "U05",
      "U06",
      "U14"
    ],
    "reuse_count": 4,
    "png_kb": 59.9,
    "webp_kb": 6.8
  },
  {
    "id": "vfx_sticker_combo2",
    "category": "vfx",
    "label_cn": "VFX·sticker_combo2",
    "donor_screen": "VFX",
    "source_layer": "VFX_stickers_elements_sheet.png (lossless direct slice)",
    "slice": "sprite",
    "file_png": "vfx/vfx_sticker_combo2.png",
    "file_webp": "vfx/vfx_sticker_combo2.webp",
    "size": [
      448,
      251
    ],
    "bbox_norm_in_donor": null,
    "used_in": [
      "U04",
      "U05",
      "U06",
      "U14"
    ],
    "reuse_count": 4,
    "png_kb": 141.4,
    "webp_kb": 16.2
  },
  {
    "id": "vfx_sticker_combo3",
    "category": "vfx",
    "label_cn": "VFX·sticker_combo3",
    "donor_screen": "VFX",
    "source_layer": "VFX_stickers_elements_sheet.png (lossless direct slice)",
    "slice": "sprite",
    "file_png": "vfx/vfx_sticker_combo3.png",
    "file_webp": "vfx/vfx_sticker_combo3.webp",
    "size": [
      413,
      263
    ],
    "bbox_norm_in_donor": null,
    "used_in": [
      "U04",
      "U05",
      "U06",
      "U14"
    ],
    "reuse_count": 4,
    "png_kb": 142.6,
    "webp_kb": 17.6
  },
  {
    "id": "vfx_sticker_cooler_open",
    "category": "vfx",
    "label_cn": "VFX·sticker_cooler_open",
    "donor_screen": "VFX",
    "source_layer": "VFX_stickers_elements_sheet.png (lossless direct slice)",
    "slice": "sprite",
    "file_png": "vfx/vfx_sticker_cooler_open.png",
    "file_webp": "vfx/vfx_sticker_cooler_open.webp",
    "size": [
      210,
      254
    ],
    "bbox_norm_in_donor": null,
    "used_in": [
      "U04",
      "U05",
      "U06",
      "U14"
    ],
    "reuse_count": 4,
    "png_kb": 67.2,
    "webp_kb": 8.0
  },
  {
    "id": "vfx_sticker_hammer_boom",
    "category": "vfx",
    "label_cn": "VFX·sticker_hammer_boom",
    "donor_screen": "VFX",
    "source_layer": "VFX_stickers_elements_sheet.png (lossless direct slice)",
    "slice": "sprite",
    "file_png": "vfx/vfx_sticker_hammer_boom.png",
    "file_webp": "vfx/vfx_sticker_hammer_boom.webp",
    "size": [
      231,
      278
    ],
    "bbox_norm_in_donor": null,
    "used_in": [
      "U04",
      "U05",
      "U06",
      "U14"
    ],
    "reuse_count": 4,
    "png_kb": 83.4,
    "webp_kb": 11.1
  },
  {
    "id": "vfx_sticker_perfect_clear",
    "category": "vfx",
    "label_cn": "VFX·sticker_perfect_clear",
    "donor_screen": "VFX",
    "source_layer": "VFX_stickers_elements_sheet.png (lossless direct slice)",
    "slice": "sprite",
    "file_png": "vfx/vfx_sticker_perfect_clear.png",
    "file_webp": "vfx/vfx_sticker_perfect_clear.webp",
    "size": [
      468,
      242
    ],
    "bbox_norm_in_donor": null,
    "used_in": [
      "U04",
      "U05",
      "U06",
      "U14"
    ],
    "reuse_count": 4,
    "png_kb": 138.9,
    "webp_kb": 18.2
  },
  {
    "id": "vfx_sticker_plus100",
    "category": "vfx",
    "label_cn": "VFX·sticker_plus100",
    "donor_screen": "VFX",
    "source_layer": "VFX_stickers_elements_sheet.png (lossless direct slice)",
    "slice": "sprite",
    "file_png": "vfx/vfx_sticker_plus100.png",
    "file_webp": "vfx/vfx_sticker_plus100.webp",
    "size": [
      358,
      197
    ],
    "bbox_norm_in_donor": null,
    "used_in": [
      "U04",
      "U05",
      "U06",
      "U14"
    ],
    "reuse_count": 4,
    "png_kb": 73.4,
    "webp_kb": 7.4
  },
  {
    "id": "vfx_sticker_wand_clear",
    "category": "vfx",
    "label_cn": "VFX·sticker_wand_clear",
    "donor_screen": "VFX",
    "source_layer": "VFX_stickers_elements_sheet.png (lossless direct slice)",
    "slice": "sprite",
    "file_png": "vfx/vfx_sticker_wand_clear.png",
    "file_webp": "vfx/vfx_sticker_wand_clear.webp",
    "size": [
      243,
      279
    ],
    "bbox_norm_in_donor": null,
    "used_in": [
      "U04",
      "U05",
      "U06",
      "U14"
    ],
    "reuse_count": 4,
    "png_kb": 85.4,
    "webp_kb": 10.1
  }
];
