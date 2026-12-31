// name = OkkDouban
// desc = 过滤开屏、推荐和书影音广告，减少广告补位和预载，清理搜索和侧栏菜单，底栏开关暂未隐藏图标
// date = 2026-12-31 (v0.2.2) · 豆瓣 7.140.0
// author = elianokk
// homepage = https://t.me/butaiokk
// icon = https://raw.githubusercontent.com/elianokk/ruleset/main/icons/Douban.png
// loon_version = 3.5.5

'use strict';
// 只处理原始菜单和热榜。正文重写与响应脚本互斥，状态和内容须在同一次调用中决定。
const object = v => !!v && typeof v === 'object' && !Array.isArray(v);
const only = (v, keys) => Object.keys(v).every(k => keys.includes(k));
const menu = ['order','cart','wallet','niffler','ark_down','cps_page'];
const ranks = {
  subjects:['movie','tv'], top_groups:['group'], follow_tv_groups:['group'], hot_search_board:['search_term']
};
const rankKeys = ['type','title','id','uri','card_subtitle','cover_url','rank_value','rank_value_changed',
  'trend_up','trend_down','trend_equal','is_new','rating','controversy_reason','null_rating_reason'];
const roofKeys = ['layout','label_name','search_type','title','uri','click_track_urls','deeplink_url','monitor_urls'];
const topicKeys = ['type','label','title','id','uri','url','card_subtitle','read_count','show_icon','tail_icon'];
function clean(url, data) {
  if (!object(data) || 'error' in data || 'code' in data || data.success === false) return {};
  let changed = false;
  function remove(key, target) {
    const rows = data[key];
    if (!Array.isArray(rows)) return;
    const keep = rows.filter(row => !object(row) || !target(row));
    if (keep.length !== rows.length) {
      data[key] = keep;
      changed = true;
    }
  }
  let empty;
  if (url.endsWith('/users/grid')) {
    remove('items', row => menu.includes(row.id) && only(row,['id','title','uri','icon']) &&
      Object.values(row).every(v => typeof v === 'string'));
    empty = changed && only(data,['items']) && !data.items.length;
  } else if (url.endsWith('/search/hots') && Array.isArray(data.roofs) && Array.isArray(data.gallery_topics)) {
    remove('roofs', row => ['hot','ad'].includes(row.layout) && only(row,roofKeys));
    remove('gallery_topics', row => ['gallery_topic','top_word','search_term'].includes(row.type) && only(row,topicKeys));
    for (const [key,types] of Object.entries(ranks)) {
      remove(key, row => types.includes(row.type) && only(row,rankKeys) &&
        ['number','boolean'].includes(typeof row.rank_value_changed) &&
        typeof row.trend_up === 'boolean' && typeof row.trend_down === 'boolean');
    }
    const ad = data.ad_info;
    if (object(ad) && [ad.ad_id,ad.ad_type].every(v => typeof v === 'string' && v.length)) {
      data.ad_info = null;
      changed = true;
    }
    const lists = ['roofs','gallery_topics','suggestions',...Object.keys(ranks)];
    empty = data.ad_info === null && only(data,[...lists,'ad_info']) &&
      lists.every(k => Array.isArray(data[k]) && !data[k].length);
  }
  if (!changed) return {};
  return empty ? {status:204,body:''} : {body:JSON.stringify(data)};
}
let result = {};
try {
  if ($response.status === 200 && typeof $response.body === 'string') {
    result = clean($request.url.split('?')[0], JSON.parse($response.body));
  }
} catch (_) { /* 无法解析则沿用原响应。 */ }
$done(result);
