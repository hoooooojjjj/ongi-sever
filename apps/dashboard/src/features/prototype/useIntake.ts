import { useState } from "react";
import { usePrototype, useTask } from "./PrototypeContext";
import type { Folder, Reply } from "./model";
export function useIntake(target: "letter" | "reply") {
  const { data } = usePrototype();
  const task = useTask();
  const [folders, setFolders] = useState<Folder[]>([]);
  const [replies, setReplies] = useState<Reply[]>([]);
  const fresh = data.getNewIntake();
  async function load() {
    await task.run(async () => {
      if (target === "letter") {
        const result = await data.loadNewLetters();
        await data.acknowledgeIntake(result.receipt);
        setFolders(result.folders);
        setReplies([]);
      } else {
        const result = await data.loadNewReplies();
        await data.acknowledgeIntake(result.receipt);
        setReplies(result.replies);
        setFolders([]);
      }
    }, "공통 시연 저장소를 조회했습니다.");
  }
  return {
    ...task,
    load,
    folders,
    replies,
    unseen: target === "letter" ? fresh.folders.length : fresh.replies.length,
  };
}
