import {
  isPublisherToken,
  type PluginSettingsStore,
} from "../settings/PluginSettings";
import { read } from "./CiderHost";

const PROMPT_MESSAGE =
  "Paste the KLyric bridge token. Run `klyric-bridge token show` in a terminal to see it.";

/**
 * Asks for a missing or rejected bridge token through Cider's own dialog. Hosts
 * without that dialog, and a dismissed prompt, leave the settings unchanged.
 * Resolves to true when a new token was saved.
 */
export async function requestPublisherToken(
  root: unknown,
  store: PluginSettingsStore,
  rejected = false,
): Promise<boolean> {
  const settings = store.load();
  if (!settings.enabled) return false;
  if (settings.publisherToken !== "" && !rejected) return false;
  const dialog = read(read(root, "__PLUGINSYS__"), "Dialog");
  const createPrompt = read(dialog, "createPrompt");
  if (typeof createPrompt !== "function") return false;
  try {
    const answer: unknown = await createPrompt.call(
      dialog,
      PROMPT_MESSAGE,
      "Connect KLyric",
    );
    const publisherToken = typeof answer === "string" ? answer.trim() : "";
    if (
      !isPublisherToken(publisherToken) ||
      publisherToken === settings.publisherToken
    )
      return false;
    store.save({ ...settings, publisherToken });
    return true;
  } catch {
    // The plugin still observes playback and reports the missing token.
    return false;
  }
}
