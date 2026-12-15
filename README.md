# skrypt-praktyczny-egzamin

Narzędzia do praktycznyegzamin.pl.

- `extension/` – rozszerzenie do przeglądarki (Chrome / Edge, Manifest V3): znacznik poprawnych odpowiedzi, scraper odpowiedzi i kalkulator %. Instalacja: `chrome://extensions` -> Tryb dewelopera -> "Załaduj rozpakowane" -> folder `extension`. Bazę odpowiedzi (`odpowiedzi.json`) wczytuje się w ustawieniach rozszerzenia.
- `skrypt.js` – wersja do wklejenia w konsoli (F12) na stronie testu: zaznacza poprawne odpowiedzi z bazy.
- `scraper.js` – skrypt do konsoli na stronie z odpowiedziami: dopisuje nowe pytania do bazy i pobiera zaktualizowany `odpowiedzi.json`.
- `odpowiedzi.json` – baza pytań z poprawnymi odpowiedziami.
