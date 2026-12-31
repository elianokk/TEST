// OkkPDD v0.10 · 多多买菜订单详情招募横幅
// 作者 elianokk · 主页 https://t.me/butaiokk
'use strict';

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const bannerKeys = new Set(['ext', 'bannerUiType', 'jumpUrlType', 'bannerImgUrl',
  'richTextList', 'jumpUrl', 'trackInfoMap']);
const entities = s => s.replace(/&(?:amp|quot|apos|lt|gt|#\d+|#x[0-9a-f]+);/gi, token => {
  const name = token.slice(1, -1).toLowerCase();
  if (name[0] !== '#') return {amp:'&',quot:'"',apos:"'",lt:'<',gt:'>'}[name];
  const n = name[1] === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : token;
});

function imageReference(value) {
  if (typeof value !== 'string' || /[\s<>"'\\]/.test(value)) return false;
  const path = value.split(/[?#]/,1)[0].replace(/^(?:https?:)?\/\/[^/]+\//i,'');
  return !path.includes(':') && path.split('/').some(part => part && part !== '.' && part !== '..') &&
    !path.startsWith('//');
}

function recruitment(card) {
  if (!object(card) || Object.keys(card).some(k => !bannerKeys.has(k)) ||
      !object(card.ext) || card.ext.awardType !== 'detail_golden_captain' ||
      card.bannerUiType !== 0 || card.jumpUrlType !== 'outside_link' ||
      card.richTextList != null || !imageReference(card.bannerImgUrl) || typeof card.jumpUrl !== 'string') return false;
  const target = card.jumpUrl.split('#', 1)[0];
  const mark = target.indexOf('?');
  if (mark < 0) return false;
  const landing = target.slice(mark + 1).split('&').filter(p => p.split('=', 1)[0] === '_p_page');
  return landing.length === 1 && landing[0] === '_p_page=vgt_newb_become_leader';
}

// Read only literal JSON values and retain byte ranges for direct fields. Never execute page JS.
function bootData(source) {
  const ws = /[\t\r\n ]*/y;
  const atom = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[\da-fA-F]{4}))*"|true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
  const assignment = /window\.([A-Za-z_$][\w$]*)\s*=\s*/y;
  let pos = 0;
  const skip = () => { ws.lastIndex = pos; ws.exec(source); pos = ws.lastIndex; };
  const token = () => {
    atom.lastIndex = pos;
    const match = atom.exec(source);
    if (!match) throw Error('JSON value expected');
    pos = atom.lastIndex;
    return JSON.parse(match[0]);
  };
  function value(depth) {
    skip();
    const start = pos;
    if (depth > 128) throw Error('JSON nesting limit');
    const brace = source[pos];
    if (brace !== '{' && brace !== '[') return {value:token(),start,end:pos};
    const isObject = brace === '{', close = isObject ? '}' : ']';
    const fields = new Map(), data = isObject ? Object.create(null) : [];
    ++pos; skip();
    if (source[pos] !== close) {
      while (true) {
        let name;
        if (isObject) {
          name = token(); skip();
          if (typeof name !== 'string' || fields.has(name) || source[pos++] !== ':') throw Error('Invalid JSON property');
        }
        const child = value(depth + 1);
        if (isObject) { fields.set(name, child); data[name] = child.value; }
        else data.push(child.value);
        skip();
        if (source[pos] !== ',') break;
        ++pos; skip();
      }
    }
    if (source[pos++] !== close) throw Error('Incomplete JSON value');
    return {value:data,fields,start,end:pos};
  }
  const assignments = new Map();
  skip();
  while (pos < source.length) {
    assignment.lastIndex = pos;
    const match = assignment.exec(source);
    if (!match || assignments.has(match[1])) return null;
    pos = assignment.lastIndex;
    const node = value(0);
    assignments.set(match[1],node);
    skip();
    if (pos < source.length && source[pos++] !== ';') return null;
    skip();
  }
  return assignments;
}

const voidTags = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
const inertTags = new Set('template noscript textarea title style xmp iframe noembed noframes'.split(' '));
const scriptTypes = new Set(['text/javascript','application/javascript','text/ecmascript','application/ecmascript']);
function classicScript(attrs) {
  if (attrs.has('src') || attrs.has('nomodule') || attrs.has('for') || attrs.has('event')) return false;
  const type = (attrs.get('type') || '').trim().toLowerCase();
  const language = (attrs.get('language') || '').trim().toLowerCase();
  return type ? scriptTypes.has(type) : !language || scriptTypes.has('text/'+language);
}
const attributes = /\s+([^\s=<>/"'\x60]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'\x60=<>]+)))?/y;
function tagAttributes(source) {
  const result = new Map();
  let i = 0;
  while (i < source.length) {
    if (/^\s*\/?\s*$/.test(source.slice(i))) break;
    attributes.lastIndex = i;
    const match = attributes.exec(source);
    if (!match) throw Error('Malformed HTML attribute');
    const name = match[1].toLowerCase();
    if (result.has(name)) throw Error('Ambiguous HTML attribute');
    result.set(name, entities(match[2] ?? match[3] ?? match[4] ?? ''));
    i = attributes.lastIndex;
  }
  return result;
}

function scanPage(body) {
  const tags = /<!--(?:[\s\S]*?-->|[\s\S]*$)|<!\[CDATA\[(?:[\s\S]*?\]\]>|[\s\S]*$)|<!doctype\s+[^>]*>|<(\/?)([a-z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  const rawClose = /<\/(script|style|textarea|title|xmp|iframe|noembed|noframes)\s*>/gi;
  const stack = [], assets = [], mains = [], scripts = [], auxiliary = [], styles = [];
  let match;
  while ((match = tags.exec(body))) {
    if (!match[2]) continue;
    const [, closing, name, rest] = match;
    const tag = name.toLowerCase(), start = match.index, end = tags.lastIndex;
    if (tag === 'plaintext') return null;
    if (closing) {
      if (['ul','ol','menu'].includes(tag) && stack.at(-1)?.tag === 'li') {
        const item = stack.pop(); item.close = item.end = start;
      }
      if (stack.at(-1)?.tag !== tag || rest.trim()) throw Error('Unbalanced HTML');
      const node = stack.pop();
      node.close = start; node.end = end;
      continue;
    }
    if (tag === 'li' && stack.at(-1)?.tag === 'li') {
      const item = stack.pop(); item.close = item.end = start;
    }
    const attrs = tagAttributes(rest), parent = stack.at(-1);
    if (tag === 'base' && attrs.has('href')) return null;
    const foreign = parent?.foreign || tag === 'svg' || tag === 'math';
    const node = {tag,attrs,start,open:end,end,parent,foreign,children:[],inert:parent?.inert || inertTags.has(tag)};
    if (parent) parent.children.push(node);
    if (!node.inert && attrs.get('id') === 'main') mains.push(node);
    if (!node.inert) {
      for (const [key,value] of attrs) {
        for (const url of attributeUrls(key,value)) assets.push({node,key,url});
      }
    }
    if (tag === 'script' || /^(?:style|textarea|title|xmp|iframe|noembed|noframes)$/.test(tag)) {
      rawClose.lastIndex = end;
      let close;
      while ((close = rawClose.exec(body)) && close[1].toLowerCase() !== tag) {}
      if (!close) throw Error('Unclosed raw-text element');
      node.close = close.index;
      node.end = tags.lastIndex = rawClose.lastIndex;
      if (tag === 'style' && !parent?.inert) {
        const css = body.slice(end,close.index);
        styles.push(css);
        for (const url of attributeUrls('style',css)) assets.push({node,key:'style',url});
      }
      if (!node.inert && tag === 'script') {
        const source = body.slice(end, close.index);
        const classic = classicScript(attrs);
        if (classic && /\bwindow\.rawData\s*=/.test(source)) {
          if (foreign) return null;
          scripts.push({source,start:end});
        } else if (!attrs.has('src') && (classic || attrs.get('type')?.trim().toLowerCase() === 'module')) {
          auxiliary.push(source);
        }
      }
    } else if (!(foreign ? /\/\s*$/.test(rest) : voidTags.has(tag))) stack.push(node);
  }
  if (stack.length || mains.length !== 1 || scripts.length !== 1) return null;
  return {main:mains[0],assets,script:scripts[0],auxiliary,styles};
}

function decodeCssEscapes(value) {
  return value.replace(/\\(?:([\da-f]{1,6})(?:\r\n|[\t\n\f\r ])?|\r\n|[\n\f\r]|(.))/gi, (_, hex, char) => {
    if (!hex) return char ?? '';
    const cp = parseInt(hex, 16);
    return cp && cp <= 0x10ffff && !(cp >= 0xd800 && cp <= 0xdfff) ? String.fromCodePoint(cp) : '\ufffd';
  });
}

const cssEscapeToken = String.raw`\\(?:[\da-f]{1,6}(?:\r\n|[\t\n\f\r ])?|\r\n|[\s\S])`;
const cssImageToken = new RegExp([
  String.raw`((?:[-\w]|${cssEscapeToken})+)\(\s*("(?:${cssEscapeToken}|[^"\\])*"|'(?:${cssEscapeToken}|[^'\\])*'|(?:${cssEscapeToken}|[^\s'"()\\])+?)\s*\)`,
  String.raw`("(?:${cssEscapeToken}|[^"\\])*"|'(?:${cssEscapeToken}|[^'\\])*')`,
].join('|'), 'gi');

function attributeUrls(key, value) {
  key = key.toLowerCase();
  if (key.endsWith('srcset')) {
    return [...value.matchAll(/(?:^|,)\s*([^,\s][^\s]*?)(?=\s|,\s|,$|$)(?:\s+[^,]+)?/g)].map(m=>m[1]);
  }
  if (key === 'style') {
    // An image-set string can omit both its resolution and type descriptors.
    // Treat every CSS string as a possible URL when checking for shared assets.
    return [...value.matchAll(cssImageToken)].map(([, , url, imageSet]) => {
      const token = url ?? imageSet;
      return decodeCssEscapes(/^['"]/.test(token) ? token.slice(1,-1) : token);
    });
  }
  value = value.trim();
  return /^(?:https?:|[/.]|[^\s<>"']+\.[\w-]+(?:[?#]|$))/i.test(value) ||
    /(?:src|href|url|poster|image|background|data)$/.test(key) ? [value] : [];
}

function imageIdentity(value, base) {
  if (!value) return null;
  try {
    const url = new URL(value,base);
    if (!/^https?:$/.test(url.protocol) || url.pathname === '/' || url.username || url.password) return null;
    const query = url.search.slice(1).split('&').filter(x => !/^imageMogr2(?:\/|$)/.test(x)).join('&');
    return url.origin + url.pathname + (query ? '?' + query : '');
  } catch {
    return null;
  }
}

const layoutOnly = /^(?:\s*(?:height|min-height|padding(?:-(?:block|top|bottom))?|margin(?:-(?:block|top|bottom))?)\s*:\s*[-\w.% ]+\s*;?)+$/i;
// A selector is only ruled out by a mismatch on its final compound selector.
// Unknown predicates may match, which keeps the DOM unchanged.
function mayStyleNode(selector,node) {
  const escapes = [];
  const restored = str => str.replace(/\u0001(\d+)\u0002/g,(_,n)=>escapes[Number(n)]);
  const protectedSelector = selector.replace(/\\(?:([\da-f]{1,6})\s?|(.)|$)/gi, (_,hex,c) => {
    const cp = hex && parseInt(hex,16);
    escapes.push(hex ? (cp && cp <= 0x10ffff ? String.fromCodePoint(cp) : '\ufffd') : (c ?? '\ufffd'));
    return '\u0001'+(escapes.length-1)+'\u0002';
  });
  const simplified = protectedSelector.trim()
    .replace(/:not\(\[src\]\)/gi,'\u0003').replace(/\[src=(?:""|'')\]/gi,'\u0004')
    .replace(/\[[^\[\]]*\]|\([^()]*\)/g,'');
  if (/[()[\]\\|]/.test(simplified)) return true;
  const last = simplified.split(/[\s>+~]+/).at(-1);
  if (!last) return true;
  if (last.includes('\u0003') && node.attrs.has('src') ||
      last.includes('\u0004') && node.attrs.get('src') !== '') return false;
  const plain = last.split(':',1)[0];
  const type = /^[\w\u0001\u0002\u0080-\uffff-]+/.exec(plain);
  if (type && restored(type[0]).toLowerCase() !== node.tag) return false;
  const classes = (node.attrs.get('class') || '').split(/\s+/);
  return [...plain.matchAll(/([.#])([\w\u0001\u0002\u0080-\uffff-]+)/g)].every(([,mark,name]) =>
    mark === '.' ? classes.includes(restored(name)) : node.attrs.get('id') === restored(name));
}
function hasStyledAsset(styles,nodes) {
  return styles.some(css => [...css.replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/([^{}]+)\{([^{}]+)\}/g)].some(([,selector,decl]) =>
    !selector.trim().startsWith('@') && /(?:url|image-set)\s*\(|\b(?:background(?:-image)?|content|mask(?:-image)?)\s*:[^;]*\bvar\s*\(/i.test(decodeCssEscapes(decl)) &&
    selector.split(',').some(s => nodes.some(node => mayStyleNode(s,node)))));
}

function scriptAssetReferences(source) {
  const references = [];
  // Scan each quote independently so a quote in a comment cannot hide a later asset.
  const quoted = /(["'\x60])((?:\\(?:\r\n|[^\r]|\r(?!\n))|(?!\1)[^\\\r\n]){1,4096})\1/y;
  for (const {index} of source.matchAll(/["'\x60]/g)) {
    quoted.lastIndex = index;
    const raw = quoted.exec(source)?.[2];
    if (!raw) continue;
    const decoded = raw.replace(/\\(?:u\{([\da-f]+)\}|u([\da-f]{4})|x([\da-f]{2})|([0-7]{1,3})|\r\n|[\r\n]|(.))/gi,
      (_, point, wide, short, octal, char) => {
        const value = point ?? wide ?? short ?? octal;
        if (!value) return char ?? '';
        const cp = parseInt(value, octal ? 8 : 16);
        return cp <= 0x10ffff ? String.fromCodePoint(cp) : '\ufffd';
      });
    references.push(raw,decoded);
  }
  return references;
}
function wrapperOf(body, img, main, styles) {
  if (img.foreign || img.start <= main.open || img.end > main.close || img.attrs.has('srcset') || img.attrs.has('usemap') || img.attrs.has('ismap') ||
      img.attrs.get('aria-hidden') !== 'true' || [...img.attrs.keys()].some(k =>
        k.startsWith('on') || ['role','tabindex','aria-label','aria-labelledby'].includes(k))) return null;
  const parent = img.parent;
  const onlyChild = (container, child) => container && /^(?:div|section|aside)$/.test(container.tag) &&
    container.children.length === 1 && container.children[0] === child &&
    !body.slice(container.open, child.start).trim() && !body.slice(child.end, container.close).trim();
  if (parent === main || parent?.tag !== 'div' || !onlyChild(parent, img) || parent.attrs.get('aria-hidden') !== 'true' ||
      [...parent.attrs.keys()].some(k => !['aria-hidden','class','style'].includes(k)) ||
      [img,parent].some(node => (node.attrs.get('style') || '').trim() && !layoutOnly.test(node.attrs.get('style')))) return null;
  let wrapper = parent;
  // Include a dedicated outer spacer if it has no other content or business semantics.
  while (wrapper.parent !== main && onlyChild(wrapper.parent,wrapper) &&
    [...wrapper.parent.attrs.keys()].every(k => ['class','style'].includes(k)) &&
    layoutOnly.test(wrapper.parent.attrs.get('style') || '')) wrapper = wrapper.parent;
  const removed = [img];
  for (let node=img.parent; node; node=node.parent) {
    removed.push(node);
    if (node === wrapper) break;
  }
  if (hasStyledAsset(styles,removed)) return null;
  for (let node=wrapper.parent; node && node!==main; node=node.parent) {
    if (node.tag === 'a' || node.tag === 'button' || node.attrs.has('role') ||
        [...node.attrs.keys()].some(k => k.startsWith('on') || k.startsWith('aria-'))) return null;
  }
  return wrapper;
}

function cleanOrderBanner(body, requestUrl) {
  if (typeof body !== 'string' || body.length > 512 * 1024 || !body.includes('detail_golden_captain')) return body;
  try {
    const base = new URL(requestUrl);
    if (!/^https?:$/.test(base.protocol)) return body;
    const doc = scanPage(body);
    if (!doc) return body;
    const assignments = bootData(doc.script.source);
    const payload = assignments?.get('rawData');
    const store = payload?.fields?.get('store');
    const info = store?.fields?.get('info');
    if (!object(store?.value) || !object(info?.value)) return body;
    const rendered = store.value.isServerRendered;
    if (typeof rendered !== 'boolean') return body;
    const roots = [...assignments.values()].map(node=>node.value);
    const scriptReferences = doc.auxiliary.flatMap(scriptAssetReferences);
    const edits = [], used = new Set();
    // An independent business field can reference the asset even if only one image was rendered.
    function reusedAsset(value, card, target, key='') {
      if (value === card) return false;
      if (typeof value === 'string') return attributeUrls(key,value).some(url => imageIdentity(url,base) === target);
      if (value && typeof value === 'object') return Object.entries(value).some(([k,v]) => reusedAsset(v,card,target,k));
      return false;
    }
    for (const candidate of info.fields.values()) {
      const card = candidate.value;
      if (!recruitment(card)) continue;
      const target = imageIdentity(card.bannerImgUrl,base);
      if (!target || roots.some(value=>reusedAsset(value,card,target)) ||
          scriptReferences.some(url=>imageIdentity(url,base) === target)) return body;
      const images = new Map();
      for (const {node,key,url} of doc.assets) if (imageIdentity(url,base) === target) {
        images.set(node, key === 'src' || images.get(node) === true);
      }
      const [image] = images.keys();
      if (rendered && images.size === 1 && image.tag === 'img' && images.get(image)) {
        const wrapper = wrapperOf(body, image, doc.main, doc.styles);
        if (!wrapper || used.has(wrapper)) return body;
        used.add(wrapper);
        edits.push({start:wrapper.start,end:wrapper.end,value:''});
      } else if (images.size || rendered) return body;
      // Keep the card truthy so the separate QR-code fallback does not appear.
      edits.push({start:doc.script.start+candidate.start,end:doc.script.start+candidate.end,value:'{}'});
    }
    for (const {start,end,value} of edits.sort((a,b) => b.start-a.start)) body = body.slice(0,start)+value+body.slice(end);
    return body;
  } catch {
    return body;
  }
}

if (typeof $done === 'function') {
  const original = typeof $response === 'object' ? $response.body : undefined;
  const cleaned = cleanOrderBanner(original, typeof $request === 'object' ? $request.url : undefined);
  $done(cleaned === original ? {} : {body:cleaned});
} else if (typeof module === 'object') module.exports = {cleanOrderBanner};
