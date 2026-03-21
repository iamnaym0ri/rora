

const buttons = document.querySelectorAll("button");
const backgroundToggle = document.getElementById("toggle-opacity");
const resetButton = document.getElementById("reset");

// Update the active button based on stored value
chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    
    // Get current tag ID
    const tabId = tabs[0].id;

    chrome.storage.local.get([tabId.toString()], (result) => {  

    if (!result[tabId]) {
      return;
    }

    const color = result[tabId].color;
    const addBackground = result[tabId].addBackground;
    backgroundToggle.checked = addBackground;

    if (color) {
        buttons.forEach((button) => { 
            if (button.dataset.color === color) {
                button.classList.add("is-active");
                backgroundToggle.disabled = false;
            }
        });
    
        chrome.scripting.executeScript({
            target: { tabId: tabId },
            func: (color, addBackground) => {
                document.querySelectorAll("*").forEach((el) => {
                    el.style.outline = `1px solid ${color}`;
                    const splitColor = color.split(",");
                    splitColor[3] = 0.01;
                    splitColor.join(",");
                    el.style.backgroundColor = addBackground ? splitColor : "";
                });
            },
            args: [color, addBackground]
        });
    }
    });
});



document.addEventListener("DOMContentLoaded", () => {

buttons.forEach((button) => {
    button.addEventListener("click", () => {
    const color = button.dataset.color;
    // Remove active class from all buttons
    buttons.forEach((btn) => btn.classList.remove("is-active"));
    // Add active class to the selected button
    button.classList.add("is-active");

    // Enable the background toggle
    backgroundToggle.disabled = false;

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tabId = tabs[0]?.id;

        if (tabId === undefined) {
            console.error("Failed to retrieve tab ID.");
            return;
        }

        const addBackground = backgroundToggle.checked;

        const dataToSave = { color, addBackground };
        chrome.storage.local.set({ [tabId]: dataToSave }, () => { 
            if (chrome.runtime.lastError) {
                console.error("Storage error:", chrome.runtime.lastError);
            } else {
                chrome.scripting.executeScript({
                    target: {tabId},
                    func: ({ color, addBackground }) => {
                        document.querySelectorAll("*").forEach((el) => {
                            el.style.outline = `1px solid ${color}`; 
                            const splitColor = color.split(",");
                            splitColor[3] = 0.01;
                            splitColor.join(",");
                            el.style.backgroundColor = addBackground ? splitColor : "";
                        });
                    },
                    args: [dataToSave]
                });
            }
        });
    });
    });
});

backgroundToggle.addEventListener("change", (event) => {

    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tabId = tabs[0].id;
        chrome.storage.local.get([tabId.toString()], (result) => {
            const data = result[tabId];
            if (data) {
            const updatedData = { ...data, addBackground: backgroundToggle.checked };
            chrome.storage.local.set({ [tabId]: updatedData }, () => {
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
                args: [updatedData]
                });
            });
            }
        });
    });
});

// Reset function
resetButton.addEventListener("click", () => {
    buttons.forEach((btn) => btn.classList.remove("is-active"));
    
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tabId = tabs[0]?.id;
    if (!tabId) {
        console.error("Failed to retrieve tab ID.");
        return;
    }

    // Clear storage for the current tab
    chrome.storage.local.remove(tabId.toString(), () => {
        if (chrome.runtime.lastError) {
          console.error("Error clearing storage:", chrome.runtime.lastError);
          return;
        }
        // Remove styles from the page
        chrome.scripting.executeScript({
        target: { tabId },
        func: () => {
            document.querySelectorAll("*").forEach((el) => {
            el.style.outline = "";
            el.style.backgroundColor = "";
            });
        },
        });

        // Reset UI state
        buttons.forEach((btn) => btn.classList.remove("active"));
        backgroundToggle.disabled = true;
        backgroundToggle.checked = false;
    });
    });
});

});