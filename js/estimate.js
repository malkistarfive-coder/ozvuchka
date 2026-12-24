// Смета озвучки картинкой (PNG 1600×900) — тот же макет, что studio/estimate_card.py.
const W = 1600, H = 900;
const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
const num = n => Math.round(n).toLocaleString("ru-RU").replace(/\u00a0/g, " ");

function load(src) {
  return new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = src; });
}
function wrap(ctx, text, width) {
  const out = []; let cur = "";
  for (const w of text.split(/\s+/)) { const t = cur ? cur + " " + w : w; if (ctx.measureText(t).width <= width || !cur) cur = t; else { out.push(cur); cur = w; } }
  if (cur) out.push(cur); return out;
}
function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

export async function renderEstimate(q, { title, author = "", cover = null, color = "#f47230", avatar = null,
  signature = "Мистер Лис", contact = "" } = {}) {
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#101012"; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W - 190, 50, 0, W - 190, 50, 760);
  g.addColorStop(0, color + "55"); g.addColorStop(1, "#10101200");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  let x0 = 90;
  if (cover) {
    try {
      const im = await load(cover);
      let ch = 660, cw = Math.round(im.width * ch / im.height);
      if (cw > 480) { cw = 480; ch = Math.round(im.height * 480 / im.width); }
      const y = (H - ch) / 2;
      ctx.save(); ctx.shadowColor = "rgba(0,0,0,.7)"; ctx.shadowBlur = 44; ctx.shadowOffsetY = 18;
      rrect(ctx, x0, y, cw, ch, 16); ctx.fillStyle = "#000"; ctx.fill(); ctx.restore();
      ctx.save(); rrect(ctx, x0, y, cw, ch, 16); ctx.clip(); ctx.drawImage(im, x0, y, cw, ch); ctx.restore();
      x0 += cw + 80;
    } catch { /* без обложки */ }
  }
  const tw = W - x0 - 90;
  let y = 92;
  ctx.textBaseline = "top";
  ctx.fillStyle = color; ctx.font = `700 26px ${FONT}`; ctx.fillText("СМЕТА НА ОЗВУЧКУ", x0, y); y += 48;
  ctx.fillStyle = "#f2f2f2"; ctx.font = `700 56px ${FONT}`;
  for (const line of wrap(ctx, title, tw).slice(0, 3)) { ctx.fillText(line, x0, y); y += 68; }
  if (author) { ctx.fillStyle = "#a5a5ac"; ctx.font = `400 30px ${FONT}`; ctx.fillText(author, x0, y + 2); y += 46; }
  y += 24;

  const adj = q.adjust === 0 ? "базовая ставка" : (q.adjust > 0 ? `+${q.adjust}% к цене` : `−${-q.adjust}% к цене`);
  const rows = [
    ["Объём", `${q.al.toFixed(1).replace(".", ",")} а. л.  ·  ${num(q.chars)} знаков`],
    ["Диалоги", `${Math.round(q.dialogue)}% текста  ·  ${adj}`],
    ["Ставка", `${num(q.rub_per_al)} ₽ / $${q.usd_per_al} за авторский лист`],
  ];
  if (q.hours) rows.push(["Звучание", `≈ ${Math.floor(q.hours)} ч ${String(Math.round((q.hours % 1) * 60)).padStart(2, "0")} мин чистого голоса`]);
  if (q.duo) rows.splice(2, 0, ["Голоса", `двухголосая озвучка  ·  +${q.duo}% к цене`]);
  const step = rows.length > 4 ? 40 : 50;                // пятая строка не должна сдвигать цену вниз
  for (const [k, v] of rows) {
    ctx.fillStyle = "#78787f"; ctx.font = `400 28px ${FONT}`; ctx.fillText(k, x0, y);
    ctx.fillStyle = "#e6e6ea"; ctx.font = `400 30px ${FONT}`; ctx.fillText(v, x0 + 200, y - 1); y += step;
  }
  y += 18;
  ctx.fillStyle = "#34343a"; ctx.fillRect(x0, y, tw, 2); y += 26;
  ctx.fillStyle = "#78787f"; ctx.font = `400 28px ${FONT}`; ctx.fillText("Итого", x0, y);
  ctx.fillStyle = "#fafafa"; ctx.font = `700 92px ${FONT}`;
  const price = `${num(q.rub)} ₽`; ctx.fillText(price, x0, y + 30);
  const pw = ctx.measureText(price).width;
  ctx.fillStyle = color; ctx.font = `700 46px ${FONT}`; ctx.fillText(`≈ $${num(q.usd)}`, x0 + pw + 34, y + 66);
  y += 150;

  const fy = H - 92; let fx = x0;
  if (avatar) {
    try {
      const av = await load(avatar);
      ctx.save(); ctx.beginPath(); ctx.arc(fx + 32, fy + 22, 32, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = "#28282c"; ctx.fillRect(fx, fy - 10, 64, 64);
      const s = Math.min(av.width, av.height);
      ctx.drawImage(av, (av.width - s) / 2, 0, s, s, fx, fy - 10, 64, 64); ctx.restore();
      ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(fx + 32, fy + 22, 33, 0, Math.PI * 2); ctx.stroke();
      fx += 84;
    } catch { /* без аватара */ }
  }
  ctx.fillStyle = "#ebebee"; ctx.font = `700 28px ${FONT}`; ctx.fillText(signature, fx, fy - 4);
  ctx.fillStyle = "#8c8c94"; ctx.font = `400 22px ${FONT}`;
  ctx.fillText(contact || new Date().toLocaleDateString("ru-RU"), fx, fy + 30);
  return c;
}
