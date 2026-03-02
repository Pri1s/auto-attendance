// ============================================================
// iClicker Auto-Join — Background Service Worker
// Handles notifications, join history, and keeps the content
// script alive via alarms.
// ============================================================

// ---- Join history ----
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.type === "JOINED") {
        const entry = {
            timestamp: msg.timestamp,
            course: msg.courseText,
            tabId: sender.tab?.id,
        };

        // Save to history
        chrome.storage.local.get({ joinHistory: [] }, (data) => {
            const history = data.joinHistory;
            history.unshift(entry); // newest first
            // Keep last 50 entries
            if (history.length > 50) history.length = 50;
            chrome.storage.local.set({ joinHistory: history });
        });

        // Desktop notification
        chrome.notifications.create({
            type: "basic",
            iconUrl: "icons/icon128.png",
            title: "iClicker Auto-Join",
            message: `Joined session: ${msg.courseText}`,
            priority: 2,
        });

        console.log("[iClicker Auto-Join] Joined:", entry);
    }
});

// ---- Keep-alive alarm ----
// Manifest V3 service workers can go idle; use an alarm to
// periodically wake up and ensure content scripts are active.
chrome.alarms.create("keepAlive", { periodInMinutes: 1 });

chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === "keepAlive") {
        // Query all iClicker tabs and ensure content script is injected
        chrome.tabs.query({ url: ["https://student.iclicker.com/*", "https://*.iclicker.com/*"] }, (tabs) => {
            for (const tab of tabs) {
                // Ping the content script; if it doesn't respond, re-inject
                chrome.tabs.sendMessage(tab.id, { type: "PING" }, (response) => {
                    if (chrome.runtime.lastError) {
                        // Content script not running — re-inject
                        chrome.scripting.executeScript({
                            target: { tabId: tab.id },
                            files: ["content.js"],
                        }).catch(() => { /* tab may have closed */ });
                    }
                });
            }
        });
    }
});

// ---- On install / update ----
chrome.runtime.onInstalled.addListener(() => {
    // Set default settings
    chrome.storage.local.get({ enabled: null }, (data) => {
        if (data.enabled === null) {
            chrome.storage.local.set({
                enabled: true,
                pollingInterval: 30, // seconds
                joinHistory: [],
            });
        }
    });
    console.log("[iClicker Auto-Join] Extension installed / updated.");
});
