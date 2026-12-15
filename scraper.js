(function () {
  // Skrypt do konsoli na stronie z odpowiedziami.
  // 1. 📂 wczytaj obecny odpowiedzi.json (raz – baza zostaje w localStorage tej domeny)
  // 2. Na każdej stronie z odpowiedziami: ➕ Scrapuj
  // 3. 💾 pobierz zaktualizowany odpowiedzi.json

  // ===== Ustawienia – dopasuj, jeśli strona ma inną budowę =====
  const CONFIG = {
    question: "div.question",   // blok pytania
    title: ".title",            // treść pytania w bloku
    option: ".answer, label",   // pojedyncza odpowiedź (praktycznyegzamin.pl: div.answer)
    // Selektor CSS poprawnej odpowiedzi (praktycznyegzamin.pl: div.answer.correct).
    // Pusty = wykrywanie automatyczne (klasa / zaznaczony input / zielony kolor).
    correctSelector: ".correct",
    storageKey: "__scraper_db"
  };

  if (window.__scraper) window.__scraper.destroy();

  // ===== Narzędzia tekstowe (zgodne z solver.js) =====
  const cleanText = str => (str || "").replace(/\s+/g, " ").trim();
  const stripNumber = str => cleanText(str).replace(/^\d+\s*[.)]\s*/, "");
  const norm = str => stripNumber(str)
    .replace(/[„”“«»]/g, '"')
    .replace(/[‘’`]/g, "'")
    .replace(/[\s.?:!;,]+$/, "")
    .toLowerCase();
  // Folder + plik (np. "e14/13.jpg") – same nazwy plików powtarzają się w różnych kwalifikacjach
  const imgName = img => (img.src || img.getAttribute("src") || "").split(/[?#]/)[0].split("/").slice(-2).join("/");

  // ===== Baza =====
  const loadDb = () => {
    try { return JSON.parse(localStorage.getItem(CONFIG.storageKey)) || []; } catch { return []; }
  };
  const saveDb = list => localStorage.setItem(CONFIG.storageKey, JSON.stringify(list));
  let db = loadDb();

  const keyOf = e => [norm(e.question), (e.img || "").toLowerCase(),
    e.answer ? norm(e.answer) : e.answerImg ? "img:" + e.answerImg.toLowerCase() : "letter:" + e.correct].join("|");

  // Dodaje nowe wpisy; stare wpisy bez treści odpowiedzi są uzupełniane zamiast dublowane
  const merge = incoming => {
    const keys = new Set(db.map(keyOf));
    let added = 0, enriched = 0;
    incoming.forEach(e => {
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
    saveDb(db);
    return { added, enriched };
  };

  // ===== Wykrywanie poprawnej odpowiedzi =====
  const isGreen = color => {
    const m = (color || "").match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/);
    if (!m || m[4] === "0") return false;
    const [r, g, b] = [+m[1], +m[2], +m[3]];
    return g > 100 && g > r + 40 && g > b + 40;
  };
  const CORRECT_CLASS = /(^|[\s_-])(correct|good|right|success|poprawn\w*|prawidlow\w*|true|ok)([\s_-]|$)/i;

  const looksCorrect = (el, q) => {
    for (let n = el; n && n !== q; n = n.parentElement) {
      if (CORRECT_CLASS.test(n.className || "")) return true;
      const cs = getComputedStyle(n);
      if (isGreen(cs.backgroundColor) || isGreen(cs.color)) return true;
    }
    const input = el.querySelector("input") || (el.htmlFor && document.getElementById(el.htmlFor));
    return !!(input && (input.checked || input.hasAttribute("checked")));
  };

  const readQuestion = q => {
    const titleEl = q.querySelector(CONFIG.title);
    if (!titleEl) return { error: "brak tytułu" };
    // Bez zagnieżdżonych dopasowań (np. label wewnątrz div.answer)
    const labels = [...q.querySelectorAll(CONFIG.option)].filter(l => !l.parentElement.closest(CONFIG.option));
    let correct = CONFIG.correctSelector
      ? labels.filter(l => l.matches(CONFIG.correctSelector) || l.querySelector(CONFIG.correctSelector))
      : labels.filter(l => looksCorrect(l, q));
    if (correct.length !== 1) return { title: cleanText(titleEl.textContent), error: `poprawnych: ${correct.length}` };

    const label = correct[0];
    const strong = label.querySelector("strong");
    const letterText = strong ? cleanText(strong.textContent) : "";
    const letter = (letterText.match(/^([a-z])\s*[.)]/i) || [])[1]
      || "abcdefgh"[labels.indexOf(label)];
    const answer = cleanText(cleanText(label.textContent).slice(letterText.length));
    const ansImg = label.querySelector("img");
    const qImg = [...q.querySelectorAll("img")].find(img => !img.closest(CONFIG.option));

    const entry = { question: stripNumber(titleEl.textContent), correct: letter.toLowerCase() };
    if (answer) entry.answer = answer;
    if (ansImg) entry.answerImg = imgName(ansImg);
    if (qImg) entry.img = imgName(qImg);
    return { entry };
  };

  // ===== UI =====
  const btnStyle = "padding:6px 10px;font-size:13px;border-radius:6px;background:#fff;border:2px solid #000;cursor:pointer;margin-right:4px";
  const ui = document.createElement("div");
  ui.style.cssText = "position:fixed;top:10px;right:10px;z-index:99999;font-family:sans-serif;text-align:right";
  ui.innerHTML = `
    <button data-act="load" style="${btnStyle}" title="Wczytaj istniejący odpowiedzi.json do bazy">📂</button>
    <button data-act="scrape" style="${btnStyle}">➕ Scrapuj</button>
    <button data-act="save" style="${btnStyle}" title="Pobierz odpowiedzi.json">💾</button>
    <button data-act="reset" style="${btnStyle}" title="Wyczyść bazę w przeglądarce">🗑</button>
    <button data-act="close" style="${btnStyle}">✖</button>
    <div data-el="status" style="margin-top:4px;font-size:12px;background:#fff;padding:2px 6px;border-radius:4px;display:inline-block"></div>`;
  const status = ui.querySelector("[data-el=status]");
  const setStatus = txt => { status.textContent = txt; };
  setStatus(`Baza: ${db.length} pytań`);
  document.body.appendChild(ui);

  const actions = {
    load() {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".json";
      input.onchange = () => {
        const file = input.files && input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const list = JSON.parse(reader.result);
            if (!Array.isArray(list)) throw new Error("plik nie zawiera listy pytań");
            const { added, enriched } = merge(list.map(e => ({ ...e, question: stripNumber(e.question) })));
            setStatus(`Wczytano: +${added} nowych, ${enriched} uzupełnionych · baza: ${db.length}`);
          } catch (e) {
            setStatus("❌ Błędny plik: " + e.message);
          }
        };
        reader.readAsText(file);
      };
      input.click();
    },

    scrape() {
      const blocks = document.querySelectorAll(CONFIG.question);
      if (!blocks.length) return setStatus(`❌ Nie znaleziono pytań (${CONFIG.question})`);
      const entries = [], failed = [];
      blocks.forEach(q => {
        const r = readQuestion(q);
        if (r.entry) entries.push(r.entry);
        else failed.push(`${r.title || "?"} – ${r.error}`);
      });
      const { added, enriched } = merge(entries);
      setStatus(`Strona: ${entries.length}/${blocks.length} · +${added} nowych, ${enriched} uzupełnionych · baza: ${db.length}`);
      if (failed.length) console.log("[scraper] Nie rozpoznano poprawnej odpowiedzi:\n" + failed.join("\n"));
      if (entries.length) console.table(entries);
    },

    save() {
      const out = db.map((e, i) => ({ ...e, question: `${i + 1}. ${stripNumber(e.question)}` }));
      const blob = new Blob([JSON.stringify(out, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "odpowiedzi.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },

    reset() {
      if (!confirm(`Usunąć bazę z przeglądarki (${db.length} pytań)? Plik na dysku zostaje.`)) return;
      db = [];
      saveDb(db);
      setStatus("Baza: 0 pytań");
    },

    close() { destroy(); }
  };

  ui.onclick = e => {
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (actions[act]) actions[act]();
  };

  const destroy = () => {
    ui.remove();
    delete window.__scraper;
  };
  window.__scraper = { destroy };
})();
