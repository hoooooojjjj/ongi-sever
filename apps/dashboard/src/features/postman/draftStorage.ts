import type { Page } from "../prototype/model";
import { createEncryptedStore } from "../../shared/storage/encryptedStore";
export type EncryptedReplyDraftMap = Record<string, Page[]>;
export const postmanDraftStore = createEncryptedStore<EncryptedReplyDraftMap>(
  "ongi-postman-draft-v1",
  "reply-draft-aes-gcm-key",
  "unsent-reply-drafts",
);
export const saveEncryptedReplyDrafts = (drafts: EncryptedReplyDraftMap) =>
  postmanDraftStore.write(drafts);
export const loadEncryptedReplyDrafts = () => postmanDraftStore.read();
export const clearEncryptedReplyDrafts = () => postmanDraftStore.write(null);
