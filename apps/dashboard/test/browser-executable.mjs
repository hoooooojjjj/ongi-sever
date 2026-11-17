import { existsSync } from "node:fs";
export const chromeExecutable =
  process.env.CHROME_PATH ??
  (process.platform === "darwin"
    ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    : process.platform === "win32"
      ? "C:/Program Files/Google/Chrome/Application/chrome.exe"
      : [
          "/usr/bin/google-chrome",
          "/usr/bin/chromium",
          "/usr/bin/chromium-browser",
        ].find(existsSync));
if (!chromeExecutable || !existsSync(chromeExecutable))
  throw new Error("테스트용 Chrome 경로를 CHROME_PATH로 지정하세요.");
