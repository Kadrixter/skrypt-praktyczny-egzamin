(function () {
  // Ponowne wklejenie skryptu: usuń poprzednią instancję (przyciski, kropki, nasłuch klawiszy)
  if (window.__solver) window.__solver.destroy();

  // ===== Narzędzia tekstowe =====
  const cleanText = str => (str || "").replace(/\s+/g, " ").trim();
  // Normalizacja do porównań: bez numeru, jednolite cudzysłowy, bez końcowej interpunkcji, małe litery
  const norm = str => cleanText(str)
    .replace(/^\d+\s*[.)]\s*/, "")
    .replace(/[„”“«»]/g, '"')
    .replace(/[‘’`]/g, "'")
    .replace(/[\s.?:!;,]+$/, "")
    .toLowerCase();
  // Folder + plik (np. "e14/13.jpg") – zgodnie ze scraper.js
  const imgName = src => (src || "").split(/[?#]/)[0].split("/").slice(-2).join("/").toLowerCase();
  const imgOf = img => imgName(img.src || img.getAttribute("src"));
  const OPTION = ".answer, label";
  const getOptions = q => [...q.querySelectorAll(OPTION)].filter(o => !o.parentElement.closest(OPTION));

  // ===== Stan =====
  let data = null;   // Map: znormalizowane pytanie -> [wpisy z bazy]
  let marked = [];   // [{ node, original }] – do dokładnego przywrócenia tekstu

  // ===== UI =====
  const btnStyle = "padding:6px 10px;font-size:13px;border-radius:6px;background:#fff;border:2px solid #000;cursor:pointer;margin-right:4px";
  const ui = document.createElement("div");
  ui.style.cssText = "position:fixed;top:10px;left:10px;z-index:99999;font-family:sans-serif";
  ui.innerHTML = `
    <button data-act="load" style="${btnStyle}" title="Wczytaj odpowiedzi.json">📂</button>
    <button data-act="toggle" style="${btnStyle}" title="Alt+Q">✅ Kropki</button>
    <button data-act="close" style="${btnStyle}" title="Usuń wszystko">✖</button>
    <div data-el="status" style="margin-top:4px;font-size:12px;background:#fff;padding:2px 6px;border-radius:4px;display:inline-block"></div>`;
  const status = ui.querySelector("[data-el=status]");
  const setStatus = txt => { status.textContent = txt; status.style.display = txt ? "inline-block" : "none"; };
  setStatus("");

  // Wysuwany kalkulator procentów (zakładka przy prawej krawędzi)
  const calc = document.createElement("div");
  calc.style.cssText = "position:fixed;top:40%;right:0;z-index:99999;display:flex;font-family:sans-serif;font-size:13px;transform:translateX(calc(100% - 26px));transition:transform .2s";
  calc.innerHTML = `
    <div data-act="tab" style="width:26px;background:#000;color:#fff;border-radius:6px 0 0 6px;cursor:pointer;display:flex;align-items:center;justify-content:center;writing-mode:vertical-rl;padding:8px 0">%</div>
    <div style="background:#fff;border:2px solid #000;border-right:none;padding:8px;width:150px">
      <input data-el="pts" type="number" min="0" placeholder="pkt" style="width:50px"> /
      <input data-el="max" type="number" min="1" value="40" style="width:50px">
      <div data-el="res" style="margin-top:6px;font-size:18px;font-weight:bold">–</div>
    </div>`;
  const pts = calc.querySelector("[data-el=pts]");
  const max = calc.querySelector("[data-el=max]");
  const res = calc.querySelector("[data-el=res]");
  let calcOpen = false;
  const recalc = () => {
    const p = parseFloat(pts.value), m = parseFloat(max.value);
    if (isNaN(p) || !(m > 0)) { res.textContent = "–"; res.style.color = "#000"; return; }
    const pct = p / m * 100;
    res.textContent = (Math.round(pct * 100) / 100) + "%";
    res.style.color = pct >= 50 ? "#080" : "#c00"; // próg zdania 50%
  };
  pts.oninput = max.oninput = recalc;
  calc.querySelector("[data-act=tab]").onclick = () => {
    calcOpen = !calcOpen;
    calc.style.transform = calcOpen ? "none" : "translateX(calc(100% - 26px))";
    if (calcOpen) pts.focus();
  };

  document.body.appendChild(ui);
  document.body.appendChild(calc);

  // ===== Wczytywanie bazy =====
  const buildIndex = list => {
    const map = new Map();
    list.forEach(entry => {
      if (!entry || !entry.question) return;
      const key = norm(entry.question);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(entry);
    });
    return map;
  };

  const loadFile = then => {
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
          data = buildIndex(list);
          setStatus(`Baza: ${list.length} pytań`);
          if (then) then();
        } catch (e) {
          setStatus("❌ Błędny plik: " + e.message);
        }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  // ===== Analiza strony =====
  const readOption = label => {
    const strong = label.querySelector("strong");
    const letterText = strong ? cleanText(strong.textContent) : "";
    const letter = (letterText.match(/^([a-z])\s*[.)]/i) || [])[1];
    const text = cleanText(label.textContent).slice(letterText.length);
    const img = label.querySelector("img");
    return {
      label,
      letter: letter ? letter.toLowerCase() : null,
      text: norm(text),
      img: img ? imgOf(img) : ""
    };
  };

  const questionImages = q =>
    [...q.querySelectorAll("img")].filter(img => !img.closest(OPTION)).map(imgOf);

  // Zwraca opcję do oznaczenia, "ambiguous" albo null (brak w bazie)
  const findAnswer = (q, options) => {
    const titleEl = q.querySelector(".title");
    if (!titleEl) return null;
    let candidates = data.get(norm(titleEl.textContent)) || [];
    if (!candidates.length) return null;

    // 1. Pytania o tej samej treści rozróżniamy po obrazku
    const imgs = questionImages(q);
    if (candidates.length > 1 && imgs.length) {
      const byImg = candidates.filter(c => c.img && imgs.includes(imgName(c.img)));
      if (byImg.length) candidates = byImg;
    }

    // 2. Dopasowanie po treści poprawnej odpowiedzi (odporne na tasowanie odpowiedzi)
    for (const c of candidates) {
      if (!c.answer && !c.answerImg) continue;
      const hit = options.find(o =>
        (c.answer && o.text && o.text === norm(c.answer)) ||
        (c.answerImg && o.img && o.img === imgName(c.answerImg)));
      if (hit) return hit;
    }

    // 3. Awaryjnie po literze – tylko jeśli wszyscy kandydaci się zgadzają
    const letters = [...new Set(candidates.map(c => (c.correct || "").toLowerCase()).filter(Boolean))];
    if (letters.length !== 1) return "ambiguous";
    return options.find(o => o.letter === letters[0]) || null;
  };

  // ===== Kropki =====
  const addDot = label => {
    // Ostatni niepusty węzeł tekstowy w etykiecie (pomijamy literę w <strong>)
    const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
    let last = null;
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (n.textContent.trim() && !n.parentElement.closest("strong")) last = n;
    }
    if (!last) return false;
    const original = last.textContent;
    if (original.trim().endsWith(".")) return false;
    last.textContent = original.replace(/\s*$/, ".") + original.match(/\s*$/)[0];
    marked.push({ node: last, original });
    return true;
  };

  const clearDots = () => {
    marked.forEach(m => { m.node.textContent = m.original; });
    marked = [];
  };

  const markAll = () => {
    clearDots();
    const questions = document.querySelectorAll("div.question");
    let ok = 0, already = 0;
    const missing = [], ambiguous = [];

    questions.forEach((q, i) => {
      const title = cleanText(q.querySelector(".title")?.textContent) || `#${i + 1}`;
      const options = getOptions(q).map(readOption);
      const ans = findAnswer(q, options);
      if (ans === "ambiguous") return ambiguous.push(title);
      if (!ans) return missing.push(title);
      if (addDot(ans.label)) ok++; else already++;
    });

    const total = questions.length;
    setStatus(`✔ ${ok + already}/${total}` +
      (missing.length ? ` · brak ${missing.length}` : "") +
      (ambiguous.length ? ` · niepewne ${ambiguous.length}` : ""));
    if (missing.length) console.log("[solver] Brak w bazie:\n" + missing.join("\n"));
    if (ambiguous.length) console.log("[solver] Kilka odpowiedzi w bazie (nie oznaczono):\n" + ambiguous.join("\n"));
    if (already) console.log(`[solver] ${already} poprawnych odpowiedzi już kończy się kropką – nie da się ich oznaczyć.`);
  };

  const toggle = () => {
    if (marked.length) { clearDots(); setStatus(""); return; }
    if (data) markAll(); else loadFile(markAll);
  };

  // ===== Zdarzenia =====
  ui.onclick = e => {
    const act = e.target.closest("[data-act]")?.dataset.act;
    if (act === "load") loadFile(markAll);
    if (act === "toggle") toggle();
    if (act === "close") destroy();
  };

  // Alt+Q – kropki wł./wył., Alt+W – ukryj/pokaż przyciski i kalkulator
  const onKey = e => {
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.code === "KeyQ") { e.preventDefault(); toggle(); }
    if (e.code === "KeyW") {
      e.preventDefault();
      const hidden = ui.style.display === "none";
      ui.style.display = calc.style.display = hidden ? "" : "none";
    }
  };
  document.addEventListener("keydown", onKey, true);

  const destroy = () => {
    clearDots();
    ui.remove();
    calc.remove();
    document.removeEventListener("keydown", onKey, true);
    delete window.__solver;
  };

  window.__solver = { destroy };
})();
