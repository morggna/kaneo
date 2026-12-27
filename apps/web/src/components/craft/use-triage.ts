import { useEffect, useRef, useState } from "react";
import { triageIdeas, type Item, type Triage } from "@/fetchers/craft";
import { proposalError } from "./proposal";

const BATCH_SIZE = 6;
const CONCURRENCY = 2;
type Batch = { number: number; ids: string[] };
type Failure = Batch & { error: ReturnType<typeof proposalError> };

export function useTriage(
  workspaceId: string,
  ideas: Item[],
  language: string,
) {
  const [locale] = useState(language);
  const [batches] = useState(() =>
    Array.from(
      { length: Math.ceil(ideas.length / BATCH_SIZE) },
      (_, index) => ({
        number: index + 1,
        ids: ideas
          .slice(index * BATCH_SIZE, (index + 1) * BATCH_SIZE)
          .map((i) => i.id),
      }),
    ),
  );
  const [jobs, setJobs] = useState<Batch[]>(batches);
  const [active, setActive] = useState<number[]>([]);
  const [completed, setCompleted] = useState<(Batch & Triage)[]>([]);
  const [failed, setFailed] = useState<Failure[]>([]);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!jobs.length) return;
    const run = new AbortController();
    controller.current = run;
    const queue = [...jobs];
    async function worker() {
      while (!run.signal.aborted) {
        const batch = queue.shift();
        if (!batch) return;
        const { number, ids } = batch;
        setActive((prev) => [...prev, number]);
        try {
          const result = await triageIdeas(
            workspaceId,
            ids,
            locale,
            run.signal,
          );
          if (run.signal.aborted) return;
          setCompleted((prev) => [...prev, { number, ids, ...result }]);
          setFailed((prev) => prev.filter((f) => f.number !== number));
        } catch (error) {
          if (run.signal.aborted) return;
          setFailed((prev) => [
            ...prev.filter((f) => f.number !== number),
            { number, ids, error: proposalError(error) },
          ]);
        }
        setActive((prev) => prev.filter((n) => n !== number));
      }
    }
    // Defer dispatch until after StrictMode's mount/cleanup probe.
    queueMicrotask(() => {
      void Promise.all(Array.from({ length: CONCURRENCY }, worker)).then(() => {
        if (!run.signal.aborted) setJobs([]);
      });
    });
    return () => run.abort();
  }, [jobs, workspaceId, locale]);
  function stop() {
    controller.current?.abort();
    setJobs([]);
    setActive([]);
  }
  return {
    completed,
    failed,
    active,
    total: batches.length,
    running: jobs.length > 0,
    stop,
    retry: () => setJobs(failed),
  };
}
