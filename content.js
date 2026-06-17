(() => {
  if (window.__inspirationCatcherLoaded) {
    return;
  }

  window.__inspirationCatcherLoaded = true;

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type !== "GET_SELECTED_TEXT") {
      return;
    }

    const selectedText = window.getSelection().toString().trim();
    sendResponse({ selectedText });
  });
})();
