// Разбор fb2 прямо в браузере. Остальные форматы и архивы — в formats.js.
import { textStats, partKey } from "./pricing.js";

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
