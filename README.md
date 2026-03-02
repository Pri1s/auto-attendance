# iClicker Auto-Join

A Chrome extension that automatically joins iClicker class sessions as soon as they become available.

## How It Works

1. The extension monitors any open iClicker tab (`student.iclicker.com`)
2. It watches for a "Join" button to appear (using both DOM observation and polling)
3. When a session becomes available, it **instantly clicks Join** for you
4. You get a desktop notification confirming you've joined

## Installation

1. Open Chrome and go to `chrome://extensions/`
2. Enable **Developer mode** (toggle in the top-right)
3. Click **"Load unpacked"**
4. Select this `auto-attendance` folder
5. The extension icon will appear in your Chrome toolbar

## Usage

1. **Log into iClicker** at [student.iclicker.com](https://student.iclicker.com) in Chrome
2. Navigate to your course page and **leave the tab open**
3. The extension will automatically detect and click "Join" when your instructor starts a session
4. A notification will confirm the join

### Popup Settings

Click the extension icon to:
- **Toggle** auto-join on/off
- **Set polling interval** (5–120 seconds, default 30s)
- **View join history**
- **Reset** to watch for the next session

## Notes

- You must be **logged into iClicker** in Chrome for this to work
- Keep at least one iClicker tab open — the extension monitors those tabs
- After joining a session, click **Reset** in the popup to prepare for the next class
