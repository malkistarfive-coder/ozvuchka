// Чтение fb2 и fb2.zip прямо в браузере: книга никуда не отправляется.
import { textStats, partKey } from "./pricing.js";

const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Первый .fb2 из zip-архива (по центральному каталогу). */
export async function unzipFb2(buf) {
  const b = new Uint8Array(buf);
  let e = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error("архив повреждён");
  let p = u32(b, e + 16);
  const n = u16(b, e + 10);
  for (let k = 0; k < n; k++) {
    if (u32(b, p) !== 0x02014b50) break;
    const method = u16(b, p + 10), size = u32(b, p + 20);
    const nameLen = u16(b, p + 28), extra = u16(b, p + 30), comment = u16(b, p + 32), local = u32(b, p + 42);
    const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extra + comment;
    if (!/\.fb2$/i.test(name)) continue;
    const start = local + 30 + u16(b, local + 26) + u16(b, local + 28);
    const data = b.subarray(start, start + size);
    if (method === 0) return data;
    if (method === 8) return inflate(data);
    throw new Error("непонятный способ сжатия в архиве");
  }
  throw new Error("в архиве нет fb2");
}

/** Байты fb2 → текст с учётом кодировки из заголовка XML (часто windows-1251). */
export function decodeFb2(bytes) {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 200));
  const m = head.match(/encoding\s*=\s*["']([\w-]+)["']/i);
  let enc = (m ? m[1] : "utf-8").toLowerCase();
  try { return new TextDecoder(enc).decode(bytes); } catch { return new TextDecoder("utf-8").decode(bytes); }
}

const kids = (el, name) => [...el.children].filter(c => c.localName === name);
const text = el => el.textContent.replace(/\s+/g, " ").trim();
const href = el => { for (const a of el.attributes) if (a.localName === "href") return a.value.replace(/^#/, ""); return null; };

/** Обложка → data-адрес. Файл чужой, поэтому пропускаем только обычные картинки и чистый base64. */
export function coverUrl(type, data) {
  const t = (type || "image/jpeg").toLowerCase().replace("image/jpg", "image/jpeg");
  const d = data.replace(/\s+/g, "");
  return /^image\/(jpeg|png|gif|webp)$/.test(t) && /^[A-Za-z0-9+/]+=*$/.test(d) ? `data:${t};base64,${d}` : null;
}

/** Разбор fb2: название, автор, обложка и подсчёт текста как в приложении на ПК. */
export function parseFb2(xmlText) {
  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) throw new Error("файл не похож на fb2");
  const root = doc.documentElement;
  const ti = root.getElementsByTagNameNS("*", "title-info")[0];
  let title = "", author = "", cover = null;
  if (ti) {
    const bt = kids(ti, "book-title")[0]; if (bt) title = text(bt);
    const au = kids(ti, "author")[0];
    if (au) author = ["first-name", "middle-name", "last-name"].map(n => kids(au, n)[0]).filter(Boolean).map(text).join(" ").trim()
      || (kids(au, "nickname")[0] ? text(kids(au, "nickname")[0]) : "");
    const cp = kids(ti, "coverpage")[0];
    const img = cp && cp.getElementsByTagNameNS("*", "image")[0];
    const id = img && href(img);
    if (id) {
      const bin = kids(root, "binary").find(x => x.getAttribute("id") === id);
      if (bin) cover = coverUrl(bin.getAttribute("content-type"), bin.textContent);
    }
  }
  const sections = [];
  for (const body of kids(root, "body")) {
    if (["notes", "comments"].includes(body.getAttribute("name") || "")) continue;
    const secs = kids(body, "section");
    for (const s of (secs.length ? secs : [body])) {
      const t = kids(s, "title")[0];
      const skip = new Set(t ? [...t.getElementsByTagNameNS("*", "p")] : []);
      const paras = [...s.getElementsByTagNameNS("*", "p")].filter(p => !skip.has(p)).map(text).filter(Boolean);
      sections.push({ title: t ? [...t.getElementsByTagNameNS("*", "p")].map(text).join(" ") || text(t) : "", paras });
    }
  }
  const story = sections.filter(s => partKey(s.title));
  const use = story.length ? story : sections;
  const st = textStats(use.flatMap(s => s.paras));
  return { title, author, cover, parts: use.length, ...st };
}

/** File из <input type=file> → результат parseFb2. */
export async function readBook(file) {
  const buf = await file.arrayBuffer();
  const b = new Uint8Array(buf);
  const bytes = b[0] === 0x50 && b[1] === 0x4b ? await unzipFb2(buf) : b;
  const r = parseFb2(decodeFb2(bytes));
  if (!r.title) r.title = file.name.replace(/\.(fb2|zip)+$/gi, "").replace(/\.fb2$/i, "");
  return r;
}
