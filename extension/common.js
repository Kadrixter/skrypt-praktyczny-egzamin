// Wspólne narzędzia: content script oraz strona bazy (options.html)
globalThis.ST = globalThis.ST || (() => {
  const cleanText = str => (str || "").replace(/\s+/g, " ").trim();
  const stripNumber = str => cleanText(str).replace(/^\d+\s*[.)]\s*/, "");
  // Normalizacja do porównań: bez numeru, jednolite cudzysłowy, bez końcowej interpunkcji, małe litery
  const norm = str => stripNumber(str)
    .replace(/[„”“«»]/g, '"')
    .replace(/[‘’`]/g, "'")
    .replace(/[\s.?:!;,]+$/, "")
    .toLowerCase();
  // Folder + plik (np. "e14/13.jpg") – same nazwy plików powtarzają się w różnych kwalifikacjach
  const imgName = src => (src || "").split(/[?#]/)[0].split("/").slice(-2).join("/");
  const imgOf = img => imgName(img.src || img.getAttribute("src"));

  // Strona odpowiedzi: div.answer; strona testu: div.answer lub label
  const OPTION = ".answer, label";
  const getOptions = q => [...q.querySelectorAll(OPTION)].filter(o => !o.parentElement.closest(OPTION));
  const questionImages = q => [...q.querySelectorAll("img")].filter(img => !img.closest(OPTION)).map(imgOf);

  const readOption = el => {
    const strong = el.querySelector("strong");
    const letterText = strong ? cleanText(strong.textContent) : "";
    const letter = (letterText.match(/^([a-z])\s*[.)]/i) || [])[1];
    const img = el.querySelector("img");
    return {
      el,
      letter: letter ? letter.toLowerCase() : null,
      text: cleanText(cleanText(el.textContent).slice(letterText.length)),
      img: img ? imgOf(img) : ""
    };
  };

  // ===== Baza =====
  const keyOf = e => [norm(e.question), (e.img || "").toLowerCase(),
    e.answer ? norm(e.answer) : e.answerImg ? "img:" + e.answerImg.toLowerCase() : "letter:" + e.correct].join("|");

  // Dopisuje nowe wpisy do db (mutuje); stare wpisy bez treści odpowiedzi są uzupełniane zamiast dublowane
  const merge = (db, incoming) => {
    const keys = new Set(db.map(keyOf));
    let added = 0, enriched = 0;
    incoming.forEach(raw => {
      if (!raw || !raw.question || !raw.correct) return;
      const e = { ...raw, question: stripNumber(raw.question), correct: String(raw.correct).toLowerCase() };
      if (keys.has(keyOf(e))) return;
      const old = db.find(o => !o.answer && !o.answerImg && !o.img &&
        norm(o.question) === norm(e.question) && o.correct === e.correct);
      if (old) {
        if (e.answer) old.answer = e.answer;
        if (e.answerImg) old.answerImg = e.answerImg;
        if (e.img) old.img = e.img;
        enriched++;
      } else {
        db.push(e);
        added++;
      }
      keys.add(keyOf(e));
    });
    return { added, enriched };
  };

  const loadDb = async () => (await chrome.storage.local.get("db")).db || [];
  const saveDb = db => chrome.storage.local.set({ db });

  return { cleanText, stripNumber, norm, imgName, imgOf, getOptions, questionImages, readOption, merge, loadDb, saveDb };
})();
