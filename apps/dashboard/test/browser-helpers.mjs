// Browser verification uses Chrome DevTools Protocol; no runtime dependency.
import { writeFile } from "node:fs/promises";
export async function connectBrowser(port = 9227, targetId) {
  const targets = await fetch(`http://127.0.0.1:${port}/json`).then((r) =>
    r.json(),
  );
  const target = targets.find(
    (t) => t.type === "page" && (!targetId || t.id === targetId),
  );
  if (!target)
    throw new Error(
      "Start an isolated headless Chrome with remote debugging first.",
    );
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let serial = 0;
  const pending = new Map();
  const errors = [];
  const requests = [];
  socket.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) {
      const p = pending.get(m.id);
      if (p) {
        pending.delete(m.id);
        clearTimeout(p.timer);
        m.error
          ? p.reject(new Error(JSON.stringify(m.error)))
          : p.resolve(m.result);
      }
    } else if (m.method === "Runtime.exceptionThrown")
      errors.push(
        m.params.exceptionDetails.text +
          ": " +
          (m.params.exceptionDetails.exception?.description ?? ""),
      );
    else if (
      m.method === "Runtime.consoleAPICalled" &&
      m.params.type === "error"
    )
      errors.push(
        m.params.args.map((a) => a.value ?? a.description ?? "").join(" "),
      );
    else if (m.method === "Network.requestWillBeSent")
      requests.push(m.params.request.url);
  };
  const call = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++serial;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP timeout: ${method}`));
      }, 15000);
      pending.set(id, { resolve, reject, timer });
      socket.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const r = await call("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails)
      throw new Error(
        r.exceptionDetails.exception?.description ?? r.exceptionDetails.text,
      );
    return r.result.value;
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const click = async (text) => {
    await call("Page.bringToFront");
    await waitFor(
      `(()=>{const dialogs=[...document.querySelectorAll('dialog[open]')];const root=dialogs.at(-1)||document;return [...root.querySelectorAll('button,a,summary')].some(b=>b.getClientRects().length&&!b.disabled&&b.textContent.trim()===${JSON.stringify(text)});})()`,
    );
    await evaluate(
      `(()=>{const all=[...document.querySelectorAll('dialog[open]')];const root=all.at(-1)||document;const b=[...root.querySelectorAll('button,a,summary')].find(b=>b.getClientRects().length&&b.textContent.trim()===${JSON.stringify(text)});if(!b||b.disabled)throw new Error('Missing/enabled button: '+${JSON.stringify(text)});b.click();})()`,
    );
    await sleep(500);
  };
  const input = async (selector, value) => {
    await call("Page.bringToFront");
    await evaluate(
      `(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)throw new Error('Missing '+${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(e instanceof HTMLSelectElement?HTMLSelectElement.prototype:e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()`,
    );
    await sleep(100);
  };
  const openDemoTools = async () => {
    if (!(await evaluate("document.querySelector('.demo-tools').open")))
      await click("시연 도구");
  };
  const openAdvancedFilters = async () => {
    await evaluate("document.querySelector('.advanced-filters').open=true");
    await sleep(100);
  };
  const screenshot = async (path) => {
    await call("Page.bringToFront");
    await sleep(150);
    const r = await call("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    await writeFile(path, Buffer.from(r.data, "base64"));
  };
  const waitFor = async (expression, timeout = 25000) => {
    const until = Date.now() + timeout;
    while (Date.now() < until) {
      if (await evaluate(expression)) {
        await sleep(100);
        return;
      }
      await sleep(100);
    }
    throw new Error(`Timed out: ${expression}`);
  };
  // A reused isolated tab can contain exceptions from an earlier dev reload.
  // Clear CDP's historical entries before collecting this run's events.
  await call("Runtime.discardConsoleEntries");
  await call("Runtime.enable");
  await call("Page.enable");
  await call("Network.enable");
  return {
    call,
    evaluate,
    click,
    input,
    openDemoTools,
    openAdvancedFilters,
    sleep,
    screenshot,
    waitFor,
    errors,
    requests,
    close: () => socket.close(),
  };
}
