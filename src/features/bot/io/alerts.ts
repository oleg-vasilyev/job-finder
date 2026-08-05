import { createLogger } from "#shared/logging/logger.ts";
import { sendTelegram } from "#shared/telegram/telegram-client.ts";
import { copy } from "#bot/copy.en.ts";
import { isOutage, isRepeat, isTransient, outageMinutes } from "#bot/domain/alert-policy.ts";


const log = createLogger("alert");

export interface Alerts {
  alert(key: string, text: string, now?: number): Promise<void>;
  noteSuccess(name: string): void;
  noteFailure(name: string, error: Error, now?: number): Promise<void>;
}

export function createAlerts(): Alerts {
  const lastSentAt = new Map<string, number>();
  const failingSince = new Map<string, number>();

  // Never throws: an alert failing to send must not take down the loop it is
  // reporting on.
  const alert = async (key: string, text: string, now = Date.now()): Promise<void> => {
    if (isRepeat(lastSentAt.get(key), now)) {
      return;
    }

    lastSentAt.set(key, now);
    try {
      await sendTelegram(text);
      log.warn(`alerted: ${key}`);
    } catch (e) {
      log.error(`could not deliver alert ${key} — ${(e as Error).message}`);
    }
  };

  return {
    alert,

    noteSuccess(name: string): void {
      failingSince.delete(name);
      lastSentAt.delete(checkKey(name));
    },

    // Whether a failed check is worth interrupting the user for: a setup
    // problem is, a network outage is only once it has lasted.
    async noteFailure(name: string, error: Error, now = Date.now()): Promise<void> {
      if (!isTransient(error)) {
        await alert(checkKey(name), copy.checkNeedsYou(name, error.message), now);

        return;
      }

      const since = failingSince.get(name) ?? now;
      failingSince.set(name, since);

      if (isOutage(since, now)) {
        const minutes = String(outageMinutes(since, now));
        await alert(checkKey(name), copy.checkOutage(name, minutes, error.message), now);
      }
    },
  };
}

const checkKey = (name: string): string => `check:${name}`;
