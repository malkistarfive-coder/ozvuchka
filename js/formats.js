// Чтение книги из разных форматов прямо в браузере: fb2, epub, docx, doc, rtf, odt, txt, html, md и zip с ними.
// Каждый формат превращается в список блоков { text, head } — абзацы и заголовки, дальше подсчёт общий.
import { textStats } from "./pricing.js";
import { decodeFb2, parseFb2, coverUrl } from "./fb2.js?v=8";

const MAX = 300 * 1024 * 1024;                          // предел распакованного файла: защита от «архивных бомб»
const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const clean = s => s.replace(/[\u00ad\u200b\ufeff]/g, "").replace(/\s+/g, " ").trim();
// разделы, которые не озвучиваются
const SERVICE = /^(примечани|сноск|комментари|благодарност|глоссари|содержани|оглавлени|аннотаци|об авторе|от автора|послеслови|notes|contents|table of contents)/i;

// ---------- zip ----------
async function inflate(bytes) {
  const rd = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const parts = []; let n = 0;
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    n += value.length;
    if (n > MAX) { rd.cancel(); throw new Error("файл в архиве слишком большой"); }
    parts.push(value);
  }
  const out = new Uint8Array(n); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** Архив → { names, read(name) }. */
export function openZip(b) {
  let e = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error("архив повреждён");
  const files = new Map();
  let p = u32(b, e + 16);
  for (let k = u16(b, e + 10); k > 0 && u32(b, p) === 0x02014b50; k--) {
    const len = u16(b, p + 28), raw = b.subarray(p + 46, p + 46 + len);
    let name; try { name = new TextDecoder("utf-8", { fatal: true }).decode(raw); } catch { name = new TextDecoder("ibm866").decode(raw); }
    files.set(name, { crypt: u16(b, p + 8) & 1, method: u16(b, p + 10), size: u32(b, p + 20), local: u32(b, p + 42) });
    p += 46 + len + u16(b, p + 30) + u16(b, p + 32);
  }
  return {
    names: [...files.keys()],
    async read(name) {
      const f = files.get(name);
      if (!f) return null;
      if (f.crypt) throw new Error("архив закрыт паролем");
      const s = f.local + 30 + u16(b, f.local + 26) + u16(b, f.local + 28), data = b.subarray(s, s + f.size);
      if (f.method === 0) return data;
      if (f.method === 8) return inflate(data);
      throw new Error("непонятный способ сжатия в архиве");
    },
  };
}

// ---------- простой текст ----------
export function decodeText(b) {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return new TextDecoder("windows-1251").decode(b); }
}

const DASH = /^\s*[—–-]/;
/** Абзацы текста. Если строки обрезаны по ширине (старые txt), они склеиваются обратно. */
export function textBlocks(text, md = false) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const full = lines.filter(l => l.trim());
  const wrapped = full.length > 20 && Math.max(...full.slice(0, 5000).map(l => l.length)) <= 100
    && full.filter(l => l.length > 50).length > full.length * 0.4;
  const out = []; let cur = "";
  const flush = () => { if (clean(cur)) out.push({ text: clean(cur), head: 0 }); cur = ""; };
  for (const l of lines) {
    const h = md && l.match(/^#{1,6}\s+(.+)/);
    if (h) { flush(); out.push({ text: clean(h[1]), head: 1 }); continue; }
    if (md && /^\s*([-*_]\s*){3,}$/.test(l)) { flush(); continue; }
    if (!wrapped || !l.trim() || /^(\s{2,}|\t)/.test(l) || DASH.test(l)) flush();
    cur += (cur ? " " : "") + l;
  }
  flush();
  return out;
}

// ---------- html и главы epub ----------
const SKIP = new Set(["head", "script", "style", "nav", "svg", "template", "noscript"]);
const BLOCK = new Set(["p", "div", "li", "ul", "ol", "blockquote", "section", "article", "body", "table", "tr", "td", "th", "pre", "dt", "dd", "dl",
  "header", "footer", "main", "aside", "figure", "figcaption", "hr", "h1", "h2", "h3", "h4", "h5", "h6"]);
export function htmlBlocks(root) {
  const out = []; let cur = "";
  const flush = head => { if (clean(cur)) out.push({ text: clean(cur), head }); cur = ""; };
  (function walk(el, head) {
    for (const n of el.childNodes) {
      if (n.nodeType === 3 || n.nodeType === 4) { cur += n.data; continue; }
      if (n.nodeType !== 1) continue;
      const t = n.localName.toLowerCase();
      if (SKIP.has(t) || /footnote|endnote|noteref/.test(n.getAttribute("epub:type") || "")) continue;
      if (t === "br") { flush(head); continue; }
      if (!BLOCK.has(t)) { walk(n, head); continue; }
      flush(head);
      const h = /^h[1-6]$/.test(t) ? 1 : head;
      walk(n, h); flush(h);
    }
  })(root, 0);
  flush(0);
  return out;
}
function parseHtml(text) {
  let doc = new DOMParser().parseFromString(text, "application/xhtml+xml");
  if (doc.getElementsByTagName("parsererror").length)
    doc = new DOMParser().parseFromString(text.replace(/<(title|script|style|a|p|div|span|i|b|em|strong)(\s[^<>]*)?\/>/gi, "<$1$2></$1>"), "text/html");
  return doc;
}
function decodeHtml(b) {
  const m = new TextDecoder("latin1").decode(b.subarray(0, 2048)).match(/(?:charset|encoding)\s*=\s*["']?([\w-]+)/i);
  if (m && b[0] !== 0xff && b[0] !== 0xfe) try { return new TextDecoder(m[1]).decode(b); } catch { /* неизвестная кодировка */ }
  return decodeText(b);
}

const xml = b => new DOMParser().parseFromString(new TextDecoder().decode(b), "application/xml");
const all = (el, name) => [...el.getElementsByTagNameNS("*", name)];
const attr = (el, name) => { for (const a of el.attributes) if (a.localName === name) return a.value; return ""; };
const b64 = b => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };

async function readEpub(z) {
  const opfPath = attr(all(xml(await z.read("META-INF/container.xml")), "rootfile")[0], "full-path");
  const opf = xml(await z.read(opfPath));
  const at = href => decodeURIComponent(new URL(href, "http://x/" + opfPath).pathname.slice(1));
  const items = new Map(all(opf, "item").map(i => [attr(i, "id"), i]));
  const blocks = [];
  for (const ref of all(opf, "itemref")) {
    const it = items.get(attr(ref, "idref"));
    if (!it || attr(ref, "linear") === "no" || /\bnav\b/.test(attr(it, "properties"))) continue;
    const data = await z.read(at(attr(it, "href")));
    if (!data) continue;
    const part = htmlBlocks(parseHtml(decodeHtml(data)).documentElement);
    // страница без заголовка — отдельная глава, а не хвост служебного раздела перед ней
    if (part.length && !part[0].head) part.unshift({ text: "", head: 1 });
    blocks.push(...part);
  }
  if (!blocks.some(x => x.text && !x.head) && z.names.includes("META-INF/encryption.xml")) throw new Error("книга защищена от копирования");
  const one = n => { const e = all(opf, n)[0]; return e ? clean(e.textContent) : ""; };
  let cover = null;
  const metaId = all(opf, "meta").filter(m => attr(m, "name") === "cover").map(m => attr(m, "content"))[0];
  const ci = [...items.values()].find(i => /cover-image/.test(attr(i, "properties"))) || items.get(metaId);
  if (ci) { const data = await z.read(at(attr(ci, "href"))); if (data) cover = coverUrl(attr(ci, "media-type"), b64(data)); }
  return { title: one("title"), author: one("creator"), cover, blocks };
}

// ---------- docx ----------
async function readDocx(z) {
  const w = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const doc = xml(await z.read("word/document.xml"));
  const first = (el, name) => all(el, name)[0];
  // стили заголовков и оглавления
  const heads = new Set(), toc = new Set();
  const st = await z.read("word/styles.xml");
  if (st) for (const s of all(xml(st), "style")) {
    const id = attr(s, "styleId"), name = first(s, "name") ? attr(first(s, "name"), "val") : "";
    if (/^(heading \d|title)$/i.test(name)) heads.add(id);
    if (/^toc( |$)/i.test(name)) toc.add(id);
  }
  // Word сам превращает реплики «- Привет» в список: тире хранится в настройках списка, а не в тексте
  const dash = new Set();
  const nm = await z.read("word/numbering.xml");
  if (nm) {
    const d = xml(nm), abs = new Map(all(d, "abstractNum").map(a => [attr(a, "abstractNumId"), a]));
    for (const n of all(d, "num")) {
      const a = first(n, "abstractNumId") && abs.get(attr(first(n, "abstractNumId"), "val"));
      if (a) for (const l of all(a, "lvl")) {
        const t = first(l, "lvlText");
        if (t && /^\s*[—–-]\s*$/.test(attr(t, "val"))) dash.add(attr(n, "numId") + ":" + attr(l, "ilvl"));
      }
    }
  }
  const blocks = [];
  for (const p of doc.getElementsByTagNameNS(w, "p")) {
    if (p.closest && p.closest("Fallback")) continue;
    let own = "", pre = "";
    const props = [...p.children].find(c => c.localName === "pPr");
    const style = props && first(props, "pStyle") ? attr(first(props, "pStyle"), "val") : "";
    if (toc.has(style)) continue;
    const num = props && first(props, "numPr");
    if (num && first(num, "numId") && dash.has(attr(first(num, "numId"), "val") + ":" + (first(num, "ilvl") ? attr(first(num, "ilvl"), "val") : "0"))) pre = "— ";
    const head = heads.has(style) || (props && first(props, "outlineLvl") && +attr(first(props, "outlineLvl"), "val") < 9) ? 1 : 0;
    const flush = () => { const t = clean(own); if (t) blocks.push({ text: pre + t, head }); own = ""; pre = ""; };
    (function walk(el) {
      for (const c of el.children) {
        const n = c.localName;
        if (n === "p" || n === "Fallback" || n === "pPr" || n === "del" || n === "moveFrom") continue;   // вложенный абзац придёт своим чередом
        if (n === "t") own += c.textContent;
        else if (n === "tab") own += " ";
        else if (n === "noBreakHyphen") own += "-";
        else if (n === "br" || n === "cr") flush();
        else walk(c);
      }
    })(p);
    flush();
  }
  return { blocks };
}

// ---------- odt ----------
async function readOdt(z) {
  const doc = xml(await z.read("content.xml")), body = all(doc, "text").find(e => e.parentNode.localName === "body");
  const dashLists = new Set(all(doc, "list-style").filter(s => all(s, "list-level-style-bullet").some(l => attr(l, "level") === "1" && DASH.test(attr(l, "bullet-char")))).map(s => attr(s, "name")));
  const blocks = [];
  (function walk(el, pre) {
    for (const c of el.children) {
      const n = c.localName;
      if (["tracked-changes", "table-of-content", "note", "annotation"].includes(n)) continue;
      if (n === "p" || n === "h") {
        let own = "", mark = pre;
        const flush = () => { const t = clean(own); if (t) blocks.push({ text: mark + t, head: n === "h" ? 1 : 0 }); own = ""; mark = ""; };
        (function txt(e) {
          for (const k of e.childNodes) {
            if (k.nodeType === 3) own += k.data;
            else if (k.nodeType === 1) {
              if (k.localName === "line-break") flush();
              else if (k.localName === "s" || k.localName === "tab") own += " ";
              else if (!["note", "annotation", "frame"].includes(k.localName)) txt(k);
            }
          }
        })(c);
        flush(); pre = el.localName === "list-item" ? "" : pre;
      } else walk(c, n === "list" ? (dashLists.has(attr(c, "style-name")) ? "— " : pre) : pre);
    }
  })(body, "");
  return { blocks };
}

// ---------- rtf ----------
const CP = { 0: 1252, 161: 1253, 162: 1254, 177: 1255, 178: 1256, 186: 1257, 204: 1251, 238: 1250 };
const DEST = new Set(["fonttbl", "colortbl", "stylesheet", "info", "pict", "object", "footnote", "header", "headerl", "headerr", "headerf", "footer",
  "footerl", "footerr", "footerf", "listtable", "listoverridetable", "rsidtbl", "generator", "xmlnstbl", "themedata", "colorschememapping",
  "latentstyles", "datastore", "fldinst", "annotation", "nonshppict", "private1", "deleted"]);
export function rtfBlocks(b) {
  const src = new TextDecoder("latin1").decode(b), blocks = [];
  const re = /\\([a-z]+)(-?\d+)? ?|\\'([0-9a-f]{2})|\\([^a-z'])|([{}])|[\r\n]+|([^\\{}\r\n]+)/gi;
  let ansi = 1252, uc = 1, skip = 0, own = "", bytes = [], bcp = 0, font = 0;
  const fonts = {}, stack = [];
  let g = { dead: false, table: false, cp: 0, head: 0, uc: 1 };
  const out = () => { if (bytes.length) { own += new TextDecoder("windows-" + bcp).decode(new Uint8Array(bytes)); bytes = []; } };
  const flush = () => { out(); const t = clean(own); if (t) blocks.push({ text: t, head: g.head }); own = ""; };
  const put = s => { out(); own += s; };
  const SYM = { emdash: "—", endash: "–", lquote: "‘", rquote: "’", ldblquote: "“", rdblquote: "”", bullet: "•", tab: " ", emspace: " ", enspace: " ", cell: "\n", row: "\n" };
  for (let m; (m = re.exec(src));) {
    const [, word, arg, hex, sym, brace, plain] = m;
    if (brace === "{") { stack.push({ ...g }); skip = 0; continue; }
    if (brace === "}") { out(); g = stack.pop() || g; skip = 0; continue; }
    if (word) {
      if (word === "bin") { re.lastIndex += +arg || 0; continue; }
      if (word === "ansicpg") { ansi = +arg || 1252; continue; }
      if (g.table) { if (word === "f") font = arg; else if (word === "fcharset" && CP[arg]) fonts[font] = CP[arg]; continue; }
      if (word === "fonttbl") { g.table = g.dead = true; continue; }
      if (DEST.has(word)) { g.dead = true; continue; }
      if (g.dead) continue;
      if (skip && word !== "u") { skip--; continue; }
      if (word === "u") { put(String.fromCharCode((+arg + 65536) % 65536)); skip = g.uc; }
      else if (word === "uc") g.uc = +arg;
      else if (word === "f") g.cp = fonts[arg] || 0;
      else if (word === "plain") g.cp = 0;
      else if (word === "par" || word === "line" || word === "sect" || word === "page" || word === "cell" || word === "row") flush();
      else if (word === "pard") g.head = 0;
      else if (word === "outlinelevel") g.head = +arg < 9 ? 1 : 0;
      else if (SYM[word]) put(SYM[word]);
      continue;
    }
    if (sym === "*") { g.dead = true; continue; }
    if (g.dead) continue;
    if (hex) {
      if (skip) { skip--; continue; }
      const cp = g.cp || ansi;
      if (bytes.length && cp !== bcp) out();
      bcp = cp; bytes.push(parseInt(hex, 16));
    } else if (sym) {
      if (sym === "~") put(" "); else if (sym === "_") put("-"); else if (sym === "\n" || sym === "\r") flush(); else if ("\\{}".includes(sym)) put(sym);
    } else if (plain) { const s = skip ? plain.slice(skip) : plain; skip = Math.max(0, skip - plain.length); if (s) put(s); }
  }
  flush();
  return blocks;
}

// ---------- старый Word (.doc, Word 97–2003) ----------
export function docBlocks(b) {
  const end = 0xfffffffe, ss = 1 << u16(b, 30), mini = 1 << u16(b, 32), sec = n => (n + 1) * ss;
  // таблица размещения секторов
  const fatSecs = [];
  for (let i = 0; i < 109; i++) { const s = u32(b, 76 + i * 4); if (s < end - 2) fatSecs.push(s); }
  for (let d = u32(b, 68), k = u32(b, 72); k > 0 && d < end - 2 && sec(d) < b.length; k--) {
    for (let i = 0; i < ss / 4 - 1; i++) { const s = u32(b, sec(d) + i * 4); if (s < end - 2) fatSecs.push(s); }
    d = u32(b, sec(d) + ss - 4);
  }
  const fat = s => { const f = fatSecs[Math.floor(s / (ss / 4))]; return f === undefined ? end : u32(b, sec(f) + (s % (ss / 4)) * 4); };
  const chain = (start, next, max) => { const r = []; for (let s = start; s < end - 2 && r.length <= max; s = next(s)) r.push(s); return r; };
  const glue = (src, list, size, pos) => { const r = new Uint8Array(list.length * size); list.forEach((s, i) => r.set(src.subarray(pos(s), pos(s) + size), i * size)); return r; };
  const big = start => glue(b, chain(start, fat, b.length / ss), ss, sec);
  const dir = big(u32(b, 48)), files = {};
  for (let o = 0; o + 128 <= dir.length; o += 128) {
    const n = u16(dir, o + 64);
    if (n > 2) files[new TextDecoder("utf-16le").decode(dir.subarray(o, o + n - 2))] = { start: u32(dir, o + 116), size: u32(dir, o + 120) };
  }
  const root = files["Root Entry"], cut = u32(b, 56);
  let ms, mf;
  const stream = f => {
    if (!f) return null;
    if (f.size >= cut) return big(f.start).subarray(0, f.size);
    ms ||= big(root.start); mf ||= big(u32(b, 60));
    return glue(ms, chain(f.start, s => u32(mf, s * 4), ms.length / mini), mini, s => s * mini).subarray(0, f.size);
  };
  const wd = stream(files.WordDocument);
  if (!wd || u16(wd, 0) !== 0xa5ec) throw new Error("это не документ Word");
  if (u16(wd, 2) < 193) throw new Error("слишком старый формат Word, пересохраните файл в docx");
  const flags = u16(wd, 10);
  if (flags & 0x100) throw new Error("документ закрыт паролем");
  const tab = stream(files[flags & 0x200 ? "1Table" : "0Table"]);
  if (!tab) throw new Error("документ Word повреждён");
  let p = u32(wd, 0x1a2); const stop = p + u32(wd, 0x1a6);
  while (p < stop && tab[p] === 1) p += 3 + u16(tab, p + 1);
  if (tab[p] !== 2) throw new Error("документ Word повреждён");
  const n = (u32(tab, p + 1) - 4) / 12, cps = p + 5, main = u32(wd, 0x4c);     // main — только основной текст, без сносок
  let text = "";
  for (let i = 0; i < n; i++) {
    const a = u32(tab, cps + i * 4), z = Math.min(u32(tab, cps + i * 4 + 4), main);
    if (z <= a) continue;
    const fc = u32(tab, cps + (n + 1) * 4 + i * 8 + 2), one = fc & 0x40000000, at = one ? (fc & 0x3fffffff) / 2 : fc;
    text += new TextDecoder(one ? "windows-1252" : "utf-16le").decode(wd.subarray(at, at + (z - a) * (one ? 1 : 2)));
  }
  // поля: 0x13 команда 0x14 видимый текст 0x15
  let out = "", depth = [];
  for (const c of text) {
    if (c === "\x13") depth.push(1); else if (c === "\x14") depth[depth.length - 1] = 0; else if (c === "\x15") depth.pop();
    else if (!depth.some(Boolean)) out += c;
  }
  return out.split(/[\r\x07\x0b\x0c\x0e]/).map(s => clean(s.replace(/\x1e/g, "-").replace(/[\x00-\x08\x1f]/g, ""))).filter(Boolean).map(t => ({ text: t, head: 0 }));
}

// ---------- общее ----------
// заголовок без стиля: «Глава 3. Название», «Пролог»
const PLAIN_HEAD = /^(глава|часть|том|книга|chapter)\s+([\divxlc]+|[а-яё]+)([.:\s]|$)|^(пролог|эпилог|интерлюдия)([.:\s]|$)/i;
export const isHead = x => x.head
  || (x.text.length <= 80 && PLAIN_HEAD.test(x.text) && !/[,;!?…]$|[а-яё]\.$/i.test(x.text))
  || (x.text.length <= 40 && SERVICE.test(x.text) && /^[а-яёa-z ]+:?$/i.test(x.text) && x.text.split(" ").length <= 3);

/** Блоки → абзацы для подсчёта: без заголовков и служебных разделов. */
export function storyParas(blocks) {
  const out = []; let skip = false;
  for (const x of blocks) {
    if (isHead(x)) { skip = SERVICE.test(x.text); continue; }
    if (!skip) out.push(x.text);
  }
  return out;
}

const NAMES = /\.(fb2|epub|docx?|rtf|odt|txt|html?|xhtml|md|zip)$/i;
export const baseName = n => { let p; do { p = n; n = n.replace(NAMES, ""); } while (n !== p); return n.split("/").pop().trim(); };

async function read(b, name, deep = 0) {
  const is = (...x) => x.every((v, i) => b[i] === v);
  if (is(0x50, 0x4b)) {
    const z = openZip(b), has = n => z.names.includes(n);
    if (has("word/document.xml")) return readDocx(z);
    if (has("META-INF/container.xml")) return readEpub(z);
    if (has("content.xml") && has("mimetype")) return readOdt(z);
    const inner = z.names.filter(n => /\.(fb2|epub|docx?|rtf|odt|txt|html?|md)$/i.test(n) && !/(^|\/)(\.|__MACOSX)/.test(n));
    if (!inner.length || deep) throw new Error("в архиве нет книги");
    if (inner.length > 1) throw new Error(`в архиве несколько файлов (${inner.length}), загрузите книгу одним файлом`);
    return { name: inner[0], ...await read(await z.read(inner[0]), inner[0], 1) };
  }
  if (is(0xd0, 0xcf, 0x11, 0xe0)) return { blocks: docBlocks(b) };
  if (is(0x7b, 0x5c, 0x72, 0x74)) return { blocks: rtfBlocks(b) };
  if (is(0x25, 0x50, 0x44, 0x46)) throw new Error("PDF посчитать не получится, пришлите книгу в Word, fb2 или epub");
  if (is(0x52, 0x61, 0x72, 0x21) || is(0x37, 0x7a, 0xbc, 0xaf)) throw new Error("архивы rar и 7z не открываются, упакуйте книгу в zip");
  const start = new TextDecoder("latin1").decode(b.subarray(0, 4096)).replace(/\x00/g, "");
  if (/<FictionBook/i.test(start) || /\.fb2$/i.test(name)) return { ready: parseFb2(decodeFb2(b)) };
  if (/^[^<]{0,8}<(!doctype html|html|\?xml)/i.test(start) || /\.x?html?$/i.test(name)) return { blocks: htmlBlocks(parseHtml(decodeHtml(b)).documentElement) };
  if (b.subarray(0, 4096).includes(0) && !is(0xff, 0xfe) && !is(0xfe, 0xff)) throw new Error("такой формат не поддерживается");
  return { blocks: textBlocks(decodeText(b), /\.md$/i.test(name)) };
}

/** File → { title, author, cover, chars, words, dialogue }. */
export async function readBook(file) {
  const r = await read(new Uint8Array(await file.arrayBuffer()), file.name);
  const book = r.ready || { title: r.title, author: r.author || "", cover: r.cover || null, ...textStats(storyParas(r.blocks)) };
  if (!book.title || book.title.includes("\ufffd")) book.title = baseName(r.name || file.name) || "Книга";
  return book;
}
