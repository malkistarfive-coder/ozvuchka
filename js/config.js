// Всё, что меняется руками: ставки, контакты, примеры, портфолио.
export const SITE = {
  name: "Мистер Лис",
  accent: "#f47230",
  rates: { rub_per_al: 2000, usd_per_al: 25 },   // как в приложении на ПК (pricing.json)
  order: "https://author.today/u/malki",          // сюда пишут заказчики после расчёта; этот же адрес на смете
  contacts: [
    { label: "Бусти", url: "https://boosty.to/malki_home" },
    { label: "YouTube", url: "https://www.youtube.com/@I_Malki_I" },
  ],
  // Озвученные книги. clips — отрывки: ["audio/файл.mp3", "подпись"]; без clips книга попадает в строку «Ещё озвучены».
  // wip: true — книга ещё записывается. cover: null — карточка без обложки.
  // url — страница аудиокниги, time — её длительность.
  profile: "https://author.today/u/malki/works",
  books: [
    { title: "Последняя шиноби Водоворота", author: "Krematoriy", cover: "img/cover1.jpg", color: "#f47230",
      clips: [["audio/pshv-1.mp3", "Рассказ героя"], ["audio/pshv-2.mp3", "Отряд в пути"], ["audio/pshv-3.mp3", "Перед схваткой"]] },
    { title: "Локи", author: "Sedrik & Rakot", url: "https://author.today/audiobook/696900", time: "21 ч 34 мин", cover: "img/c_loki.jpg", color: "#2fbf4a",
      clips: [["audio/loki-1.mp3", "Начало книги"], ["audio/loki-2.mp3", "Рассказ героя"], ["audio/loki-3.mp3", "Диалог"]] },
    { title: "MHA: Непростой Путь Про-Героя, том 3", author: "Александр Русак", cover: null, color: "#3b82f6",
      clips: [["audio/mha3-1.mp3", "Диалог"], ["audio/mha3-2.mp3", "Бой"], ["audio/mha3-3.mp3", "Сцена с юмором"]] },
    { title: "Ночь Перед Рождеством", author: "Тимур Марков", cover: "img/c_noch.jpg", color: "#8fb7d9",
      clips: [["audio/noch-1.mp3", "Начало рассказа"], ["audio/noch-2.mp3", "Подготовка к ночи"], ["audio/noch-3.mp3", "Страшная сцена"]] },
    { title: "Данные Удалены, том 2", author: "Hydra Dominatus!", cover: null, color: "#b91c1c",
      clips: [["audio/du2-1.mp3", "Рассказ"], ["audio/du2-2.mp3", "Рассказ о Фабрике"]] },
    { title: "Небесный демон Тёмной Луны", author: "Sedrik & Rakot", url: "https://author.today/audiobook/634422", time: "32 ч 20 мин", cover: "img/c_nebo.jpg", color: "#6d8bff",
      clips: [["audio/nebo-1.mp3", "Погоня"], ["audio/nebo-2.mp3", "Сцена с юмором"]] },
    { title: "Легенда Кунг-Фу: Кровавый Революционер", author: "Tatsumi Oda", url: "https://author.today/audiobook/681515", time: "9 ч 38 мин", cover: "img/c_rev.jpg", color: "#c2410c",
      clips: [["audio/rev-1.mp3", "Рассказ героя"], ["audio/rev-2.mp3", "Диалог"]] },
    { title: "Аватар: Принц Севера", author: "Tatsumi Oda", cover: null, color: "#38bdf8",
      clips: [["audio/avatar-1.mp3", "Поединок"], ["audio/avatar-2.mp3", "После поединка"]] },
    { title: "Плацебо", author: "Im ok", cover: null, color: "#c084fc",
      clips: [["audio/placebo-1.mp3", "Рассказ"], ["audio/placebo-2.mp3", "Рассказ"]] },
    { title: "MHA: Непростой Путь Про-Героя, тома 1–2", author: "Александр Русак", url: "https://author.today/audiobook/697598", time: "21 ч 29 мин" },
    { title: "Я принесу вам...", author: "Boroda", url: "https://author.today/audiobook/556764", time: "4 ч 35 мин" },
    { title: "Легенда Кунг-Фу: Воин Дракона", author: "Tatsumi Oda", url: "https://author.today/audiobook/630142", time: "9 ч 50 мин" },
    { title: "Данные Удалены, том 1", author: "Hydra Dominatus!", url: "https://author.today/audiobook/526261", time: "10 ч 59 мин" },
    { title: "Веди нас, Предводитель! Том 1", author: "allig_eri", url: "https://author.today/audiobook/556115", time: "14 ч 55 мин" },
    { title: "Восход Тёмной Луны", author: "Sedrik & Rakot", url: "https://author.today/audiobook/585899", time: "53 ч 6 мин" },
    { title: "Алаймент", author: "Sedrik & Rakot", url: "https://author.today/audiobook/674172", time: "16 ч 57 мин" },
  ],
};
