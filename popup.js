// ============================================================
// iClicker Auto-Join — Popup Script
// ============================================================

document.addEventListener("DOMContentLoaded", () => {
    const enableToggle = document.getElementById("enableToggle");
    const pollingInput = document.getElementById("pollingInterval");
    const statusBadge = document.getElementById("statusBadge");
    const historyList = document.getElementById("historyList");
    const resetBtn = document.getElementById("resetBtn");

    // ---- Load saved settings ----
    chrome.storage.local.get(
        { enabled: true, pollingInterval: 30, joinHistory: [] },
        (data) => {
            enableToggle.checked = data.enabled;
            pollingInput.value = data.pollingInterval;
            updateStatus(data.enabled, data.joinHistory);
            renderHistory(data.joinHistory);
        }
    );

    // ---- Toggle handler ----
    enableToggle.addEventListener("change", () => {
        const enabled = enableToggle.checked;
        chrome.storage.local.set({ enabled });
        chrome.storage.local.get({ joinHistory: [] }, (data) => {
            updateStatus(enabled, data.joinHistory);
        });
    });

    // ---- Polling interval handler ----
    let debounce;
    pollingInput.addEventListener("input", () => {
        clearTimeout(debounce);
        debounce = setTimeout(() => {
            let val = parseInt(pollingInput.value, 10);
            if (isNaN(val) || val < 5) val = 5;
            if (val > 120) val = 120;
            pollingInput.value = val;
            chrome.storage.local.set({ pollingInterval: val });
        }, 400);
    });

    // ---- Reset button ----
    resetBtn.addEventListener("click", () => {
        // Tell content scripts to reset their hasJoined flag
        chrome.tabs.query(
            { url: ["https://student.iclicker.com/*", "https://*.iclicker.com/*"] },
            (tabs) => {
                for (const tab of tabs) {
                    chrome.tabs.sendMessage(tab.id, { type: "RESET" }).catch(() => { });
                }
            }
        );
        updateStatus(enableToggle.checked, []);
    });

    // ---- Helpers ----
    function updateStatus(enabled, history) {
        if (!enabled) {
            statusBadge.textContent = "Disabled";
            statusBadge.className = "status-badge status-disabled";
        } else if (history.length > 0) {
            statusBadge.textContent = "✓ Joined session";
            statusBadge.className = "status-badge status-joined";
        } else {
            statusBadge.textContent = "Watching for sessions…";
            statusBadge.className = "status-badge status-watching";
        }
    }

    function renderHistory(history) {
        if (!history || history.length === 0) {
            historyList.innerHTML = '<p class="empty-state">No sessions joined yet.</p>';
            return;
        }

        historyList.innerHTML = history
            .slice(0, 10) // show last 10
            .map((item) => {
                const d = new Date(item.timestamp);
                const time = d.toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                });
                const date = d.toLocaleDateString([], {
                    month: "short",
                    day: "numeric",
                });
                return `<div class="history-item"><span class="time">${time}</span>${date} — ${item.course}</div>`;
            })
            .join("");
    }

    // ---- Listen for live updates ----
    chrome.storage.onChanged.addListener((changes) => {
        if (changes.joinHistory) {
            const history = changes.joinHistory.newValue || [];
            renderHistory(history);
            updateStatus(enableToggle.checked, history);
        }
    });
});
