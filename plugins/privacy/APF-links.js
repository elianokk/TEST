// Local APF trial only. Run with unchanged original request headers and URL.
(() => {
  'use strict';
  const publicBase = /^https:\/\/(?:(?:www|m)[.]bilibili[.]com\/(?:video\/(?:av[0-9]+|BV[0-9A-Za-z]{10})|bangumi\/play\/(?:ss|ep)[0-9]+|read\/cv[0-9]+)|(?:space|live|t)[.]bilibili[.]com\/[0-9]+|b23[.]tv\/[0-9A-Za-z_-]+)\/?$/;
  const tracking = /^(?:spm_id_from|spm_id|from_spmid|from_spm_id|spmid|from_source|share_source|share_medium|share_plat|share_session_id|share_tag|share_from|share_channel|share_times|share_uid|share_id|share_origin|share_track_id|share_strategy|unique_k|vd_source|buvid|bbid|track_?id|report_flow_data|utm_[a-z0-9_]+)$/i;
  const business = /^(?:p|t|start_progress|page|aid|bvid|cid|ep_id|season_id|dm_progress|dmid|is_story_h5|broadcast_type)$/;
  const allowedHeaders = new Set(['user-agent', 'buvid', 'x-bili-trace-id', 'host', 'accept',
    'accept-encoding', 'accept-language', 'connection', 'cache-control', 'pragma', 'priority']);

  // Even an otherwise valid short code, UTM suffix or source may denote a
  // private destination. A false positive here leaves the full link intact.
  function sensitive(text) {
    return /(?:^|[._+ -])(?:im|pm|dm|msg|sid|sig|wts|access|url|next)(?:[._+ -]|$)/i.test(text) ||
      /message|private|chat|direct|inbox|pay|checkout|wallet|order|passport|login|auth|token|sess|csrf|ticket/i.test(text) ||
      /sign|w_?rid|wssecret|wstime|callback|redirect|return|jump|backurl|continue|credential|password/i.test(text);
  }

  function identified(headers, host) {
    if (!headers || typeof headers !== 'object' || Array.isArray(headers)) return false;
    const seen = Object.create(null);
    for (const name of Object.keys(headers)) {
      const key = name.toLowerCase();
      const value = headers[name];
      if (!allowedHeaders.has(key) || key in seen || typeof value !== 'string' || /[\r\n\0]/.test(value)) return false;
      seen[key] = value;
    }
    if ('host' in seen && seen.host !== host) return false;
    for (const key of ['buvid', 'x-bili-trace-id']) {
      if (!seen[key] || !/^[a-zA-Z0-9._:-]+$/.test(seen[key])) return false;
    }
    const ua = seen['user-agent'];
    if (!ua || ua.length > 1024 || !/^[a-zA-Z0-9._;() /-]+$/.test(ua)) return false;
    const markers = new Set(['bili-overseas/92410100', 'os/ios', 'mobi_app/iphone_i', 'build/92410100']);
    // A stock iOS agent can include a CFNetwork/Darwin pair and a multi-word model.
    // Normalize only these complete spans. Keep all app identity tokens mandatory and unique.
    const extra = new Set(['model','osVer','network','channel','scale']);
    const comparable = ua
      .replace(/ CFNetwork\/[0-9]+(?:\.[0-9]+){0,4} Darwin\/[0-9]+(?:\.[0-9]+){0,4}(?= |$)/, '')
      .replace(/ model\/iPhone [0-9]{1,2}(?: Pro Max| Pro| Plus| mini| Air)?(?= |$)/, ' model/iPhone');
    for (const token of comparable.split(/[ ();]+/)) {
      if (!token || markers.delete(token)) continue;
      const pair = /^([a-zA-Z]+)\/[a-zA-Z0-9._-]+$/.exec(token);
      if (!pair || !extra.delete(pair[1])) return false;
    }
    return markers.size === 0;
  }

  function clean(req, args) {
    if (!args || args.TrialTargets !== true || args.Tracking !== true || req.method !== 'GET') return;
    if (req.body != null || (req.h2_trailers && Object.keys(req.h2_trailers).length)) return;
    const url = req.url;
    if (typeof url !== 'string' || url.length > 8192 || /[^!-~]/.test(url)) return;
    const split = url.indexOf('?');
    if (split < 0) return;
    const base = url.slice(0, split);
    if (!publicBase.test(base)) return;
    const [, , host, code] = base.split('/');
    if ((host === 'b23.tv' && sensitive(code)) || !identified(req.headers, host)) return;
    const hash = url.indexOf('#');
    const anchor = hash < 0 ? '' : url.slice(hash);
    if (anchor && (!/^#[a-zA-Z0-9._~-]+$/.test(anchor) || sensitive(anchor.slice(1)))) return;
    const query = url.slice(split + 1, hash < 0 ? url.length : hash);
    if (!query || query.length > 4096) return;
    const kept = [];
    const pairs = query.split('&');
    for (const pair of pairs) {
      // Never decode keys or serialize values. Only inspect one decoding of a
      // value to reject nested escapes, delimiters and private destinations.
      const match = /^([a-zA-Z0-9_]+)=([a-zA-Z0-9._~+%\-]*)$/.exec(pair);
      if (!match) return;
      const [, key, raw] = match;
      const value = decodeURIComponent(raw);
      if (!/^[a-zA-Z0-9._~+ -]*$/.test(value) || sensitive(value)) return;
      if (business.test(key)) kept.push(pair);
      else if (!tracking.test(key) || (/^utm_/i.test(key) && sensitive(key.slice(4)))) return;
    }
    if (kept.length === pairs.length) return;
    return {url: base + (kept.length ? '?' + kept.join('&') : '') + anchor};
  }

  let result;
  try {
    if (typeof $response === 'undefined') result = clean($request, $argument);
  } catch (_) { /* Malformed or unavailable data leaves the complete request intact. */ }
  $done(result || {});
})();
