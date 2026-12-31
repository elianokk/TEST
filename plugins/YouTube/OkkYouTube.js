// name = OkkYouTube
// desc = 精简顶部导航与底部入口，过滤播放广告、商品推广、帖子、会员专享视频及片尾推荐，优化画中画，播放画质默认 4K，同档优先最高帧率
// date = 2026-12-31 (v0.4.0) · YouTube 21.51.1
// author = elianokk
// homepage = https://t.me/butaiokk
// icon = https://raw.githubusercontent.com/elianokk/ruleset/main/icons/YouTube.png
// loon_version = 3.5.5
(function () {
  'use strict';
  if (typeof $request !== 'object' || !$request || typeof $request.url !== 'string') return $done({});
  const opt = typeof $argument === 'object' && $argument || {};
  const on = key => opt[key] !== false;
  const reply = typeof $response === 'object' && !!$response;
  const url = $request.url.split('?')[0];
  const endpoint = url.split('/').pop();
  const watchFeed = endpoint === 'get_watch' || endpoint === 'next';

  const DROP = null;
  const feedMode = { posts: on('hidePosts'), keepShorts: false };
  let steps = 0;

  function fields(a) {
    let i = 0;
    const out = [];
    function number() {
      let x = 0, m = 1;
      for (let j = 0; j < 10 && i < a.length; j++) {
        const c = a[i++];
        if (j === 9 && c > 1) break;
        x += (c & 127) * m;
        if (c < 128) return x;
        m *= 128;
      }
      throw Error('varint');
    }
    while (i < a.length) {
      if (++steps > 160000) throw Error('budget');
      const off = i, key = number(), n = Math.floor(key / 8), w = key % 8;
      if (n < 1 || n > 536870911) throw Error('tag');
      let start = i, x;
      if (w === 0) x = number();
      else if (w === 2) {
        const len = number();
        start = i;
        i += len;
      } else if (w === 1 || w === 5) i += w === 1 ? 8 : 4;
      else throw Error('wire');
      if (i > a.length) throw Error('length');
      out.push({ n, w, x, v: a.subarray(start, i), raw: a.subarray(off, i) });
    }
    return out;
  }
  function integer(n) {
    const a = [];
    while (n >= 128) { a.push((n % 128) + 128); n = Math.floor(n / 128); }
    a.push(n);
    return new Uint8Array(a);
  }
  function join(parts) {
    const out = new Uint8Array(parts.reduce((n, a) => n + a.length, 0));
    let offset = 0;
    for (const part of parts) { out.set(part, offset); offset += part.length; }
    return out;
  }
  function bytes(n, v) { return join([integer(n * 8 + 2), integer(v.length), v]); }
  function read(a, path) {
    for (const n of path) {
      if (!a) return;
      const f = fields(a).find(f => f.n === n && f.w === 2);
      a = f && f.v;
    }
    return a;
  }
  function value(a, n) {
    const f = a && fields(a).find(f => f.n === n && f.w === 0);
    return f && f.x;
  }
  function edit(a, fn) {
    let changed = false;
    const out = [];
    for (const f of fields(a)) {
      const v = fn(f);
      if (v !== f.raw) changed = true;
      if (v !== DROP) out.push(v);
    }
    return changed ? join(out) : a;
  }
  function at(a, path, fn, i = 0) {
    if (i === path.length) return fn(a);
    return edit(a, f => {
      if (f.w !== 2 || f.n !== path[i]) return f.raw;
      const next = at(f.v, path, fn, i + 1);
      return next === f.v ? f.raw : next === DROP ? DROP : bytes(f.n, next);
    });
  }
  function cleanList(list, path, clean) {
    let kept = false;
    const out = at(list, path, item => {
      const result = clean(item);
      if (result !== DROP) kept = true;
      return result;
    });
    return out !== list && !kept ? DROP : out;
  }
  function string(a) {
    if (!a || a.length > 1024) return '';
    let s = '';
    for (let i = 0; i < a.length; i++) s += '%' + (a[i] + 256).toString(16).slice(1);
    try { return decodeURIComponent(s); } catch (_) { return ''; }
  }
  function guide(data) {
    for (const section of [4, 6]) {
      data = at(data, [section, 117866661], group => {
        const id = f => f.n === 1 && f.w === 2 && string(read(f.v, [318370163, 1]));
        if (!fields(group).some(f => id(f) === 'FEwhat_to_watch')) return group;
        return edit(group, f => {
          const key = id(f);
          if ((on('hideShorts') && key === 'FEshorts') || (on('hideUpload') && key === 'FEuploads')) return DROP;
          return f.raw;
        });
      });
    }
    return data;
  }

  function reelQueue(data) {
    return at(data, [2], item => {
      const watch = read(item, [1, 139608561]);
      if (watch && value(read(watch, [16]), 1) === 1 && value(watch, 31) === 3) return DROP;
      return item;
    });
  }

  function utf8(s) {
    const raw = encodeURIComponent(s).replace(/%([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
    const a = new Uint8Array(raw.length);
    for (let i = 0; i < a.length; i++) a[i] = raw.charCodeAt(i);
    return a;
  }
  function continuation(route) {
    const a = bytes(80226972, route);
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    let s = '';
    for (let i = 0; i < a.length; i += 3) {
      const x = (a[i] << 16) | ((a[i + 1] || 0) << 8) | (a[i + 2] || 0);
      s += alphabet[x >> 18] + alphabet[(x >> 12) & 63];
      s += i + 1 < a.length ? alphabet[(x >> 6) & 63] : '%3D';
      s += i + 2 < a.length ? alphabet[x & 63] : '%3D';
    }
    return utf8(s);
  }
  const LIVE = 'FElive_mini_app';
  function liveRequest(data) {
    const region = typeof opt.liveRegion === 'string' &&
      ({ 香港: 'HK', 台湾: 'TW', 新加坡: 'SG', 马来西亚: 'MY', 美国: 'US' })[opt.liveRegion];
    if (typeof region !== 'string') return data;
    const root = fields(data);
    let destination = uniqueBytes(root, 2);
    if (root.some(f => f.n === 7)) {
      const token = uniqueBytes(root, 7);
      if (!token || token.length > 16384 || root.some(f => f.n === 2)) return data;
      const encoded = decodeURIComponent(String.fromCharCode(...token));
      if (!/^[A-Za-z0-9_-]+={0,2}$/.test(encoded)) return data;
      const route = typeof Uint8Array.fromBase64 === 'function'
        ? Uint8Array.fromBase64(encoded, { alphabet: 'base64url' })
        : Uint8Array.from(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
      destination = uniquePath(route, [80226972, 2]);
    }
    if (string(destination) !== LIVE) return data;
    const context = uniqueBytes(root, 1);
    const gl = context && uniquePath(context, [1, 2]), current = string(gl);
    if (!/^[A-Z]{2}$/.test(current) || current === region) return data;
    const out = new Uint8Array(data);
    out.set(utf8(region), gl.byteOffset - data.byteOffset);
    return out;
  }
  const EML = [153515154, 172660663, 1, 168777401];
  const MODEL = EML.concat(5);
  const ELEMENT = MODEL.concat(413471385, 1);
  const MENU = ELEMENT.concat(489973921);
  const NAME = [3, 172035250, 1];
  const ACTION = [997, 3, 3, 169495254];
  const LOADER = [4, 49399797, 2, 60487319, 1];
  const TAB = 58174010;
  const ROWS = 50195462;
  function destinationTab(template, { action, title }) {
    const route = read(action, [48687626]);
    const key = read(route, [2]);
    let t = at(template, [1], () => action);
    for (const path of [[2], [12, 75730170, 2]]) t = at(t, path, () => title);
    for (const n of [11, 16]) t = at(t, [n], () => key);
    return at(t, LOADER, () => continuation(route));
  }
  function navigation(data) {
    return at(data, [9, 58173949], bar => {
      const rows = fields(bar).filter(f => f.n === 1 && f.w === 2).map(f => f.v);
      if (rows.length !== 6) return bar;
      const tabs = rows.map(row => {
        const tab = uniqueBytes(fields(row), TAB);
        if (!tab) return;
        const parts = fields(tab), selected = uniqueField(parts, 3, 0)?.x;
        if (selected !== 0 && selected !== 1) return;
        return { row, tab, selected, id: string(uniquePath(tab, [1, 48687626, 2])), key: string(uniqueBytes(parts, 11)) };
      });
      if (tabs.some(t => !t) || tabs.filter(t => t.selected).length > 1) return bar;
      const byId = id => tabs.find(t => t.id === id);
      const byKey = key => tabs.find(t => t.key === key);
      const home = byId('FEwhat_to_watch'), music = byKey('ATTRIBUTE_FILTER_TYPE_MUSIC_BROAD');
      const sub = byId('FEsubscriptions'), more = byKey('ATTRIBUTE_FILTER_TYPE_BROWSE_FEED_MORE');
      const live = byId(LIVE), podcasts = byId('FEpodcasts_destination');
      if (!home || !sub || !music || !more || !live || !podcasts) return bar;
      if (new Set([home, sub, music, more, live, podcasts]).size !== 6) return bar;
      const token = uniquePath(podcasts.tab, LOADER);
      if (podcasts.selected || more.selected || !token ||
          !sameBytes(token, continuation(read(podcasts.tab, [1, 48687626])))) return bar;
      let rank;
      at(more.tab, [4, 49399797, 1, ROWS, 1].concat(MENU), item => {
        const action = uniquePath(item, ACTION);
        if (action && string(uniquePath(action, [48687626, 2])) === 'FEhype_leaderboard') {
          const title = uniquePath(item, [1, 1]);
          rank = rank === undefined && string(title).trim() ? { action, title } : null;
        }
        return item;
      });
      if (!rank) return bar;
      const ordered = [home.row, sub.row, music.row, live.row,
        at(podcasts.row, [TAB], () => destinationTab(podcasts.tab, rank))];
      let index = 0;
      return at(bar, [1], () => ordered[index++] || DROP);
    });
  }

  function contains(a, token) {
    if (!a || !token) return false;
    const first = token.charCodeAt(0), max = a.length - token.length;
    let i = -1;
    while ((i = a.indexOf(first, i + 1)) >= 0 && i <= max) {
      let j = 1;
      while (j < token.length && a[i + j] === token.charCodeAt(j)) j++;
      if (j === token.length) return true;
    }
    return false;
  }
  function adControls(v) {
    return contains(v, 'engagement_panel_about_this_ad') &&
      (contains(v, 'skip_ad_on_block') || contains(v, '/aclk'));
  }
  function typeOfCard(card, path = EML) {
    return string(read(card, path.concat(NAME))).split('.eml')[0];
  }
  function opensReel(action, expectedId) {
    const reel = read(action, [169495254, 462702848, 1, 139608561]);
    const id = string(read(reel, [1]));
    return /^[\w-]{11}$/.test(id) && (expectedId === undefined || id === expectedId) && !!read(reel, [8, 139970731]);
  }
  function sponsored(name, card, inGrid = false) {
    const ad = /^(?:ad_slot|promoted_video(?:_card)?|paid_content_ad|(?:in_)?feed_ad|promoted_sparkles_web|merchandise_ad|grid_ads_image_layout)$/.test(name);
    if (ad && !inGrid) return true;
    const known = /^(?:carousel_footered|full_width_.*|(?:square|portrait|landscape)_image|video_display_.*|.*_ad)_layout$/;
    if (ad || known.test(name) || /_promoted_|^banner_text_|_companion$|^app_promotion|^ad_|_ad$/.test(name)) return adControls(card);
    return name.endsWith('_layout') && adControls(card) && !contains(read(card, inGrid ? [1, 168777401, 5] : MODEL), '.eml');
  }
  const POST = /^(?:(?:community|backstage|text|image|poll)_post|post_card|(?:post_shelf|post_base_wrapper|(?:text|images?|options|poll|quiz)_post_root)(?:_slim)?)$/;
  const GRID_CELL = [1, 168777401];
  const BROWSE_ID = [169495254, 48687626, 2];
  function hideFeedCard(card, name, mode, path = EML) {
    if (mode.posts && POST.test(name)) return true;
    if (name === 'lockup') {
      const model = read(card, path.concat(5, 413471385, 1, 8179));
      return hideLockup(model, mode, path === EML);
    }
    if (/^community_(?:promo(?:tion)?|invitation|upsell)$/.test(name)) return contains(card, 'FEcommunity_page');
    if (/^(?:premium_(?:upsell(?:_banner)?|promo)|unlimited_upsell)$/.test(name)) return contains(card, 'SPunlimited');
    if (name !== 'statement_banner') return false;
    const action = read(card, path.concat(5, 325515470, 2, 11, 1, 4));
    const trial = cmd => string(read(cmd, BROWSE_ID)) === 'SPunlimited';
    const batch = read(action, [170382656]);
    return trial(action) || !!batch && fields(batch).some(f => f.n === 1 && f.w === 2 && trial(f.v));
  }
  function cleanGrid(card, mode) {
    return cleanList(card, MODEL.concat(33558285), grid => cleanList(grid, [4], cell => {
      const name = typeOfCard(cell, GRID_CELL);
      return hideFeedCard(cell, name, mode, GRID_CELL) || sponsored(name, cell, true) ? DROP : cell;
    }));
  }
  function accountSettings(data) {
    return at(data, [6], row => {
      if (string(read(row, [61520386, 1, 48687626, 2])) === 'SPunlimited') return DROP;
      if (string(read(row, [369870935, 1, 48687626, 2])) === 'SPlabs' && contains(row, 'Premium')) return DROP;
      return at(row, [66930374, 3], item => value(read(item, [61331416]), 15) === 408 ? DROP : item);
    });
  }
  const BUTTON = 461054335;
  const DESTINATION = [BUTTON, 4].concat(BROWSE_ID);
  function sponsorButton(row) {
    return /^(?:id[.])?sponsor_button$/.test(string(read(row, [BUTTON, 17])));
  }
  function pageButtons(data) {
    const header = [13, 509923604, 2].concat(ELEMENT, [508686415, 5]);
    data = at(data, header.concat(520990934, 1, 1), button =>
      string(read(button, DESTINATION)) === 'SPunlimited' ? DROP : button);
    data = at(data, header.concat(1610, 2), button => sponsorButton(button) ? DROP : button);
    return data;
  }
  function memberBadge(badge) {
    return value(badge, 3) === 13 && /\/star_circle_\d+pt$/.test(string(read(badge, [7])));
  }
  const SHELF_CELL = [2, 36905, 1, 1, 168777401];
  function movieRecommendation(model) {
    if (!model) return false;
    const row = fields(model);
    if (uniqueField(row, 48, 0)?.x !== 1 || row.some(f => f.n === 19)) return false;
    return string(uniquePath(model, [1, 3, 5].concat(BROWSE_ID))) === 'FEstorefront' &&
      /^[\w-]{11}$/.test(string(uniquePath(model, [4, 169495254, 462702848, 1, 48687757, 1])));
  }
  function horizontalShelf(shelf, mode) {
    if (memberBadge(read(shelf, [1, 47, 1147])) &&
        string(read(shelf, [30, 520990934, 1, 1, BUTTON, 4, 170382656, 1, 169495254, 48687626, 2])) === 'FEchannel_memberships') return DROP;
    const games = string(read(shelf, [1, 4].concat(BROWSE_ID))) === 'FEmini_app_destination';
    shelf = cleanList(shelf, [17], item => {
      const name = typeOfCard(item, SHELF_CELL);
      if (name === 'movie_card' && endpoint === 'browse' && (!mode.page || mode.page === 'FEwhat_to_watch') &&
          string(uniquePath(item, SHELF_CELL.concat(5, 310931346, 1, 5, 169495254, 462702848, 1, 2, 11))) === 'FEwhat_to_watch') return DROP;
      if (!name && mode.posts && hideLockup(read(item, [2, 8179]), mode, false)) return DROP;
      return (games && name === 'mini_game_card') || hideFeedCard(item, name, mode, SHELF_CELL) ? DROP : item;
    });
    if (shelf === DROP || mode.keepShorts) return shelf;
    return at(shelf, [9], entry => {
      const icon = string(read(entry, [1, 1, 19]));
      return /\/shorts_(?:empty_)?\d+pt$/.test(icon) && read(entry, [6, 169495254]) ? DROP : entry;
    });
  }
  function promoCard(card, name) {
    if (name === 'member_recognition_shelf' && sponsorButton(read(card, MODEL.concat(386218205, 6, 4)))) return DROP;
    if (on('hideMembers') && name === 'brand_video_singleton') {
      const badges = read(card, MODEL.concat(400581496, 2, 2, 1, 2));
      if (badges && fields(badges).some(f => f.n === 6 && f.w === 2 && memberBadge(f.v))) return DROP;
    }
    if (/^(?:channel_membership_promo|creator_promotion|sponsorships_promo)$/.test(name)) return DROP;
    if (name === 'compact_channel') return at(card, MODEL.concat(463210517, 1, 16), button =>
      string(read(button, DESTINATION)) === 'FEcommunity_page' ? DROP : button);
    if (/^(?:app_promotion|app_install_(?:ad|banner)|music_app_promo|youtube_music_upsell|music_download_button)$/.test(name)) return DROP;
    if (/^(?:ask_ai_promo|ask_about_video|video_summary_promo|gemini_promo|conversation_starter_promo|ai_ask_button|related_watch_next_end_screen)$/.test(name)) return DROP;
    return shopping(card, name);
  }

  function hideLockup(model, mode, topLevel) {
    if (!model) return false;
    const kind = value(model, 5);
    const standard = topLevel && !mode.keepShorts;
    if (!standard && !(kind === 26 && mode.posts)) return false;
    if (kind === 3 && opensReel(read(model, [997, 3, 3]), string(read(model, [4])))) return true;
    const meta = read(model, [3, 8178]);
    if (!meta) return false;
    if (kind === 26 && mode.posts) {
      const id = string(read(model, [4]));
      if (id && fields(meta).some(f => f.n === 17 && f.w === 2 &&
        string(read(f.v, [BUTTON, 4, 169495254, 138681778, 10, 3])) === 'post-comments-' + id)) return true;
    }
    if (!standard || !on('hideMembers')) return false;
    let member = false;
    at(meta, [3, 514549827, 1, 2, 1147], badge => {
      if (memberBadge(badge)) member = true;
      return badge;
    });
    return member;
  }
  function cardContent(card, name, mode = feedMode) {
    if (!name) return card;
    if (hideFeedCard(card, name, mode)) return DROP;
    if (name === 'composite_grid_layout') return cleanGrid(card, mode);
    if (name === 'horizontal_shelf') return contains(card, 'shopping_item_card_list.eml') ? DROP :
      cleanList(card, MODEL.concat(312131490, 20), shelf => horizontalShelf(shelf, mode));
    if (!mode.keepShorts) {
      if (/^(?:shorts(?:_(?:shelf|video_cell|pivot_item|lockup(?:_view_model)?|grid))?|reel_(?:item|shelf))$/.test(name)) return DROP;
      if (name === 'video_lockup_with_attachment') {
        const model = uniquePath(card, MODEL.concat(232954548, 18));
        if (value(model, 19) === 3 && opensReel(read(model, [4]))) return DROP;
        if ((mode.page === 'FEwhat_to_watch' || watchFeed) && movieRecommendation(model)) return DROP;
      }
    }
    if (watchFeed) {
      if (name === 'video_metadata') return at(card, MODEL.concat(377581260, 6, 1019), productCounts);
      if (name === 'compactify_video_action_bar') return at(card, ELEMENT.concat(2185, 1), row =>
        cleanButton(row, 10));
      if (name === 'video_metadata_carousel') return cleanList(card, MODEL.concat(408379376, 1), metadataCarousel);
      if (/^(?:communities_entrypoint|fan_community_nudge|fan_community_nudge_actions)$/.test(name)) return DROP;
    }
    return sponsored(name, card) ? DROP : promoCard(card, name);
  }
  function cardGroup(group, mode) {
    if (watchFeed) {
      group = at(group, [5], row => read(row, [188360221]) ? DROP : row);
    }
    const entries = fields(group), result = [];
    let changed = false, itemCount = 0, kept = 0, divider;
    for (const f of entries) {
      if (f.n !== 1 || f.w !== 2) { result.push(f.raw); continue; }
      const name = typeOfCard(f.v);
      if (name === 'cell_divider') {
        if (divider) result.push(divider);
        divider = f.raw;
        continue;
      }
      itemCount++;
      const v = cardContent(f.v, name, mode);
      if (v !== f.v) changed = true;
      if (v !== DROP) {
        kept++;
        if (divider) result.push(divider);
        result.push(v === f.v ? f.raw : bytes(1, v));
      }
      divider = undefined;
    }
    if (!changed) return group;
    if (itemCount && !kept) return DROP;
    if (divider) result.push(divider);
    return join(result);
  }
  function sections(container, mode = feedMode) {
    const layouts = watchFeed ? [49399797, 196516197] : [49399797];
    const groups = [[ROWS], [51845067, 5, 51431404], [51845067, 5, 57988071]];
    if (watchFeed) groups.push([216561405]);
    for (const layoutId of layouts) container = at(container, [layoutId, 1], wrapper => {
      let removed = false, kept = false;
      for (const path of groups) wrapper = at(wrapper, path, rows => {
        const out = cardGroup(rows, mode);
        if (out === DROP) removed = true;
        else kept = true;
        return out;
      });
      return removed && !kept ? DROP : wrapper;
    });
    return container;
  }
  function watchAds(data) {
    const linked = fields(data).filter(f => f.n === 42 && f.w === 2 && read(f.v, [357104971]) && adControls(f.v));
    return edit(data, f => {
      if (f.w !== 2) return f.raw;
      if (f.n === 26 && linked.length) {
        const key = string(read(f.v, [138681778, 1]));
        if (key.length >= 12 && linked.some(ad => contains(ad.v, key))) return DROP;
      }
      if (f.n === 14 && read(f.v, [62960614, 3, 407180959]) && contains(f.v, '/aclk')) return DROP;
      if ((f.n === 15 || f.n === 37) && read(f.v, [f.n === 15 ? 361588638 : 253885845]) && adControls(f.v)) return DROP;
      if (f.n === 42 && linked.some(ad => ad.v.byteOffset === f.v.byteOffset)) return DROP;
      return f.raw;
    });
  }
  function targetHeight() {
    const level = opt.quality == null ? '2160p' : opt.quality;
    return /^(?:2160|4320|1440|1080)p$/.test(level) ? parseInt(level, 10) : 0;
  }
  const FORMAT_KEY = 'OkkYouTube.format.v2';
  const store = typeof $persistentStore === 'object' && $persistentStore;
  const pending = [];
  function configKey(config) {
    if (!config || config.length < 32 || config.length > 65536) return '';
    let a = 2166136261, b = 5381;
    for (let i = 0; i < config.length; i++) {
      a = Math.imul(a ^ config[i], 16777619);
      b = Math.imul(b, 33) ^ config[i];
    }
    return config.length + ':' + a + ':' + b;
  }
  function validFormat(pair) {
    return Array.isArray(pair) && pair.length === 2 && Number.isSafeInteger(pair[0]) && pair[0] > 0 && pair[0] <= 65535 &&
      Number.isSafeInteger(pair[1]) && pair[1] > 0;
  }
  function validFormats(ids) {
    return Array.isArray(ids) && ids.length > 0 && ids.length <= 8 && ids.every(validFormat) &&
      new Set(ids.map(p => p[0])).size === ids.length;
  }
  function recentFormats() {
    try {
      const rows = JSON.parse(store.read(FORMAT_KEY));
      const now = Date.now();
      return rows.slice(0, 4).filter(r => r && typeof r.key === 'string' && r.key.length <= 40 &&
        validFormats(r.ids) && Number.isSafeInteger(r.time) && r.time <= now && now - r.time < 1800000);
    } catch (_) { return []; }
  }
  function rememberFormats(config, height, choices) {
    if (!store) return;
    const key = configKey(config);
    if (!key) return;
    const best = choices.filter(c => c.fps === choices[0].fps);
    const ids = best.map(c => [value(c.format, 1), value(c.format, 11)]);
    pending.push({ key, height, ids, time: Date.now() });
  }
  function saveFormats() {
    if (!pending.length) return;
    let rows = recentFormats();
    for (const entry of pending) {
      rows = rows.filter(r => r.key !== entry.key);
      if (validFormats(entry.ids)) rows.unshift(entry);
    }
    try { store.write(JSON.stringify(rows.slice(0, 4)), FORMAT_KEY); } catch (_) {}
  }
  function selectedFormats(config, height) {
    if (!store) return;
    const key = configKey(config);
    const saved = key && recentFormats().find(r => r.key === key && r.height === height);
    if (!saved) return;
    return saved.ids.map(([itag, modified]) => bytes(17, join([integer(8), integer(itag), integer(16), integer(modified), integer(26), integer(0)])));
  }
  function preferFrames(streams, config) {
    const height = targetHeight();
    if (!height) return streams;
    const parts = fields(streams), videos = [];
    parts.forEach((f, index) => {
      if (f.n !== 3 || f.w !== 2) return;
      const row = fields(f.v);
      if (!string(uniqueBytes(row, 5)).startsWith('video/')) return;
      const label = string(uniqueBytes(row, 26)).match(/^(\d+)p/);
      const h = label ? Number(label[1]) : uniqueField(row, 8, 0)?.x;
      const fps = uniqueField(row, 25, 0)?.x;
      if (!h || !(fps > 0 && fps <= 480)) return;
      const marked = row.some(p => p.n === 58) ? uniqueField(row, 58, 0)?.x === 1 : undefined;
      videos.push({ index, h, fps, marked, format: f.v, raw: f.raw });
    });
    const eligible = videos.some(v => v.marked !== undefined) ? videos.filter(v => v.marked) : videos;
    let choices = eligible.filter(v => v.h === height);
    if (!choices.length && height === 4320 && videos.some(v => v.h === height)) {
      const lower = eligible.reduce((best, v) => v.h < height && v.h > best ? v.h : best, 0);
      choices = eligible.filter(v => v.h === lower);
    }
    const ranked = choices.slice().sort((a, b) => b.fps - a.fps || a.index - b.index);
    rememberFormats(config, height, ranked);
    if (choices.every((c, i) => c === ranked[i])) return streams;
    choices.forEach((c, i) => { parts[c.index].raw = ranked[i].raw; });
    return join(parts.map(f => f.raw));
  }
  function watch(data) {
    return at(data, [1], part => at(at(part, [2], player), [3], watchPage));
  }
  function opensChat(action) {
    return string(read(action, [169495254, 138681778, 1])) === 'PAyouchat';
  }
  function cleanButton(row, field) {
    if (opensChat(read(row, [field, BUTTON, 4]))) return DROP;
    return at(row, [field, 37098, 3], option =>
      opensChat(read(option, [489973921, 997, 3, 3])) ? DROP : option);
  }
  function metadataCarousel(model) {
    const entries = fields(model).filter(f => f.n === 2 && f.w === 2);
    const removed = [], counts = new Map();
    for (const f of entries) {
      const id = value(f.v, 15);
      counts.set(id, (counts.get(id) || 0) + 1);
    }
    for (const f of entries) {
      const id = value(f.v, 15);
      if (id == null || counts.get(id) !== 1) continue;
      if (string(read(f.v, [11, 1292, 7, 1286, 8, BUTTON, 17])) === 'id.ui.app_promo_teaser' ||
          opensChat(read(f.v, [8, 2])) ||
          string(read(f.v, [11, 1286, 4, 169495254, 48687626, 2])) === 'FEcommunity_page') removed.push(id);
    }
    if (!removed.length) return model;
    if (removed.length === entries.length) return DROP;
    return edit(model, f => f.w === 2 && (f.n === 1 || f.n === 2) &&
      removed.includes(value(f.v, f.n === 1 ? 7 : 15)) ? DROP : f.raw);
  }
  function nestedCards(data, depth = 0) {
    if (depth > 28) return data;
    return edit(data, f => {
      if (f.w !== 2) return f.raw;
      let name = '';
      try { name = typeOfCard(f.v); } catch (_) { return f.raw; }
      if (name) {
        const out = cardContent(f.v, name);
        return out === DROP ? DROP : out === f.v ? f.raw : bytes(f.n, out);
      }
      try {
        const out = nestedCards(f.v, depth + 1);
        return out === f.v ? f.raw : bytes(f.n, out);
      } catch (_) { return f.raw; }
    });
  }
  function filterScreen(box, renderer, field, clean) {
    const out = at(box, [renderer], list => cleanList(list, [field], clean));
    return out !== box && !out.length ? DROP : out;
  }
  function creatorCard(item) {
    const card = read(item, [105860658]);
    return string(read(card, [16, 2, 6])) === 'iv-endscreen' && value(card, 11) > value(card, 10) ? DROP : item;
  }
  function watchOverlays(data) {
    data = at(data, [4], overlay => {
      const next = read(overlay, [92155347]);
      return next && read(next, [9, 65153809]) && read(next, [10, 65153809]) &&
        /^[\w-]{11}$/.test(string(read(next, [21]))) ? DROP : overlay;
    });
    data = at(data, [3], box => filterScreen(box, 29209665, 2, card => {
      const name = typeOfCard(card);
      return name === 'related_watch_next_end_screen' || sponsored(name, card) ? DROP : card;
    }));
    const titles = new Set();
    data = at(data, [37], card => {
      const quick = typeOfCard(card) === 'quick_actions';
      return at(card, MODEL.concat(386137609), bar => {
        bar = at(bar, [10], row => cleanButton(row, 15));
        if (!quick) return bar;
        return at(bar, [8], entry => {
          const title = string(read(entry, [7]));
          if (!title || title !== string(read(entry, [1, 1])) || !string(read(entry, [2, 1]))) return entry;
          if (![3, 4, 5].some(n => /^https:\/\/(?:[\w-]+\.)*ytimg\.com\/vi(?:_webp)?\//i.test(string(read(entry, [n, 1, 1]))))) return entry;
          titles.add(title);
          return DROP;
        });
      });
    });
    if (titles.size) {
      const heading = [15, 193948706, 1];
      const matches = [];
      at(data, heading, row => {
        if (titles.has(string(read(row, [1, 1])))) matches.push(row.byteOffset);
        return row;
      });
      if (matches.length === 1) data = at(data, heading, row => row.byteOffset === matches[0] ? DROP : row);
    }
    return at(data, [42], overlay =>
      typeOfCard(read(overlay, [401855120, 2, 401855122, 1])) === 'shopping_timely_shelf' ? DROP : overlay);
  }
  const PANEL_COMMAND = integer(138681778 * 8 + 2);
  function postReferences(body) {
    const keys = new Set();
    for (let i = body.indexOf(PANEL_COMMAND[0]); i >= 0; i = body.indexOf(PANEL_COMMAND[0], i + 1)) {
      if (!PANEL_COMMAND.every((byte, j) => body[i + j] === byte)) continue;
      const pos = i + PANEL_COMMAND.length, size = body[pos];
      if (!(size > 4 && size < 128) || pos + size >= body.length || body[pos + 1] !== 82) continue;
      const key = pageKey(body.subarray(pos + 1, pos + size + 1), [10, 3]);
      if (/^post-comments-[\w-]+$/.test(key)) keys.add(key);
    }
    return keys;
  }
  function postPanels(before, after, panel) {
    if (!feedMode.posts || before === after || !contains(after, 'post-comments-')) return after;
    const removed = postReferences(before);
    for (const key of postReferences(after)) removed.delete(key);
    return at(after, [panel], row => removed.has(string(read(row, [138681066, 18, 3]))) ? DROP : row);
  }
  function watchPage(data) {
    const original = data;
    data = watchAds(at(data, [3], nestedCards));
    data = at(data, [7, 51779735, 1], sections);
    data = at(data, [8], sections);
    data = postPanels(original, data, 25);
    data = at(data, [14, 78882851], watchOverlays);
    data = at(data, [26], row => string(read(row, [138681778, 10, 3])) === 'PAproduct_list' &&
      string(read(row, [138681778, 11, 1, 138681066, 18, 3])) === 'PAproduct_list' ? DROP : row);
    data = at(data, [25], panel => {
      const key = string(read(panel, [138681066, 1]));
      if (key === 'PAyouchat' || key === 'PAproduct_list') return DROP;
      if (key === 'video-description-ep-identifier' && contains(panel, 'shopping_description_shelf.eml')) {
        panel = at(panel, [138681066, 3, 49399797, 1, ROWS, 1], item =>
          typeOfCard(item) === 'shopping_description_shelf' ? DROP : item);
      }
      return at(panel, [138681066, 10], footer => {
        const card = read(footer, [260791572, 1]);
        if (!card) return footer;
        const model = read(card, ELEMENT);
        const actions = read(model, [2553, 997, 3, 3, 170382688]);
        const ask = actions && fields(actions).some(f => f.n === 1 && f.w === 2 && opensChat(f.v));
        return ask || opensChat(read(model, [1052, 3, BUTTON, 4])) ? DROP : footer;
      });
    });
    return at(data, [20], promo => {
      const card = read(promo, [182224395, 1, 138681778, 2, 138681066, 3, 49399797, 1, ROWS, 1]);
      return card && typeOfCard(card) === 'mealbar_promo' && (contains(card, 'Premium') || contains(card, 'SPunlimited')) ? DROP : promo;
    });
  }
  function adBreak(group) {
    const entries = fields(group).filter(f => f.n === 2 && f.w === 2);
    const ads = entries.filter(f => read(f.v, [61554017]) && adControls(f.v));
    if (!ads.length) return group;
    const removed = new Set(ads.map(f => f.v.byteOffset));
    return at(group, [2], row => {
      if (!removed.has(row.byteOffset)) return row;
      return ads.length === entries.length && row.byteOffset === ads[0].v.byteOffset ? bytes(84818269, new Uint8Array(0)) : DROP;
    });
  }
  function uniqueField(list, n, wire = 2) {
    let match;
    for (const f of list) {
      if (f.n !== n) continue;
      if (match || f.w !== wire) return;
      match = f;
    }
    return match;
  }
  function uniqueBytes(list, n) {
    const f = uniqueField(list, n);
    if (f && f.v.length) return f.v;
  }
  function uniquePath(data, path) {
    try {
      for (const n of path) {
        data = uniqueBytes(fields(data), n);
        if (!data) return;
      }
      return data;
    } catch (error) {
      if (error.message === 'budget') throw error;
    }
  }
  const PLAYBACK_CONFIG = [215771584, 2, 4];
  function playbackStatus(data) {
    const root = fields(data);
    const field = uniqueBytes(root, 2);
    if (!field) return data;
    const status = fields(field), code = uniqueField(status, 1, 0);
    if (!code || code.x !== 0) return data;
    const missingBackground = !status.some(f => f.n === 11);
    const renderer = uniqueBytes(status, 21);
    const parts = renderer && fields(renderer);
    const flags = parts && parts.length === 1 && uniqueBytes(parts, 151635310);
    const shortPip = flags && flags.length === 2 && flags[0] === 32 && flags[1] === 0;
    if (!shortPip && !missingBackground) return data;
    const details = uniqueBytes(root, 11), streams = uniqueBytes(root, 4), config = uniqueBytes(root, 15);
    if (!details || !streams || !config || !/^[\w-]{11}$/.test(string(uniqueBytes(fields(details), 1)))) return data;
    let video = false, audio = false;
    for (const f of fields(streams)) {
      if (f.n !== 3 || f.w !== 2) continue;
      const format = fields(f.v);
      if (!(uniqueField(format, 1, 0)?.x > 0)) continue;
      const mime = string(uniqueBytes(format, 5));
      if (/^audio\/[\w.+-]+(?:;|$)/.test(mime) && !format.some(p => p.n === 7 || p.n === 8)) audio = true;
      if (/^video\/[\w.+-]+(?:;|$)/.test(mime) && uniqueField(format, 8, 0)?.x > 0) video = true;
      if (video && (audio || !missingBackground)) break;
    }
    if (!video) return data;
    let next = field;
    if (shortPip) next = at(next, [21, 151635310], () => new Uint8Array([8, 1, 32, 0, 48, 0, 64, 1]));
    if (missingBackground && audio && uniquePath(config, PLAYBACK_CONFIG)) {
      next = join([next, bytes(11, bytes(64657230, new Uint8Array([8, 1])))]);
    }
    return next === field ? data : at(data, [2], () => next);
  }
  function player(data) {
    if (!read(data, [4]) || !read(data, [11, 1])) return data;
    const config = read(data, [15, ...PLAYBACK_CONFIG]);
    if (config && config.length) {
      try { data = playbackStatus(data); } catch (_) { /* 未知状态不影响原有净化 */ }
    }
    data = at(data, [4], streams => preferFrames(streams, config));
    data = at(data, [32], box => filterScreen(box, 106301526, 1, creatorCard));
    data = at(data, [7, 84813246], adBreak);
    return at(data, [68], slot => {
      const layout = read(slot, [424701016, 2]);
      if (layout && (adControls(layout) || (contains(layout, '/pagead/') && contains(layout, '/aclk')))) return DROP;
      return slot;
    });
  }
  function communityInvites(data) {
    const links = [];
    const rows = [10, 49399797, 1, ROWS, 1];
    at(data, rows, card => {
      if (typeOfCard(card) === 'feed_nudge') {
        const key = string(read(card, MODEL.concat(364429200, 2, 7, 4, 169495254, 138681778, 10, 3)));
        if (key.startsWith('fan-community-edu-panel-')) links.push({ key, card });
      }
      return card;
    });
    if (!links.length) return data;
    const clean = at(data, [44], panel => {
      const key = string(read(panel, [138681066, 18, 3]));
      if (!links.some(link => link.key === key)) return panel;
      if (typeOfCard(read(panel, [138681066, 3, 49399797, 1, ROWS, 1])) !== 'fan_community_nudge' ||
          typeOfCard(read(panel, [138681066, 10, 260791572, 1])) !== 'fan_community_nudge_actions') return panel;
      links.forEach(link => { if (link.key === key) link.remove = true; });
      return DROP;
    });
    if (clean === data) return data;
    return at(clean, rows, card => links.some(l => l.remove && sameBytes(l.card, card)) ? DROP : card);
  }
  function pageKey(data, path) {
    try { return string(read(data, path)); } catch (_) { return ''; }
  }
  function browse(data) {
    const original = data;
    const isPostPage = id => /^(?:FEcommunity_page|FEpost_home|FEpost_detail)$/.test(id);
    const mode = (id, key) => ({
      page: id || key,
      keepShorts: id === 'FEshorts' || key === 'FEshorts',
      posts: feedMode.posts && !isPostPage(id) && !isPostPage(key)
    });
    const page = pageKey(data, [1, 6, 2, 2]);
    const tabs = read(data, [9, 58173949]);
    let continuationMode = mode(page);
    const single = tabs && fields(tabs).filter(f => f.n === 1).length === 1;
    data = pageButtons(navigation(data));
    data = at(data, [9, 58173949, 1, TAB], tab => {
      const current = mode(pageKey(tab, [1, 48687626, 2]) || (single ? page : ''), pageKey(tab, [11]));
      if (single && !page) continuationMode = current;
      return at(tab, [4], body => sections(body, current));
    });
    return postPanels(original, at(communityInvites(data), [10], body => sections(body, continuationMode)), 44);
  }

  const PRODUCT_LABEL = /^(?:(?:(?:至少|超过|超過)\s*)?\d+[+]?\s*(?:件|种|種|款|個|个)?\s*(?:商品|产品|產品|products?|items?)|(?:创作者可|創作者可)?(?:赚取佣金|賺取佣金|賺取傭金)|(?:creator )?earns? commission)$/i;
  function shopLabel(v) { return PRODUCT_LABEL.test(string(v).trim()); }
  function productCounts(model) {
    model = at(model, [17, 1017, 16], badge => value(badge, 2) === 5 &&
      shopLabel(read(badge, [1])) && shopLabel(read(badge, [7])) ? DROP : badge);
    return at(model, [20], entry => {
      const label = read(entry, [504944834]);
      return value(label, 6) === 11 && shopLabel(read(label, [1])) ? DROP : entry;
    });
  }
  function shoppingImage(a) {
    return /^https:\/\/(?:[\w-]+\.)*gstatic\.com\/shopping(?:[?\/]|$)/i.test(string(a));
  }
  function productAttachment(v) {
    if (contains(v, 'styled_product_carousel_item.eml') || contains(v, 'shopping_item_card_list.eml')) return true;
    const header = read(v, [1]), body = read(v, [9]);
    if (!body || !header) return false;
    const count = string(read(header, [5])).trim().match(/^(\d+)\s*件商品$/);
    const caption = string(read(header, [6])).trim().match(/^此视频中的\s*(\d+)\s*件商品$/);
    if (count && caption && count[1] === caption[1]) return true;
    if (shopLabel(read(header, [5])) && shopLabel(read(header, [14]))) return true;
    if (!shoppingImage(read(header, [2]))) return false;
    const item = read(body, [1]);
    if (!item) return false;
    const itemFields = fields(item), image = uniqueField(itemFields, 24);
    if (image && shoppingImage(image.v)) return true;
    return itemFields.some(f => {
      if (f.n !== 30 || f.w !== 2) return false;
      try { return shoppingImage(read(f.v, [1])); }
      catch (error) {
        if (error.message === 'budget') throw error;
        return false;
      }
    });
  }
  function videoCard(model) {
    let kept = false;
    const clean = at(model, [33], v => {
      if (productAttachment(v)) return DROP;
      kept = true;
      return v;
    });
    model = clean !== model && !kept ? at(clean, [34], () => DROP) : clean;
    let found = false;
    model = at(model, [18, 1, 21, 8178, 3, 514549827, 1, 2], badge => {
      const label = read(badge, [1147]);
      if (!label || !(shopLabel(read(label, [1])) || /\/bag_\d+pt$/.test(string(read(label, [7]))))) return badge;
      found = true;
      return DROP;
    });
    if (found) model = at(model, [18, 2], a => {
      const label = string(a);
      const pieces = label.split(' - ');
      const clean = pieces.filter((s, i) => i === 0 || i === pieces.length - 1 || !PRODUCT_LABEL.test(s.trim()));
      return clean.length === pieces.length ? a : utf8(clean.join(' - '));
    });
    return model;
  }
  function shopping(card, name) {
    if (/^(?:shopping_(?:description_shelf|shelf|carousel|item_card(?:_list)?)|product_(?:shelf|list_header|item|carousel|banner)|products_in_video|single_product_item|styled_product_carousel_item)$/.test(name)) return DROP;
    if (name === 'video_lockup_with_attachment') return at(card, MODEL.concat(232954548), videoCard);
    if (name === 'lockup') return at(card, ELEMENT.concat(8179, 2, 1036, 2, 1214, 4), badge =>
      shopLabel(read(badge, [1128, 2])) ? DROP : badge);
    return card;
  }
  function panelResponse(data) {
    return at(data, [2], panel => {
      if (string(read(panel, [138681066, 18, 3])) === 'PAproduct_list' && contains(panel, 'product_item.eml')) return DROP;
      return panel;
    });
  }
  function shortsProducts(data) {
    if (!read(data, [3, 139970731])) return data;
    data = at(data, [17, 138681066], panel => {
      if (string(read(panel, [18, 3])) !== 'video-description-ep-identifier') return panel;
      return at(panel, [3], sections);
    });
    data = at(data, [3, 139970731, 61].concat(ELEMENT, [2041, 1, 1198, 1]), block => {
      if (shopLabel(read(block, [1209, 7, 2, 1])) || shopLabel(read(block, [2225, 2]))) return DROP;
      if (read(block, [1478]) && contains(block, '/shopping?')) return DROP;
      return block;
    });
    return at(data, [3, 139970731, 15, 12].concat(ELEMENT, [440939661, 1]), block =>
      read(block, [3]) && contains(block, '/shopping?') ? DROP : block);
  }

  function preferQuality(data) {
    const height = targetHeight();
    if (!height || data.length > 262144 || !/^https:\/\/(?:[\w-]+\.)+googlevideo\.com\/videoplayback$/i.test(url)) return data;
    const root = fields(data);
    const state = uniqueBytes(root, 1), config = uniqueBytes(root, 5);
    if (!state || !config || !uniqueBytes(root, 19) || root.some(f => f.n === 17)) return data;
    const abr = Object.create(null);
    for (const { n, w, x, v } of fields(state)) {
      if (![18, 19, 21, 26, 30, 34, 38, 40, 44].includes(n)) continue;
      if (n in abr || w !== (n === 38 ? 2 : 0)) return data;
      abr[n] = w === 2 ? v.length : x;
    }
    if (!abr[18] || !abr[19] || !abr[38] || abr[26] !== 1 || abr[30] || abr[40] !== 3) return data;
    const visibility = abr[34], playerState = abr[44];
    if (![undefined, 0, 2].includes(visibility) || ![undefined, 2, 3].includes(playerState)) return data;
    if (visibility === 0 && playerState === 3 && Math.max(abr[18], abr[19]) <= 640 &&
        Math.min(abr[18], abr[19]) <= 360) return data;
    const selected = selectedFormats(config, height);
    if (!selected && abr[21] === height) return data;
    const out = edit(data, f => {
      if (f.n !== 1) return f.raw;
      if (selected) return bytes(1, edit(state, p => p.n === 26 || p.n === 21 ? DROP : p.raw));
      const pref = join([integer(21 * 8), integer(height)]);
      return bytes(1, 21 in abr ? edit(state, p => p.n === 21 ? pref : p.raw) : join([state, pref]));
    });
    return selected ? join([out, ...selected]) : out;
  }
  function matchesClient() {
    const h = $request.headers || {};
    const key = Object.keys(h).find(k => k.toLowerCase() === 'user-agent');
    return $request.method === 'POST' && key && /^com\.google\.ios\.youtube\/\d/i.test(h[key]);
  }

  function playbackRequest(data) {
    const path = endpoint === 'get_watch' ? [2, 4, 1] : [4, 1];
    const context = uniquePath(data, path);
    if (!context) return data;
    const args = fields(context);
    if (args.some(f => f.n === 50) || !/^video_format=[^&]+&sdkv=[^&]+&output=[^&]+$/.test(string(uniqueBytes(args, 12)))) return data;
    data = at(data, [1, 9], signals => string(read(signals, [1, 1])) === 'ms' ? DROP : signals);
    return at(data, path, state => {
      const clean = at(state, [12], () => DROP);
      return join([clean, integer(50 * 8), integer(1)]);
    });
  }
  function sameBytes(a, b) {
    return a.length === b.length && a.every((x, i) => x === b[i]);
  }
  function transform(data) {
    if (!matchesClient()) return data;
    if (!reply) {
      if (url === 'https://youtubei.googleapis.com/youtubei/v1/browse') return liveRequest(data);
      if (/^https:\/\/youtubei\.googleapis\.com\/youtubei\/v1\/(?:player|get_watch)$/.test(url)) return playbackRequest(data);
      return preferQuality(data);
    }
    if ($response.status !== 200 || !url.startsWith('https://youtubei.googleapis.com/youtubei/v1/')) return data;
    switch (endpoint) {
      case 'guide': return guide(data);
      case 'get_watch': return watch(data);
      case 'player': return player(data);
      case 'get_setting': return accountSettings(data);
      case 'reel_item_watch': return shortsProducts(data);
      case 'reel_watch_sequence': return reelQueue(data);
      case 'get_panel': return panelResponse(data);
      case 'browse': return browse(data);
      case 'search': return at(at(data, [4], sections), [7], sections);
      case 'next': return watchPage(data);
      case 'ad_break':
        data = at(data, [2, 84813246], adBreak);
        return at(data, [10], slot => read(slot, [424701016]) && adControls(slot) ? DROP : slot);
      default: return data;
    }
  }

  let result = {};
  try {
    const source = reply ? $response : $request;
    const data = source.body;
    if (data instanceof Uint8Array && data.length && data.length <= 6000000) {
      const out = transform(data);
      saveFormats();
      if (out && out !== data && out.length) result = { body: out };
    }
  } catch (_) { /* 解析失败时原样放行，不记录请求或响应正文 */ }
  $done(result);
})();
