// ============================================================
// iClicker Auto-Join — Content Script
// Injected into student.iclicker.com pages.
// Watches the DOM for the appearance of a "Join" button and
// clicks it automatically when detected.
// ============================================================

(function () {
  "use strict";

  const LOG_PREFIX = "[iClicker Auto-Join]";
  let enabled = true;
  let pollingIntervalMs = 30000; // default 30s
  let pollingTimer = null;
  let hasJoined = false;

  // ---- Logging helpers ----
  function log(...args) {
    console.log(LOG_PREFIX, ...args);
  }
  function warn(...args) {
    console.warn(LOG_PREFIX, ...args);
  }

  // ---- Already-joined detection ----
  // If the page shows indicators that we're already in a session,
  // we should NOT click Join again.
  const ALREADY_JOINED_INDICATORS = [
    'button',
    'a',
    'div[role="button"]',
    'span[role="button"]',
    '[class*="leave"]',
    '[class*="active-session"]',
    '[class*="in-session"]',
    '[class*="joined"]',
  ];

  function isAlreadyInSession() {
    for (const selector of ALREADY_JOINED_INDICATORS) {
      const elements = document.querySelectorAll(selector);
      for (const el of elements) {
        const text = (el.textContent || "").trim().toLowerCase();
        if (
          text === "leave" ||
          text === "leave session" ||
          text === "leave class" ||
          text === "you're in" ||
          text === "joined" ||
          text === "in session" ||
          text.includes("you are in") ||
          text.includes("currently joined")
        ) {
          const rect = el.getBoundingClientRect();
          const style = window.getComputedStyle(el);
          if (
            rect.width > 0 &&
            rect.height > 0 &&
            style.display !== "none" &&
            style.visibility !== "hidden"
          ) {
            return true;
          }
        }
      }
    }
    return false;
  }

  // ---- Persist join state ----
  function markJoined() {
    hasJoined = true;
    const data = {
      joined: true,
      timestamp: new Date().toISOString(),
      url: window.location.href,
    };
    chrome.storage.local.set({ joinState: data });
    log("💾 Join state saved to storage.");
  }

  function loadJoinState(callback) {
    chrome.storage.local.get({ joinState: null }, (data) => {
      if (data.joinState && data.joinState.joined) {
        // Check if the stored join was recent (within last 4 hours)
        const joinTime = new Date(data.joinState.timestamp).getTime();
        const now = Date.now();
        const fourHours = 4 * 60 * 60 * 1000;

        if (now - joinTime < fourHours) {
          hasJoined = true;
          log(`⏭️ Already joined at ${data.joinState.timestamp} — skipping.`);
        } else {
          // Stale join state — clear it
          log("🕐 Previous join was over 4 hours ago — clearing state.");
          chrome.storage.local.set({ joinState: null });
          hasJoined = false;
        }
      }
      if (callback) callback();
    });
  }

  function resetJoinState() {
    hasJoined = false;
    chrome.storage.local.set({ joinState: null });
    log("🔄 Join state cleared.");
  }

  // ---- Join-button detection ----
  const JOIN_BUTTON_SELECTORS = [
    'button',
    'a',
    'div[role="button"]',
    'span[role="button"]',
    '.btn-join',
    '[data-testid="join-button"]',
    '[data-testid="join-session"]',
    '.join-btn',
    '.join-button',
    '.join-session',
  ];

  function findJoinButton() {
    for (const selector of JOIN_BUTTON_SELECTORS) {
      const elements = document.querySelectorAll(selector);
      for (const el of elements) {
        const text = (el.textContent || "").trim().toLowerCase();
        if (
          text === "join" ||
          text === "join session" ||
          text === "join class" ||
          text === "join now" ||
          text.startsWith("join")
        ) {
          const rect = el.getBoundingClientRect();
          const style = window.getComputedStyle(el);
          if (
            rect.width > 0 &&
            rect.height > 0 &&
            style.display !== "none" &&
            style.visibility !== "hidden" &&
            style.opacity !== "0"
          ) {
            return el;
          }
        }
      }
    }
    return null;
  }

  /**
   * Attempts to click the Join button.
   */
  function tryJoin() {
    if (!enabled || hasJoined) return;

    // First check if we're already in a session
    if (isAlreadyInSession()) {
      log("⏭️ Already in session — skipping click.");
      markJoined();
      return;
    }

    const btn = findJoinButton();
    if (btn) {
      log("✅ Join button detected! Clicking…");
      btn.click();
      markJoined();

      // Notify the background script
      chrome.runtime.sendMessage({
        type: "JOINED",
        timestamp: new Date().toISOString(),
        courseText: document.title || "Unknown course",
      });

      log("Successfully joined session.");
    }
  }

  // ---- MutationObserver for instant detection ----
  const observer = new MutationObserver(() => {
    if (!enabled || hasJoined) return;
    tryJoin();
  });

  function startObserver() {
    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
    log("MutationObserver started — watching for Join button.");
  }

  // ---- Course enumeration ----
  function getCourseStatuses() {
    const results = [];
    const courseLinks = document.querySelectorAll('a[href*="course"], a[href*="join"], .course-card, [class*="course-card"], [class*="courseCard"]');

    if (courseLinks.length > 0) {
      for (const card of courseLinks) {
        const name = (card.textContent || "").trim().split("\n")[0].trim();
        if (!name || name.length < 3 || name.length > 120) continue;
        const container = card.closest('[class*="course"]') || card.parentElement || card;
        const joinBtn = container.querySelector('button, [role="button"]');
        const hasJoin = joinBtn
          ? /^join/i.test((joinBtn.textContent || "").trim())
          : false;
        results.push({ name, hasJoin });
      }
    }

    if (results.length === 0) {
      const allLinks = document.querySelectorAll('a');
      for (const link of allLinks) {
        const text = (link.textContent || "").trim().split("\n")[0].trim();
        const href = link.getAttribute("href") || "";
        if (text.length > 5 && text.length < 100 && !href.startsWith("http") && href !== "/" && href !== "#") {
          const parent = link.closest("div, li, section") || link.parentElement;
          const joinBtn = parent ? parent.querySelector('button, [role="button"]') : null;
          const hasJoin = joinBtn
            ? /^join/i.test((joinBtn.textContent || "").trim())
            : false;
          results.push({ name: text, hasJoin });
        }
      }
    }

    return results;
  }

  // ---- Polling ----
  function startPolling() {
    if (pollingTimer) clearInterval(pollingTimer);
    pollingTimer = setInterval(() => {
      if (!enabled) return;

      const timestamp = new Date().toLocaleTimeString();
      const inSession = isAlreadyInSession();

      if (hasJoined || inSession) {
        log(`[${timestamp}] ⏭️ Already joined — polling paused. (hasJoined: ${hasJoined}, inSession: ${inSession})`);
        if (inSession && !hasJoined) markJoined();
        return;
      }

      const courses = getCourseStatuses();
      if (courses.length > 0) {
        log(`[${timestamp}] 📋 Course statuses:`);
        for (const c of courses) {
          const icon = c.hasJoin ? "✅" : "❌";
          log(`   ${icon} ${c.name} | joinButtonFound: ${c.hasJoin}`);
        }
      } else {
        const joinButtonFound = !!findJoinButton();
        log(`[${timestamp}] 📋 Page: ${document.title} | joinButtonFound: ${joinButtonFound}`);
      }

      tryJoin();
    }, pollingIntervalMs);
    log(`✨ Polling started (every ${pollingIntervalMs / 1000}s).`);
  }

  function stopPolling() {
    if (pollingTimer) {
      clearInterval(pollingTimer);
      pollingTimer = null;
    }
  }

  // ---- Settings sync ----
  function loadSettings() {
    chrome.storage.local.get(
      { enabled: true, pollingInterval: 30 },
      (settings) => {
        enabled = settings.enabled;
        pollingIntervalMs = settings.pollingInterval * 1000;
        log("Settings loaded:", { enabled, pollingIntervalMs, hasJoined });

        if (enabled && !hasJoined) {
          tryJoin();
          startObserver();
          startPolling();
        } else if (enabled && hasJoined) {
          log("⏭️ Already joined — not starting observer/polling.");
          startPolling(); // keep polling to show status logs
        }
      }
    );
  }

  // Listen for settings changes from popup
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.enabled) {
      enabled = changes.enabled.newValue;
      log("Enabled changed to:", enabled);
    }
    if (changes.pollingInterval) {
      pollingIntervalMs = changes.pollingInterval.newValue * 1000;
      log("Polling interval changed to:", pollingIntervalMs, "ms");
      if (enabled) {
        stopPolling();
        startPolling();
      }
    }
    if (enabled && !hasJoined) {
      startObserver();
      startPolling();
    } else if (!enabled) {
      observer.disconnect();
      stopPolling();
    }
  });

  // Listen for reset message (to allow re-joining next session)
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === "RESET") {
      resetJoinState();
      if (enabled) {
        startObserver();
        startPolling();
      }
    }
  });

  // ---- Boot ----
  // Load persisted join state first, then load settings
  loadJoinState(() => {
    loadSettings();
  });
})();
