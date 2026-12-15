(() => {
  const { cleanText, norm, imgOf, getOptions, questionImages, readOption, merge, loadDb, saveDb } = ST;
  const MARK = "data-st-ok";

  let index = new Map();
  let enabled = false;

  // ===== Mini okienko (Shadow DOM – style strony go nie ruszają) =====
  const host = document.createElement("div");
  host.style.cssText = "all:initial";
  const root = host.attachShadow({ mode: "closed" });
  root.innerHTML = `
    <style>
      .panel { position:fixed; top:30%; right:0; z-index:2147483647; width:190px; box-sizing:border-box;
        padding:10px; background:#fff; color:#000; border:2px solid #000; border-right:none;
        border-radius:8px 0 0 8px; font:13px sans-serif; transform:translateX(105%); transition:transform .2s; }
      .panel.open { transform:none; }
      .row { display:flex; align-items:center; justify-content:space-between; gap:4px; margin-bottom:6px; }
      .status { font-size:12px; min-height:15px; margin-bottom:6px; word-break:break-word; }
      button { width:100%; padding:5px; margin-bottom:8px; font:13px sans-serif; border:2px solid #000;
        border-radius:6px; background:#fff; cursor:pointer; }
      input[type=number] { width:60px; font:13px sans-serif; }
      .res { font-size:18px; font-weight:bold; margin-bottom:6px; }
      a { color:#06c; cursor:pointer; font-size:12px; }
      .fast { max-height:0; overflow:hidden; transition:max-height .2s; }
      .fast.open { max-height:300px; }
      .fast-box { border:1px solid #999; border-radius:6px; padding:6px; margin-bottom:8px; }
      .fast-warn { font-size:12px; color:#c00; }
      .fast-warn button { width:auto; padding:3px 8px; margin:4px 4px 0 0; }
      .fast-progress { font-size:12px; }
    </style>
    <div class="panel">
      <div class="row"><b>Testy</b><span class="count"></span></div>
      <label class="row"><span>Znacznik (Alt+Q)</span><input type="checkbox" class="enabled"></label>
      <div class="status"></div>
      <button class="scrape">➕ Scrapuj stronę</button>
      <button class="fast-toggle">⚡ Fast</button>
      <div class="fast"><div class="fast-box">
        <div class="row"><span>Poprawnych:</span><input class="fast-n" type="number" min="0" max="40"></div>
        <label class="row"><span>Przewijanie</span><input type="checkbox" class="fast-scroll" checked></label>
        <button class="fast-go">Zaznacz</button>
        <div class="fast-warn"></div>
        <div class="fast-progress"></div>
      </div></div>
      <div class="row"><input class="pts" type="number" min="0" placeholder="pkt"> / <input class="max" type="number" min="1" value="40"></div>
      <div class="res">–</div>
      <a class="db">Baza: import / eksport</a>
    </div>`;
  const $ = sel => root.querySelector(sel);
  const panel = $(".panel");
  const setStatus = txt => { $(".status").textContent = txt; };
  document.documentElement.appendChild(host);

  // ===== Kalkulator =====
  const recalc = () => {
    const p = parseFloat($(".pts").value), m = parseFloat($(".max").value);
    const res = $(".res");
    if (isNaN(p) || !(m > 0)) { res.textContent = "–"; res.style.color = "#000"; return; }
    const pct = p / m * 100;
    res.textContent = (Math.round(pct * 100) / 100) + "%";
    res.style.color = pct >= 50 ? "#080" : "#c00"; // próg zdania 50%
  };
  $(".pts").oninput = $(".max").oninput = recalc;

  // ===== Baza =====
  const refreshIndex = async () => {
    const db = await loadDb();
    index = new Map();
    db.forEach(entry => {
      const key = norm(entry.question);
      if (!index.has(key)) index.set(key, []);
      index.get(key).push(entry);
    });
    $(".count").textContent = `baza: ${db.length}`;
  };

  // ===== Znacznik =====
  // Zwraca opcję do oznaczenia, "ambiguous" albo null (brak w bazie)
  const findAnswer = (q, options) => {
    const titleEl = q.querySelector(".title");
    if (!titleEl) return null;
    let candidates = index.get(norm(titleEl.textContent)) || [];
    if (!candidates.length) return null;

    // 1. Pytania o tej samej treści rozróżniamy po obrazku
    const imgs = questionImages(q).map(s => s.toLowerCase());
    if (candidates.length > 1 && imgs.length) {
      const byImg = candidates.filter(c => c.img && imgs.includes(c.img.toLowerCase()));
      if (byImg.length) candidates = byImg;
    }

    // 2. Po treści poprawnej odpowiedzi (odporne na tasowanie odpowiedzi)
    for (const c of candidates) {
      const hit = options.find(o =>
        (c.answer && o.text && norm(o.text) === norm(c.answer)) ||
        (c.answerImg && o.img && o.img.toLowerCase() === c.answerImg.toLowerCase()));
      if (hit) return hit;
    }

    // 3. Awaryjnie po literze – tylko jeśli wszyscy kandydaci się zgadzają
    const letters = [...new Set(candidates.map(c => c.correct))];
    if (letters.length !== 1) return "ambiguous";
    return options.find(o => o.letter === letters[0]) || null;
  };

  const clearMarks = () => document.querySelectorAll(`[${MARK}]`).forEach(el => el.removeAttribute(MARK));

  const markAll = () => {
    clearMarks();
    if (!enabled) return setStatus("");
    const questions = document.querySelectorAll("div.question");
    if (!questions.length) return setStatus("Brak pytań na stronie");

    let ok = 0;
    const missing = [], ambiguous = [];
    questions.forEach((q, i) => {
      const title = cleanText(q.querySelector(".title")?.textContent) || `#${i + 1}`;
      const ans = findAnswer(q, getOptions(q).map(readOption));
      if (ans === "ambiguous") return ambiguous.push(title);
      if (!ans) return missing.push(title);
      ans.el.setAttribute(MARK, "");
      ok++;
    });

    setStatus(`✔ ${ok}/${questions.length}` +
      (missing.length ? ` · brak ${missing.length}` : "") +
      (ambiguous.length ? ` · niepewne ${ambiguous.length}` : ""));
    if (missing.length) console.log("[testy] Brak w bazie:\n" + missing.join("\n"));
    if (ambiguous.length) console.log("[testy] Kilka odpowiedzi w bazie (nie oznaczono):\n" + ambiguous.join("\n"));
  };

  const setEnabled = on => {
    enabled = on;
    $(".enabled").checked = on;
    chrome.storage.local.set({ enabled: on });
    markAll();
  };

  // Pytania doładowywane dynamicznie – oznacz ponownie (obserwujemy tylko dodawanie węzłów, więc atrybuty MARK nie zapętlają)
  let timer;
  new MutationObserver(() => {
    if (!enabled) return;
    clearTimeout(timer);
    timer = setTimeout(markAll, 300);
  }).observe(document.body, { childList: true, subtree: true });

  // ===== Scraper =====
  const scrape = async () => {
    const blocks = document.querySelectorAll("div.question");
    if (!blocks.length) return setStatus("❌ Brak pytań na stronie");
    const entries = [], failed = [];

    blocks.forEach(q => {
      const titleEl = q.querySelector(".title");
      const options = getOptions(q);
      const correct = options.filter(o => o.matches(".correct") || o.querySelector(".correct"));
      if (!titleEl || correct.length !== 1) {
        return failed.push(`${cleanText(titleEl?.textContent) || "?"} – poprawnych: ${correct.length}`);
      }
      const opt = readOption(correct[0]);
      const qImg = [...q.querySelectorAll("img")].find(img => !options.some(o => o.contains(img)));
      const entry = { question: titleEl.textContent, correct: opt.letter || "abcdefgh"[options.indexOf(correct[0])] };
      if (opt.text) entry.answer = opt.text;
      if (opt.img) entry.answerImg = opt.img;
      if (qImg) entry.img = imgOf(qImg);
      entries.push(entry);
    });

    if (!entries.length) return setStatus("❌ Nie znaleziono poprawnych odpowiedzi (to strona testu?)");
    const db = await loadDb();
    const { added, enriched } = merge(db, entries);
    await saveDb(db);
    setStatus(`Zebrano ${entries.length}/${blocks.length} · +${added} nowych` + (enriched ? `, ${enriched} uzupełnionych` : ""));
    if (failed.length) console.log("[testy] Nie rozpoznano poprawnej odpowiedzi:\n" + failed.join("\n"));
  };

  // ===== Fast: zaznacz test tak, żeby wynik wynosił dokładnie N =====
  const DELAY = 30; // ms między pytaniami
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = arr => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };
  const inputOf = opt => opt.el.querySelector("input[type=checkbox], input[type=radio]");
  let fastRunning = false;

  const setWarn = html => { $(".fast-warn").innerHTML = html; };
  const setProgress = txt => { $(".fast-progress").textContent = txt; };

  // Dla każdego pytania: opcje + poprawna odpowiedź z bazy (null = brak / niepewne)
  const planFast = () => [...document.querySelectorAll("div.question")].map(q => {
    const options = getOptions(q).map(readOption);
    const ans = findAnswer(q, options);
    return { q, options, ans: ans && ans !== "ambiguous" ? ans : null };
  }).filter(p => p.options.length);

  // Kliknięcie checkboxa wywołuje "change", więc skrypt strony sam odznacza pozostałe odpowiedzi
  const select = (p, target) => p.options.forEach(o => {
    const input = inputOf(o);
    if (input && input.checked !== (o === target)) input.click();
  });

  const runFast = async (plan, n, unknownMode) => {
    const known = plan.filter(p => p.ans);
    const good = new Set(shuffle([...known]).slice(0, n));
    const scroll = $(".fast-scroll").checked;
    fastRunning = true;
    $(".fast-go").textContent = "⏹ Stop";
    setWarn("");

    let done = 0;
    for (const p of plan) {
      if (!fastRunning) break;
      let target = null;
      if (p.ans) target = good.has(p) ? p.ans : pick(p.options.filter(o => o !== p.ans)) || null;
      else if (unknownMode === "random") target = pick(p.options);
      if (scroll) p.q.scrollIntoView({ block: "center" });
      select(p, target);
      setProgress(`${++done}/${plan.length}`);
      await sleep(DELAY);
    }

    const stopped = !fastRunning;
    fastRunning = false;
    $(".fast-go").textContent = "Zaznacz";
    const unknown = plan.length - known.length;
    setProgress((stopped ? `⏹ Przerwano ${done}/${plan.length}` : `✔ ${n} dobrze, ${known.length - n} źle`) +
      (unknown ? ` · ${unknown} ${unknownMode === "random" ? "losowo" : "pustych"}` : ""));
  };

  const startFast = () => {
    if (fastRunning) { fastRunning = false; return; }
    setProgress("");
    const plan = planFast();
    if (!plan.some(p => p.options.some(inputOf))) return setWarn("Brak pytań do zaznaczenia (to nie strona testu?)");

    const known = plan.filter(p => p.ans).length;
    const unknown = plan.length - known;
    const n = parseInt($(".fast-n").value, 10);
    if (isNaN(n) || n < 0 || n > known) {
      return setWarn(unknown
        ? `Wpisz 0–${known} (w bazie są odpowiedzi do ${known} z ${plan.length} pytań)`
        : `Wpisz liczbę 0–${known}`);
    }
    if (!unknown) return runFast(plan, n);

    // Pytania spoza bazy – użytkownik decyduje
    setWarn(`W bazie brakuje ${unknown} ${unknown === 1 ? "pytania" : "pytań"}. Co z nimi?<br>
      <button data-mode="random" title="Wynik może wyjść wyższy niż ${n}">Losowo</button><button data-mode="empty">Puste</button><button data-mode="cancel">Anuluj</button>`);
    $(".fast-warn").onclick = e => {
      const mode = e.target.dataset?.mode;
      if (!mode) return;
      $(".fast-warn").onclick = null;
      if (mode === "cancel") return setWarn("");
      runFast(plan, n, mode);
    };
  };

  // ===== Zdarzenia =====
  $(".fast-toggle").onclick = () => {
    const open = $(".fast").classList.toggle("open");
    if (open) {
      $(".fast-n").max = document.querySelectorAll("div.question").length || 40;
      $(".fast-n").focus();
    }
  };
  $(".fast-go").onclick = startFast;
  $(".fast-n").onkeydown = e => { if (e.key === "Enter") startFast(); };
  $(".fast-scroll").onchange = e => chrome.storage.local.set({ fastScroll: e.target.checked });

  $(".enabled").onchange = e => setEnabled(e.target.checked);
  $(".scrape").onclick = () => scrape().catch(e => setStatus("❌ " + e.message));
  $(".db").onclick = () => chrome.runtime.sendMessage("openOptions");

  // Alt+G – okienko, Alt+Q – znacznik
  document.addEventListener("keydown", e => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.code === "KeyG") {
      e.preventDefault();
      panel.classList.toggle("open");
    } else if (e.code === "KeyQ") {
      e.preventDefault();
      setEnabled(!enabled);
    }
  }, true);

  chrome.storage.onChanged.addListener(changes => {
    if (changes.db) refreshIndex().then(() => enabled && markAll());
  });

  // ===== Start =====
  (async () => {
    await refreshIndex();
    const { enabled: on, fastScroll } = await chrome.storage.local.get(["enabled", "fastScroll"]);
    enabled = !!on;
    $(".enabled").checked = enabled;
    $(".fast-scroll").checked = fastScroll !== false; // domyślnie włączone
    markAll();
  })();
})();
