import { createId } from "../../shared/id";
import { apiUrl } from "../../shared/api/url";
import type { MvpEnvelope } from "@ongi/contracts";
import type { PrototypeDataService } from "./service";
import type { DemoState, Page } from "./model";
import { availableLetters } from "./model";
import { newIntake } from "./model";
export let latestMvp: MvpEnvelope | undefined;
const base = "/v1/dashboard/mvp";
const ACTIVE_POLL_MS = 3000;
const IDLE_POLL_MS = 15000;
export function nextPollMs(state: DemoState): number {
  const busy = (p?: { ocrStatus?: string; aiStatus?: string }) =>
    p?.ocrStatus === "pending" ||
    p?.ocrStatus === "processing" ||
    p?.aiStatus === "pending" ||
    p?.aiStatus === "processing";
  return state.letters.some((l) => busy(l.processing)) ||
    state.replies.some((r) => busy(r.processing))
    ? ACTIVE_POLL_MS
    : IDLE_POLL_MS;
}
const empty = (): DemoState => ({
  version: 3,
  now: new Date().toISOString(),
  folders: [],
  letters: [],
  replies: [],
  meetings: [],
  imports: [],
  inbox: { folderIds: [], replyVersions: {} },
});
export async function mvpFetch(path: string, init?: RequestInit) {
  const response = await fetch(apiUrl(base + path), {
    ...init,
    headers: { Accept: "application/json", ...init?.headers },
    credentials: "same-origin",
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error ?? "MVP_SERVER_UNAVAILABLE");
  return body;
}
/** HTTP/cache adapter; never substitutes mock data on failures. */
export function createApiPrototypeService(): PrototypeDataService {
  let state = empty(),
    versions: Record<string, number> = {},
    error = "",
    timer: ReturnType<typeof setTimeout> | undefined,
    scheduledMs: number | undefined,
    users = 0,
    inflight: Promise<void> | undefined,
    refreshSeq = 0,
    appliedSeq = 0;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((fn) => fn());
  async function refresh(force = false) {
    if (!force && inflight) return inflight;
    const seq = ++refreshSeq;
    const run = (async () => {
      try {
        const envelope = (await mvpFetch(
          "/snapshot?actor=staff",
        )) as MvpEnvelope;
        if (seq < appliedSeq) return;
        appliedSeq = seq;
        latestMvp = envelope;
        state = envelope.state as DemoState;
        versions = envelope.versions;
        error = "";
        emit();
        const desiredMs = nextPollMs(state);
        if (users > 0 && scheduledMs !== undefined && desiredMs < scheduledMs) {
          schedule();
        }
      } catch (e) {
        if (seq < appliedSeq) return;
        error = e instanceof Error ? e.message : "MVP_SERVER_UNAVAILABLE";
        emit();
        throw e;
      }
    })().finally(() => {
      if (inflight === run) inflight = undefined;
    });
    inflight = run;
    return run;
  }
  const schedule = () => {
    if (!users) return;
    if (timer) clearTimeout(timer);
    const delayMs = nextPollMs(state);
    scheduledMs = delayMs;
    timer = setTimeout(async () => {
      timer = undefined;
      scheduledMs = undefined;
      try {
        if (document.visibilityState !== "hidden") await refresh();
      } catch {
        /* error is observed */
      }
      schedule();
    }, delayMs);
  };
  async function command(
    name: string,
    args: unknown,
    actor = "staff",
    requestId: string = createId(),
  ) {
    try {
      const value = await mvpFetch("/commands/" + name, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actor, requestId, versions, args }),
      });
      await refresh(true);
      schedule();
      return value;
    } catch (e) {
      if (e instanceof Error && e.message.includes("CONFLICT"))
        await refresh(true).catch(() => {});
      throw e;
    }
  }
  const assetCache = new Map<string, { assetId: string }>();
  async function stableRequest(key: string) {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(key),
    );
    const b = new Uint8Array(digest).slice(0, 16);
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    const h = Array.from(b, (v) => v.toString(16).padStart(2, "0")).join("");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
  async function content(pages: Page[]) {
    // Temporary text source is explicitly marked and never passed through image OCR.
    if (pages.length === 1 && pages[0].src.startsWith("data:text/plain"))
      return {
        text: decodeURIComponent(
          pages[0].src.slice(pages[0].src.indexOf(",") + 1),
        ),
      };
    const assets = [];
    for (const page of pages) {
      if (assetCache.has(page.id)) {
        assets.push(assetCache.get(page.id)!);
        continue;
      }
      const blob = await (await fetch(page.src)).blob();
      const form = new FormData();
      form.append("file", blob, page.name);
      const uploaded = await mvpFetch("/assets", {
        method: "POST",
        headers: { "Idempotency-Key": page.id },
        body: form,
      });
      assetCache.set(page.id, uploaded);
      assets.push(uploaded);
    }
    return { pages: assets };
  }
  const disabled = async () => {
    throw new Error("MVP_DEMO_ACTION_DISABLED_USE_CLI");
  };
  const observe = () => {
    void refresh().catch(() => {});
  };
  return {
    getSnapshot: () => state,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    getNewIntake: () => newIntake(state),
    recovery: { getError: () => error, getWarning: () => error, refresh },
    processing: {
      getStatus: (target, id) =>
        (target === "letter" ? state.letters : state.replies).find(
          (x) => x.id === id,
        )?.processing,
      subscribeStatus: (_target, _id, fn) => {
        listeners.add(fn);
        return () => {
          listeners.delete(fn);
        };
      },
      getError: () => error,
      subscribeErrors: (fn) => {
        listeners.add(fn);
        return () => {
          listeners.delete(fn);
        };
      },
      start: () => {
        if (++users === 1) {
          schedule();
          document.addEventListener("visibilitychange", observe);
        }
        return () => {
          users--;
          if (!users) {
            if (timer) clearTimeout(timer);
            timer = undefined;
            scheduledMs = undefined;
            document.removeEventListener("visibilitychange", observe);
          }
        };
      },
      resume: observe,
      retry: (input) => command("retry", input),
    },
    demo: {
      importLetters: disabled,
      importReplies: disabled,
      advanceTime: disabled,
      reset: disabled,
    },
    async uploadBatch(input) {
      const letters = [];
      for (const letter of input.letters)
        letters.push({ content: await content(letter.pages) });
      return command(
        "intake",
        {
          region: input.region,
          collectedAt: new Date(input.collectedAt).toISOString(),
          volunteer: input.volunteer,
          letters,
        },
        "volunteer",
        await stableRequest(JSON.stringify(input)),
      );
    },
    listFolders: async () => {
      await refresh();
      return state.folders;
    },
    loadNewLetters: async () => {
      await refresh();
      const folders = newIntake(state).folders;
      return {
        folders,
        letters: state.letters.filter((l) =>
          folders.some((f) => f.id === l.folderId),
        ),
        receipt: {
          folders: folders.map((f) => ({ id: f.id, receivedAt: f.receivedAt })),
          replies: [],
        },
      };
    },
    getLetter: async (id) => {
      await refresh();
      return state.letters.find((l) => l.id === id);
    },
    getProcessingStatus: (target, id) =>
      (target === "letter" ? state.letters : state.replies).find(
        (x) => x.id === id,
      )?.processing,
    classify: (input) => {
      const args = input;
      return command("classify", {
        ...args,
        category: args.category ?? "기타",
        memo: args.memo ?? "",
        riskSignal: args.riskSignal ?? "",
      });
    },
    updateHeld: (input) => command("updateHeld", input),
    resumeReview: (id) => command("resumeReview", { id }),
    restoreDiscarded: (id) => command("restoreDiscarded", { id }),
    requestDetailedReview: (input) => command("requestDetailedReview", input),
    listAvailableLetters: async (account) => {
      await refresh();
      return availableLetters(state, account);
    },
    requestLetter: (input) => command("claim", input, input.postmanId),
    openLetter: (input) => command("openLetter", input, input.postmanId),
    releaseLetter: (input) => command("release", input, input.postmanId),
    submitReply: async (input) =>
      command(
        "submitReply",
        {
          id: input.id,
          postmanId: input.postmanId,
          guidelines: input.guidelines,
          content: await content(input.pages),
        },
        input.postmanId,
        await stableRequest(JSON.stringify(input)),
      ),
    loadNewReplies: async () => {
      await refresh();
      const replies = newIntake(state).replies;
      return {
        replies,
        receipt: {
          folders: [],
          replies: replies.map((r) => ({ id: r.id, version: r.version })),
        },
      };
    },
    acknowledgeIntake: (input) => command("acknowledgeIntake", input),
    reviewReply: (input) => {
      const args = input;
      return command("review", args);
    },
    startMeeting: () => command("startMeeting", {}),
    saveMeetingDecision: (input) => command("saveMeeting", input),
    finishMeeting: () => command("finishMeeting", {}),
    recordMeetingDecision: (input) => command("recordMeeting", input),
  };
}
