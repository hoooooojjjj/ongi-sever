import type { Folder, Letter, Reply } from "../prototype/model";
import { meetingIndex } from "../meetings/meetingIndex";

/** Staff display index; commands and routes continue to use the stored reply ID. */
export function replyIndex(reply: Reply, letter?: Letter, folder?: Folder) {
  if (!letter) return { title: reply.id, code: reply.id, synthetic: false };
  if (letter.displayIndex?.title && letter.displayIndex?.replyCode) {
    return {
      title: letter.displayIndex.title,
      code: letter.displayIndex.replyCode,
      synthetic: false,
    };
  }
  const source = meetingIndex(letter, folder);
  return {
    title: source.title,
    code: `R-${source.code.slice(2)}`,
    synthetic: source.synthetic,
  };
}
