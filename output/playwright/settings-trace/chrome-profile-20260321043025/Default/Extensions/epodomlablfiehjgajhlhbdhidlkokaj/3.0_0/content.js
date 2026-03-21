chrome.storage.local.get(null, (items) => {
    const tabId = Object.keys(items).find((key) => key === chrome.runtime.id);
    const data = items[tabId];
    if (data) {
      document.querySelectorAll("*").forEach((el) => {
        el.style.outline = `1px solid ${data.color}`;
        const splitColor = data.color.split(",");
        splitColor[3] = 0.01;
        splitColor.join(",");
        el.style.backgroundColor = addBackground ? splitColor : "";
      });
    }
  });