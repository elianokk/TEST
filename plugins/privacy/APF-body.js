// APF local trial. Native conditions already checked application, URL, switches and headers.
(() => {
  'use strict';
  // Shared checks for the two optional request-body scripts. Failures pass the original request.
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const keys = x => object(x) && Object.keys(x).every(k => k && !/[\s|]/.test(k)) ? Object.keys(x).sort().join(' ') : null;
const exact = (x, expected) => keys(x) === expected;
const nonempty = x => typeof x === 'string' && x.trim().length > 0;
function header(name) {
  const matches = Object.keys($request.headers).filter(k => k.toLowerCase() === name);
  return matches.length === 1 ? $request.headers[matches[0]] : null;
}
function uniqueJSON(text) {
  const value = JSON.parse(text);
  let members = 0;
  const stack = [value];
  while (stack.length) {
    const o = stack.pop();
    if (!o || typeof o !== 'object') continue;
    const fields = Object.keys(o);
    if (!Array.isArray(o)) members += fields.length;
    for (const k of fields) stack.push(o[k]);
  }
  // Count all member tokens, including escaped names, before accepting JSON.parse's result.
  const tokens = text.match(/"(?:\\.|[^"\\])*"\s*:?/g) || [];
  return tokens.filter(s => s.endsWith(':')).length === members ? value : null;
}
function behavior(log, [symbols,packets], site = '') {
  if (!exact(log, 'ai di ets') || !exact(log.ai, 'abt apn ch net sv ui vc') ||
      !exact(log.di, 'app_did cn cr did dm dv fstd lu os osv rt tz') ||
      !nonempty(log.ai.vc) || !Number.isSafeInteger(log.ai.ui) || typeof log.di.fstd !== 'boolean' ||
      ![log.di.did, log.di.app_did].every(nonempty) || !Array.isArray(log.ets) || !log.ets.length) return false;
  for (const [key, value] of Object.entries(log.ai)) if (key !== 'ui' && !nonempty(value)) return false;
  for (const [key, value] of Object.entries(log.di)) if (key !== 'fstd' && !nonempty(value)) return false;
  const build = site || /^Frodo\/(\d+)\s+CFNetwork\//.exec(header('user-agent'))?.[1];
  const profiles = packets[build + '/' + log.ai.vc];
  if (!Array.isArray(profiles)) return false;
  const sequence = [];
  for (const event of log.ets) {
    if (!object(event) || !nonempty(event.nm) || !/^[a-z0-9_]+$/.test(event.nm)) return false;
    if (site ? !Number.isSafeInteger(event.tm) : !nonempty(event.tm)) return false;
    const label = event.lb === undefined ? {} : nonempty(event.lb) ? uniqueJSON(event.lb) : null;
    function schema(obj) {
      return Object.keys(obj).sort().map(k => {
        if (!/^[a-z_]+$/.test(k)) return '!';
        if (obj[k] === null) return k + '?';
        if (typeof obj[k] === 'string') return k;
        if (typeof obj[k] === 'boolean') return k + '*';
        if (Number.isSafeInteger(obj[k])) return k + '#';
        return Number.isFinite(obj[k]) && !Number.isInteger(obj[k]) ? k + '~' : '!';
      }).join(' ');
    }
    if (!object(label)) return false;
    const symbol = symbols[event.nm + '|' + schema(event) + '|' + schema(label)];
    if (!Number.isInteger(symbol)) return false;
    sequence.push(symbol);
  }
  return profiles.includes(sequence.join(','));
}
function ok(origin) {
  const headers = {'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store'};
  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
  }
  return {status:200, headers, body:'OK'};
}

  function doubanWeb(body) {
  const origin = header('origin');
  const ref = header('referer');
  if (!/^https:\/\/(m|c9|search|frodo)\.douban\.com$/.test(origin) || !ref || !ref.startsWith(origin + '/')) return;
  const ua = header('user-agent');
  if (!nonempty(ua) || !/^Mozilla\/[0-9.]+ \(iPhone; [^()/]+\) AppleWebKit\/[0-9.]+ /.test(ua) ||
      /[ (;](?!(?:AppleWebKit|Mobile|Safari|Version|Rexxar|iOS|model|udid|webviewID|com\.douban\.frodo)\/)[a-zA-Z0-9_.-]+\//.test(ua) ||
      (ua.match(/com\.douban\.frodo\//gi) || []).length !== 1) return;
  const version = /[ ;(]com\.douban\.frodo\/(7\.(?:139|140)\.0)(?=[; )]|$)/.exec(ua);
  if (!version) return;
  const obj = uniqueJSON(body);
  if (!exact(obj, 'apikey app_name did logs') || ![obj.did,obj.app_name,obj.apikey].every(nonempty)) return;
  if (obj.logs?.ai?.vc === version[1] && behavior(obj.logs, [{"click_community_centre|lb nm tm#|source":8,"click_search_item|lb nm tm# vn|click_area item_type keyword module_type pos real_keyword refer_uri sort_by sub_tab tab tag uri":0,"click_subject|lb nm tm# vn|item_id item_type source":1,"laketown_page_module_impression|lb nm tm#|abt content index module page scene source":3,"laketown_page_module_impression|lb nm tm#|abt content index module page source":5,"laketown_page_module_impression|lb nm tm#|abt content index module page source?":4,"laketown_page_user_enter|lb nm tm#|page_id page_type":6,"search_result_item_exposed|lb nm tm# vn|keyword module_type pos real_keyword sort_by sub_tab tag uri":2,"view_page|lb nm tm#|from page_index# page_name":7},{"c9.douban.com/7.139.0":["7"],"frodo.douban.com/7.139.0":["8"],"frodo.douban.com/7.140.0":["8"],"m.douban.com/7.139.0":["3","4","5","6"],"m.douban.com/7.140.0":["4","5","6"],"search.douban.com/7.139.0":["0","1","2","2,2,2,2,2","2,2,2,2,2,2"],"search.douban.com/7.140.0":["0","1","2","2,2,2,2,2","2,2,2,2,2,2"]}], origin.slice(8)) && obj.did === obj.logs.di.did) return ok(origin);
}

  const pddProfiles = {"pdd_27":["^text\\/plain(?:;[\\t ]*charset=utf-8)?$(?![\\s\\S])",[{"app":"str","biz_side":"str","common_tags":{"b":"str","did":"str","env":"str","mid":"str","osV":"str","p":"str","pid":"str","runningAppId":"str","runningPlatform":"str","uid":"str"},"crc32":"int","datas":[{"category":"int","extras":{"debug_url":"str","error_logger":"str","error_message":"str","unique_tag":"str"},"tags":{"app_version":"str","errorCode":"str","errorMsg":"str","log_version":"str","module":"str","network":"str","page":"str","pageDomain":"str","pageId":"str","pageName":"str","pagePath":"str","pageSn":"str","pageUrl":"str","page_id":"str","referPageId":"str","referPageName":"str","referPageSn":"str","refer_page_id":"str","serverIp":"str","user_agent":"str"},"timestamp":"int","type":"int"}],"level":"int","rand_num":"int","report_time_ms":"int","version":"int"}]],"pdd_29":["^application\\/json(?:;[\\t ]*charset=utf-8)?$(?![\\s\\S])",[{"al-biz":{"gd":"str","gi":"str","ic":"str","op":"str","sp":"str","sr":"str","v":"str"},"page_sn":"str","scene_name":"str"},{"al-biz":{"gd":"str","gi":"str","op":"str","sp":"str","sr":"str","v":"str"},"page_sn":"str","scene_name":"str"},{"al-biz":{"gi":"str","ic":"str","op":"str","sp":"str","sr":"str","v":"str"},"page_sn":"str","scene_name":"str"},{"al-biz":{"gi":"str","op":"str","sp":"str","sr":"str","v":"str"},"page_sn":"str","scene_name":"str"},{"al-biz":{"gi":"str","op":"str","sp":"str","v":"str"},"page_sn":"str","scene_name":"str"}]],"pdd_31":["^application\\/json(?:;[\\t ]*charset=utf-8)?$(?![\\s\\S])",[{"alias_page_sn":"str","alias_refer":"str","caring_mode_info":{"!json":{"app":{"elderMode":"bool","fontSize":"int","scaleNumber":"int"}}},"mc_platform":"str","mx_img_nano":"str","page_name":"str","page_url":"str","share_page_id":"str"}]],"pdd_32":["^application\\/json(?:;[\\t ]*charset=utf-8)?$(?![\\s\\S])",[{"alias_page_sn":"str","alias_refer":"str","caring_mode_info":{"!json":{"app":{"elderMode":"bool","fontSize":"int","scaleNumber":"int"}}},"mc_platform":"str","mx_img_nano":"str","payload":{"_s_source":"str","install_token":"str"},"scene":"str"}]]};
const pddExcludedHeaders = ["transfer-encoding","content-encoding","content-transfer-encoding","range","content-range","t-len","trailer"];

function pddShape(value, shape) {
  if (shape === 'str') return typeof value === 'string';
  if (shape === 'int') return Number.isSafeInteger(value);
  if (shape === 'bool') return typeof value === 'boolean';
  if (Array.isArray(shape)) {
    return Array.isArray(value) && value.length === shape.length && shape.every((item, i) => pddShape(value[i], item));
  }
  if (!object(shape)) return false;
  if (Object.prototype.hasOwnProperty.call(shape, '!json')) {
    return typeof value === 'string' && pddShape(uniqueJSON(value), shape['!json']);
  }
  const fields = Object.keys(shape);
  return object(value) && Object.keys(value).length === fields.length && fields.every(name =>
    Object.prototype.hasOwnProperty.call(value, name) && pddShape(value[name], shape[name]));
}

function pddBody(selector, body, bytes) {
  if (!Object.prototype.hasOwnProperty.call(pddProfiles, selector)) return false;
  const [mime, shapes] = pddProfiles[selector];
  const contentType = header('content-type');
  if (bytes > 131072 || header('content-length') !== String(bytes) ||
      typeof contentType !== 'string' || !new RegExp(mime, 'i').test(contentType) ||
      Object.keys($request.headers).some(name => pddExcludedHeaders.includes(name.toLowerCase()))) return false;
  const value = uniqueJSON(body);
  return shapes.some(shape => pddShape(value, shape));
}

  // Keep only the reviewed URL and form pairs. Never take their Cartesian product.
function quality(body, url) {
  const [symbols, variants] = [{"ad_playback":"a","afs":"b","aur":"c","bat":"d","bh":"e","bwe":"f","bwm":"g","c":"h","cacheb":"i","cat":"j","cbr":"k","cff":"l","cfs":"m","cj":"n","cmodel":"o","cmt":"p","conn":"q","cos":"r","cosver":"s","cplatform":"t","cplayer":"u","cpn":"v","ctmp":"w","cver":"x","dai":"y","decoder":"z","df":"A","docid":"B","drm_system":"C","e2el":"D","error":"E","fmt":"F","lh":"G","lse":"H","mst":"I","qclc":"J","rate":"K","seq":"L","user_intent":"M","vfi":"N","vfs":"O","view":"P","vis":"Q","vps":"R","welc":"S","xvt":"T"},{"adcontext adformat cat cl docid ei el event fexp ns plid":["vLFsohknlxrtJdRw","vLFsohknlxrtJjMbcgfdeqpORPQTjzw","vLFsohknlxrtJjjjMbcgfdeqpORPQTjw","vLsohknlxrtJjjjcgdqRQjw"],"adcontext adformat cl docid ei el event fexp ns plid":["vLFsohknlxrtJdR","vLFsohknlxrtJjMbcgfdeqpORPQTjzw","vLFsohknlxrtJjMbcgfdeqpORPQiTjzw","vLFsohknlxrtJjjjMbcgfdeqpEORPQTjw","vLFsohknlxrtJjjjMbcgfdeqpORPQTjw","vLFsohknlxrtJjjjMbcgfdeqpORPQiTjw","vLFsohknlxrtSJjjjMbcgfdeqpAORPQTjzw","vLFsohknlxrtSJjjjMbcgfdeqpORPQTjw","vLFsohknlxrtSJjjjMbcgfdeqpORPQTjzw","vLsohknlxrtJjjjcgdqRQijw","vLsohknlxrtJjjjcgdqRQjw"],"cat cl docid drm drm_product ei el event feature fexp ns plid":["vLuFCsohknlxrtJjMbcgfdeqpEORPQjzw"],"cat cl docid ei el event feature fexp ns plid":["vLuFsohknlxrtJQw","vLuFsohknlxrtJdepAORPQ","vLuFsohknlxrtJdepAORPQw","vLuFsohknlxrtJdepORPQ","vLuFsohknlxrtJdepORPQw","vLuFsohknlxrtJdepRQ","vLuFsohknlxrtJgfdepAEORPQw","vLuFsohknlxrtJgfdepAORPQw","vLuFsohknlxrtJgfepAORPQw","vLuFsohknlxrtJgfepRQw","vLuFsohknlxrtJjMabcgfdeqpAORPQTjzw","vLuFsohknlxrtJjMabcgfdeqpORPQTjmNw","vLuFsohknlxrtJjMabcgfdeqpORPQTjw","vLuFsohknlxrtJjMbcgfdeqpAEORPQjzw","vLuFsohknlxrtJjMbcgfdeqpAKORPQjzw","vLuFsohknlxrtJjMbcgfdeqpEORPQijzw","vLuFsohknlxrtJjMbcgfdeqpEORPQjmzw","vLuFsohknlxrtJjMbcgfdeqpEORPQjzw","vLuFsohknlxrtJjMbcgfdeqpORPQjzw"],"cat cl docid ei el event fexp ns plid":["vLFsohknlxrtSJgdepAORPQTmw","vLFsohknlxrtSJjMbcgfdeqpAORPQTjzw","vLFsohknlxrtSJjMbcgfdeqpEORPQTjmzw","vLFsohknlxrtSJjMbcgfdeqpORPQTjzw","vLFsohknlxrtSJjjjMbcgfdeqpAORPQTjmzw","vLFsohknlxrtSJjjjMbcgfdeqpAORPQTjw","vLFsohknlxrtSJjjjMbcgfdeqpAORPQTjzw","vLFsohknlxrtSJjjjMbcgfdeqpORPQTjmw","vLFsohknlxrtSJjjjMbcgfdeqpORPQTjmzw","vLFsohknlxrtSJjjjMbcgfdeqpORPQTjw","vLFsohknlxrtSJjjjMbcgfdeqpORPQTjzw","vLsohknlxrtSJjjjcgdqRQj","vLuFsohknlxrtJgfepORPQw","vLuFsohknlxrtJjMbcgfdeqpEORPQIjzw","vLuFsohknlxrtJjMbcgfdeqpEORPQjzw","vLuFsohknlxrtSJdw","vLuFsohknlxrtSJjMbcgfdeqpEORPQjzw","vLuFsohknlxrtSJjMbcgfdeqpORPQijzw","vLuFsohknlxrtSJjMbcgfdeqpORPQjzw","vLuFsohknlxrtSJjjjMbcgfdeqpEORPQTjmzw","vLuFsohknlxrtSJjjjMbcgfdeqpORPQTjmw","vLuFsohknlxrtSJjjjMbcgfdeqpORPQTjw"],"cl docid drm drm_product ei el event fexp ns plid":["vLsohknlxrtJjjjcgdqRQjw"],"cl docid ei el event feature fexp ns plid":["vLuFsohknlxrtJA","vLuFsohknlxrtJEw","vLuFsohknlxrtJQw","vLuFsohknlxrtJRw","vLuFsohknlxrtJdepAORPQ","vLuFsohknlxrtJdepAORPQw","vLuFsohknlxrtJdepAR","vLuFsohknlxrtJdepEORPQw","vLuFsohknlxrtJdepORPQ","vLuFsohknlxrtJdepORPQw","vLuFsohknlxrtJdepR","vLuFsohknlxrtJdepRQ","vLuFsohknlxrtJfdepAR","vLuFsohknlxrtJfdepORP","vLuFsohknlxrtJfepORPw","vLuFsohknlxrtJfepRw","vLuFsohknlxrtJgOPQw","vLuFsohknlxrtJgQw","vLuFsohknlxrtJgdepORPQw","vLuFsohknlxrtJgfdepAEORPQw","vLuFsohknlxrtJgfdepAEORPw","vLuFsohknlxrtJgfdepAORPQw","vLuFsohknlxrtJgfdepEORPQw","vLuFsohknlxrtJgfdepORPQw","vLuFsohknlxrtJgfepAEORPQw","vLuFsohknlxrtJgfepAEORPw","vLuFsohknlxrtJgfepAORPQNw","vLuFsohknlxrtJgfepAORPQw","vLuFsohknlxrtJgfepAORPw","vLuFsohknlxrtJgfepAQw","vLuFsohknlxrtJgfepARQw","vLuFsohknlxrtJgfepEORPQw","vLuFsohknlxrtJgfepEORPw","vLuFsohknlxrtJgfepORPQw","vLuFsohknlxrtJgfepORPw","vLuFsohknlxrtJgfepQw","vLuFsohknlxrtJgfepR","vLuFsohknlxrtJgfepRQw","vLuFsohknlxrtJjMabcgfdeqpAKORPQTjw","vLuFsohknlxrtJjMabcgfdeqpAORPQTjw","vLuFsohknlxrtJjMabcgfdeqpAORPQiTIjw","vLuFsohknlxrtJjMabcgfdeqpORPQTjw","vLuFsohknlxrtJjMbcgfdeqpAEKORPQjzw","vLuFsohknlxrtJjMbcgfdeqpAEORPQjzNw","vLuFsohknlxrtJjMbcgfdeqpAEORPQjzw","vLuFsohknlxrtJjMbcgfdeqpAORPQjzw","vLuFsohknlxrtJjMbcgfdeqpEKORPQjzw","vLuFsohknlxrtJjMbcgfdeqpEORPQIjzw","vLuFsohknlxrtJjMbcgfdeqpEORPQjzw","vLuFsohknlxrtJjMbcgfdeqpORPQijzw","vLuFsohknlxrtJjMbcgfdeqpORPQjzw","vLusohknlxrtJjMcgdeqpERQjw"],"cl docid ei el event fexp latcl live ns plid":["vLuFsohknlxrtJjMbcgfdeqpDEORPQGjzw","vLuFsohknlxrtyJH","vLuFsohknlxrtyJRQw","vLuFsohknlxrtyJd","vLuFsohknlxrtyJgdepORPQG","vLuFsohknlxrtyJgfdepDRw","vLuFsohknlxrtyJgfepDEORPw","vLuFsohknlxrtyJgfepDORPQw","vLuFsohknlxrtyJgfepDR","vLuFsohknlxrtyJgfepDRGHw","vLuFsohknlxrtyJgfepDRw","vLuFsohknlxrtyJjMbcgfdeqpDEORPQGjzw","vLuFsohknlxrtyJjMbcgfdeqpEORPQGjzw"],"cl docid ei el event fexp ns plid":["vLFsohknlxrtJjMbcgfdeqpORPQTjzw","vLFsohknlxrtSJjMbcgfdeqpAEORPQTjzw","vLFsohknlxrtSJjMbcgfdeqpEORPQTjzw","vLFsohknlxrtSJjjjMbcgfdeqpAORPQTjw","vLFsohknlxrtSJjjjMbcgfdeqpAORPQTjzw","vLFsohknlxrtSJjjjMbcgfdeqpORPQTjw","vLFsohknlxrtSJjjjMbcgfdeqpORPQTjzw","vLsohknlxrtSJjjjcgdqRQj","vLsohknlxrtSJjjjcgdqRQjw","vLuFsohknlxrtJdepORPQ","vLuFsohknlxrtJgfdepAORPQw","vLuFsohknlxrtJgfepEORPQw","vLuFsohknlxrtJjMbcgfdeqpAEORPQIjzw","vLuFsohknlxrtJjMbcgfdeqpAEORPQjzNw","vLuFsohknlxrtSJEw","vLuFsohknlxrtSJd","vLuFsohknlxrtSJdepRw","vLuFsohknlxrtSJdw","vLuFsohknlxrtSJjMbcgfdeqpORPQjz","vLuFsohknlxrtSJjMbcgfdeqpORPQjzw","vLuFsohknlxrtSJjjjMbcgfdeqpAORPQTjzw","vLuFsohknlxrtSJjjjMbcgfdeqpEORPQTjzw","vLuFsohknlxrtSJjjjMbcgfdeqpORPQTjw","vLusohknlxrtSJjMcgdeqpERQjw"],"cl event fexp ns":["vBLsohknlxrtJjMcgdqER"]}];
  const decode = value => decodeURIComponent(value.replace(/\+/g, ' '));
  const names = [];
  for (const pair of url.slice(url.indexOf('?') + 1).split('&')) {
    const pos = pair.indexOf('=');
    if (pos < 1 || !nonempty(decode(pair.slice(pos + 1)))) return false;
    names.push(pair.slice(0, pos));
  }
  const query = names.join(' ');
  const forms = variants[query];
  if (!Array.isArray(forms)) return false;
  const fields = Object.create(null);
  let shape = '';
  for (const pair of body.split('&')) {
    const pos = pair.indexOf('=');
    const name = pair.slice(0, pos);
    if (pos < 1 || !Object.prototype.hasOwnProperty.call(symbols, name)) return false;
    if (name !== 'cat' && fields[name] !== undefined) return false;
    fields[name] = decode(pair.slice(pos + 1));
    if (!nonempty(fields[name])) return false;
    shape += symbols[name];
  }
  return forms.includes(shape) && fields.c === 'ios' && fields.cplatform === 'mobile' &&
    fields.cver === '21.51.1' && (Boolean(fields.docid) !== names.includes('docid'));
}


  function impression(body) {
    const data = uniqueJSON(body);
    if (!exact(data, 'private_params') || !Array.isArray(data.private_params) || data.private_params.length !== 1) return false;
    const item = data.private_params[0];
    return exact(item, 'event_type material_type mid position_id tips_id tips_repeat_key vip_status') &&
      item.event_type === 'show' && typeof item.mid === 'string' && /^[0-9]+$/.test(item.mid) &&
      ['material_type','position_id','tips_id','tips_repeat_key','vip_status'].every(k => item[k] === '');
  }

  function response() {
    const body = $request.body;
    if (typeof body !== 'string' || !body.length || body.length > 131072) return;
    const bytes = encodeURIComponent(body).replace(/%[0-9A-F]{2}/g, '.').length;
    if (typeof $argument === 'string' && $argument.startsWith('pdd_')) {
      if (pddBody($argument, body, bytes)) return {status: 204, body: ''};
      return;
    }
    const lengths = Object.keys($request.headers).filter(k => k.toLowerCase() === 'content-length');
    if (lengths.length !== 1 || Number($request.headers[lengths[0]]) !== bytes) return;
    if ($argument === 'db_web') return doubanWeb(body);
    if ($argument === 'qoe' && quality(body, $request.url)) return {status: 204, body: ''};
    if ($argument === 'vip' && impression(body)) return {status: 200, headers: {'Content-Type': 'application/json'}, body: '{"code":0,"message":"OK","ttl":1}'};
  }

  let result;
  try { result = response(); } catch (_) { /* Incomplete or ambiguous input passes through. */ }
  $done(result ? {response: result} : {});
})();
