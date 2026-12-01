import { readJson } from '../tests/fixtures/joint-context.ts';
export function makeHelper(host: {request: (route: string)=>Promise<Response>}, route: string) {
  let retiringHistoryConflicts = 0;
  const idle = async (requestId: string, retiringAfterConfigurationChange = false) => {
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      const response = await host.request(route);
      // Configuration retirement removes the live resource before its original
      // driver finishes appending the terminal native record. A guarded history
      // read can reject that concurrent append; it is not an idle observation.
      // Only this known retirement phase may wait for that exact rejection.
      if (retiringAfterConfigurationChange && response.status === 409 &&
        (await response.clone().json()).code === 'session_history_unavailable') {
        retiringHistoryConflicts++;
        await new Promise(resolve => setTimeout(resolve, 20));
        continue;
      }
      const view = await readJson(response);
      if (view.task.lastRun?.id === requestId && view.task.lastRun.status !== 'running' && view.snapshot.status === 'idle') return view;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    throw Error('project declaration run did not settle');
  };
return { idle, conflicts: () => retiringHistoryConflicts };
}
