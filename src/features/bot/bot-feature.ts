import { createAlerts } from "#bot/io/alerts.ts";
import { createCallbackActions } from "#bot/io/callbacks.ts";
import { registerCommands } from "#bot/io/commands.ts";
import { createDispatcher } from "#bot/io/dispatch.ts";
import { reportFatalErrors } from "#bot/io/fatal.ts";
import { createPendingCancel } from "#bot/io/pending-cancel.ts";
import { createPipelineRunner } from "#bot/io/pipeline-run.ts";
import { createScheduler, type Scheduler } from "#bot/io/scheduler.ts";


export interface Bot {
  start(): Promise<Scheduler>;
}

// The feature's composition root: the four pieces that hold state are built
// here, once, and handed to whoever needs them. Nothing below this file
// constructs another.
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
