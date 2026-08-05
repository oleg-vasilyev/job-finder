import { createAlerts } from "#bot/io/warnings/alerts.ts";
import { createCallbackActions } from "#bot/io/chat/callbacks.ts";
import { registerCommands } from "#bot/io/chat/commands.ts";
import { createDispatcher } from "#bot/io/chat/dispatch.ts";
import { reportFatalErrors } from "#bot/io/warnings/fatal.ts";
import { createPendingCancel } from "#bot/io/chat/pending-cancel.ts";
import { createPipelineRunner } from "#bot/io/pipeline-run.ts";
import { createScheduler, type Scheduler } from "#bot/io/scheduler.ts";


export interface Bot {
  start(): Promise<Scheduler>;
}

export function createBot(): Bot {
  const alerts = createAlerts();
  const pendingCancel = createPendingCancel();
  const pipeline = createPipelineRunner(alerts);
  const dispatcher = createDispatcher(pendingCancel, createCallbackActions(pendingCancel));

  return {
    async start(): Promise<Scheduler> {
      reportFatalErrors(alerts);
      await registerCommands();

      return createScheduler({ alerts, dispatcher, pipeline });
    },
  };
}
