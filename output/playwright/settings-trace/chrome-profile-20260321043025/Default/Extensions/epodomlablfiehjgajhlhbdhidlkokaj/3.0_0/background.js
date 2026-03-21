chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" && tab.url && tab.url.startsWith("http")) {
    chrome.storage.local.get([tabId.toString()], (result) => {
      const data = result[tabId] || null;
      if (data) {
        chrome.scripting.executeScript({
          target: { tabId: tabId },
          func: ({ color, addBackground }) => {
            document.querySelectorAll("*").forEach((el) => {
              el.style.outline = `1px solid ${color}`;
              const splitColor = color.split(",");
              splitColor[3] = 0.01;
              splitColor.join(",");
              el.style.backgroundColor = addBackground ? splitColor : "";
            });
          },
          args: [data]
        });
      }
    });
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.local.remove(tabId.toString());
}); 

