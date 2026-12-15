// Kliknięcie ikony rozszerzenia / link w okienku -> strona bazy (import / eksport)
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
chrome.runtime.onMessage.addListener(msg => {
  if (msg === "openOptions") chrome.runtime.openOptionsPage();
});
