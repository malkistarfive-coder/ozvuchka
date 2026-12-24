// Цена озвучки. Те же правила, что в приложении на ПК (studio/pricing.py).

export const DEFAULTS = {
  chars_per_al: 40000,
  rub_per_al: 2000,
  usd_per_al: 25,
  steps: [[20, -10], [40, 0], [55, 10], [101, 20]],   // [доля диалогов «меньше чем», поправка %]
  duo_pct: 30,                                         // надбавка за двухголосую озвучку, % к итогу
  round_rub: 100,
  round_usd: 5,
  wpm: 155,
};

const DASH = /^\s*[—–\-]/;
const WORD = /[\p{L}\p{N}_]+/gu;
const len = s => [...s].length;                        // как len() в Python: по символам

export function textStats(paragraphs) {
  let chars = 0, dia = 0, words = 0;
  for (const p of paragraphs) {
    const n = len(p);
    chars += n;
    words += (p.match(WORD) || []).length;
    if (DASH.test(p)) dia += n;
  }
  return { chars, words, dialogue: chars ? 100 * dia / chars : 0, dialogue_chars: dia };
}

export function adjust(dialogue, settings = {}) {
  const steps = { ...DEFAULTS, ...settings }.steps;
  for (const [limit, pct] of steps) if (dialogue < limit) return pct;
  return steps[steps.length - 1][1];
}

const roundTo = (x, step) => Math.floor(x / step + 0.5) * step;

export function quote(chars, dialogue, settings = {}, words = null) {
  const s = { ...DEFAULTS, ...settings };
  const al = chars / s.chars_per_al;
  const adj = adjust(dialogue, s);
  const duo = s.duo ? s.duo_pct : 0;
  const k = (1 + adj / 100) * (1 + duo / 100);
  const q = {
    chars, al, dialogue, adjust: adj, duo,
    rub_base: roundTo(al * s.rub_per_al, s.round_rub),
    rub: roundTo(al * s.rub_per_al * k, s.round_rub),
    usd: roundTo(al * s.usd_per_al * k, s.round_usd),
    rub_per_al: s.rub_per_al, usd_per_al: s.usd_per_al,
  };
  if (words != null) { q.words = words; q.hours = words / s.wpm / 60; }
  return q;
}

// ---- части сюжета (как part_key в studio/progress.py) ----
const ORD = ["перв", "втор", "трет", "четв", "пят", "шест", "седьм", "восьм", "девят", "десят"];
function roman(s) {
  const v = { i: 1, v: 5, x: 10, l: 50, c: 100 }; let t = 0;
  for (let i = 0; i < s.length; i++) { const a = v[s[i]]; t += i + 1 < s.length && v[s[i + 1]] > a ? -a : a; }
  return t;
}
export function partKey(text) {
  const t = text.toLowerCase().replace(/ё/g, "е");
  for (const kind of ["пролог", "эпилог"]) if (new RegExp("(^|[^\\p{L}])" + kind, "u").test(t)) return [kind, 0, 0];
  let m = t.match(/(?:([\p{L}\d]+)\s+)?интерлюди/u);
  if (m) {
    const n = t.match(/интерлюдия\s+(\d+)/);
    if (n) return ["интерлюдия", +n[1], 0];
    const w = m[1] || "";
    const i = ORD.findIndex(o => w.startsWith(o));
    return ["интерлюдия", i + 1, 0];
  }
  m = t.match(/глава\s+(\d+)/) || t.match(/(\d+)\s+глава/);
  if (!m) return null;
  const p = t.match(/часть\s+(\d+|[ivxlc]+)(?![\p{L}\d])/u);
  return ["глава", +m[1], p ? (/^\d+$/.test(p[1]) ? +p[1] : roman(p[1])) : 0];
}
