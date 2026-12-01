import type { LetterDraft } from "../prototype/model";
import { createEncryptedStore } from "../../shared/storage/encryptedStore";
export interface EncryptedVolunteerDraft {
  region: string;
  mailbox?: string;
  collectedAt: string;
  letters: LetterDraft[];
}
// Preserve the existing database, stores, key and record IDs for installed browsers.
export const volunteerDraftStore =
  createEncryptedStore<EncryptedVolunteerDraft>(
    "ongi-volunteer-draft-v1",
    "draft-aes-gcm-key",
    "current-unsent-batch",
  );
export const saveEncryptedDraft = (draft: EncryptedVolunteerDraft) =>
  volunteerDraftStore.write(draft);
export const loadEncryptedDraft = () => volunteerDraftStore.read();
export const clearEncryptedDraft = () => volunteerDraftStore.write(null);
