import {
  isPublisherToken,
  type PluginSettingsStore,
} from "../settings/PluginSettings";
import { read } from "./CiderHost";

const PROMPT_MESSAGE =
  "Paste the KLyric bridge token. Run `klyric-bridge token show` in a terminal to see it.";

/**
 * Asks once for the missing bridge token through Cider's own dialog. Hosts
 * without that dialog, and a dismissed prompt, leave the settings unchanged.
 */
export async function requestPublisherToken(
  root: unknown,
  store: PluginSettingsStore,
): Promise<void> {
  const settings = store.load();
  if (!settings.enabled || settings.publisherToken !== "") return;
  const dialog = read(read(root, "__PLUGINSYS__"), "Dialog");
  const createPrompt = read(dialog, "createPrompt");
  if (typeof createPrompt !== "function") return;
  try {
    const answer: unknown = await createPrompt.call(
      dialog,
      PROMPT_MESSAGE,
      "Connect KLyric",
    );
    const publisherToken = typeof answer === "string" ? answer.trim() : "";
    if (isPublisherToken(publisherToken))
      store.save({ ...settings, publisherToken });
  } catch {
    // The plugin still observes playback and reports the missing token.
  }
}
