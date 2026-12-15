const { stripNumber, merge, loadDb, saveDb } = ST;
const $ = id => document.getElementById(id);
const setStatus = txt => { $("status").textContent = txt; };
const showCount = async () => { $("count").textContent = (await loadDb()).length; };

$("import").onclick = () => $("file").click();

$("file").onchange = async () => {
  const file = $("file").files[0];
  $("file").value = "";
  if (!file) return;
  try {
    const list = JSON.parse(await file.text());
    if (!Array.isArray(list)) throw new Error("plik nie zawiera listy pytań");
    const db = await loadDb();
    const { added, enriched } = merge(db, list);
    await saveDb(db);
    setStatus(`Zaimportowano: +${added} nowych, ${enriched} uzupełnionych.`);
  } catch (e) {
    setStatus("❌ Błędny plik: " + e.message);
  }
  showCount();
};

$("export").onclick = async () => {
  const out = (await loadDb()).map((e, i) => ({ ...e, question: `${i + 1}. ${stripNumber(e.question)}` }));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: "application/json" }));
  a.download = "odpowiedzi.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

$("clear").onclick = async () => {
  const n = (await loadDb()).length;
  if (!confirm(`Usunąć wszystkie pytania z bazy (${n})? Zrób najpierw eksport, jeśli chcesz kopię.`)) return;
  await saveDb([]);
  setStatus("Baza wyczyszczona.");
  showCount();
};

showCount();
