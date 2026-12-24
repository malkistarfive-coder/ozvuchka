import { SITE } from "./config.js?v=10";
import { quote } from "./pricing.js?v=10";
import { readBook } from "./formats.js?v=8";
import { renderEstimate } from "./estimate.js?v=10";

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const num = n => Math.round(n).toLocaleString("ru-RU");
const alS = x => (Math.round(x * 10) / 10).toLocaleString("ru-RU");
const hm = h => `${Math.floor(h)} ч ${String(Math.round((h % 1) * 60)).padStart(2, "0")} мин`;
const adjS = a => a === 0 ? "базовая цена" : (a > 0 ? `+${a}% к цене` : `−${-a}% к цене`);

let last = null;

// ---- контакты ----
const contacts = SITE.contacts.filter(c => c.url);
const links = [...contacts, { label: "Author.Today", url: SITE.profile }];
for (const a of document.querySelectorAll("[data-link]")) a.href = a.dataset.link === "order" ? SITE.order : links.find(l => l.label === a.dataset.link).url;
$("#footLinks").innerHTML = links.map(c => `<a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.label)}</a>`).join("");

// ---- калькулятор ----
const price = b => quote(b.chars, b.dialogue, { ...SITE.rates, duo: $("#duo").checked }, b.words);

async function handle(file) {
  const drop = $("#drop");
  $("#err").textContent = "";
  drop.classList.add("busy");
  try {
    const book = await readBook(file);
    if (!book.chars) throw new Error("в книге не нашлось текста");
    last = { book, q: price(book) };
    show();
  } catch (e) {
    $("#err").textContent = `Не получилось прочитать файл: ${e.message}.`;
  } finally {
    drop.classList.remove("busy");
    $("#file").value = "";
  }
}

function show() {
  const { book, q } = last;
  const cov = document.createElement(book.cover ? "img" : "div");
  if (book.cover) Object.assign(cov, { src: book.cover, alt: "Обложка" });
  else Object.assign(cov, { className: "noCover", textContent: "без обложки" });
  $("#rCover").replaceChildren(cov);
  $("#rTitle").textContent = book.title;
  $("#rAuthor").textContent = book.author || "";
  $("#rRows").innerHTML = [
    ["Объём", `${alS(q.al)} а. л. · ${num(q.chars)} знаков`],
    ["Диалоги", `${Math.round(q.dialogue)}% текста · ${adjS(q.adjust)}`],
    ["Звучание", `≈ ${hm(q.hours)}`],
    ["Ставка", `${num(q.rub_per_al)} ₽ / $${q.usd_per_al} за а. л.`],
  ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");
  showTotal();
  $("#drop").hidden = true;
  $("#result").hidden = false;
  $("#contacts").hidden = false;
  $("#contacts").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function showTotal() {
  $("#rRub").textContent = `${num(last.q.rub)} ₽`;
  $("#rUsd").textContent = `≈ $${num(last.q.usd)}`;
}

$("#duo").addEventListener("change", () => { last.q = price(last.book); showTotal(); });
$("#file").addEventListener("change", e => e.target.files[0] && handle(e.target.files[0]));
const drop = $("#drop");
["dragenter", "dragover"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", e => e.dataTransfer.files[0] && handle(e.dataTransfer.files[0]));

$("#other").onclick = () => { $("#result").hidden = true; $("#drop").hidden = false; $("#contacts").hidden = true; $("#file").click(); };
$("#save").onclick = async () => {
  const { book, q } = last;
  const canvas = await renderEstimate(q, {
    title: book.title, author: book.author, cover: book.cover, color: SITE.accent,
    avatar: "img/fox.png", signature: SITE.name,
    contact: SITE.order.replace(/^https?:\/\//, ""),
  });
  const a = document.createElement("a");
  a.download = `${book.title.replace(/[\\/:*?"<>|]+/g, "").slice(0, 80)} — смета.png`;
  a.href = canvas.toDataURL("image/png");
  a.click();
};

// ---- примеры ----
const withClips = SITE.books.filter(b => b.clips?.length), others = SITE.books.filter(b => !b.clips?.length);
// ?v= у app.js в index.html: после замены звука увеличить число, иначе браузер играет старые отрывки из кэша
const VER = new URL(import.meta.url).search;
$("#books").innerHTML = withClips.map(b => `<article class="card bookRow${b.cover ? "" : " plain"}" style="--bc:${b.color}">
  ${b.cover ? `<img class="bCover" src="${esc(b.cover)}" alt="" loading="lazy">` : ""}
  <div class="bInfo"><h3>${esc(b.title)}</h3><p class="muted">${esc(b.author)}${b.wip ? " · записывается сейчас" : ""}</p>
  ${b.clips.map(([src, label]) => `<div class="clip"><span>${esc(label)}</span><audio controls preload="metadata" src="${esc(src + VER)}" aria-label="${esc(b.title + ": " + label)}"></audio></div>`).join("")}
  ${b.url ? `<a class="full" href="${esc(b.url)}" target="_blank" rel="noopener">Вся книга на Author.Today, ${esc(b.time)}</a>` : ""}</div></article>`).join("");
$("#others").innerHTML = others.map(b => `<li><a href="${esc(b.url)}" target="_blank" rel="noopener">${esc(b.title)}</a><span>${esc(b.author)}, ${esc(b.time)}</span></li>`).join("");
$("#profile").href = SITE.profile;
// играет только один отрывок
$("#books").addEventListener("play", e => { for (const a of document.querySelectorAll("#books audio")) if (a !== e.target) a.pause(); }, true);

// ---- лис моргает ----
const fox = $("#heroFox");
new Image().src = "img/fox_blink.png";
setInterval(() => { fox.src = "img/fox_blink.png"; setTimeout(() => (fox.src = "img/fox.png"), 150); }, 4200);
