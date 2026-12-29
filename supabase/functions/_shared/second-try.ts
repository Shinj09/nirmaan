// Asks the AI a second time when the first answer is slow or fails, and takes the first good answer. Never more than two calls.

/** Why an attempt gave no answer. "again" is false when asking once more cannot help, such as a wrong key or a used-up limit. */
export class NoAnswer extends Error {
  status: number;
  again: boolean;
  constructor(reason: string, status = 0, again = true) {
    super(reason);
    this.status = status;
    this.again = again;
  }
}

type Options = {
  slowAfter?: number; // ask again when there is no answer after this many milliseconds
  pause?: number; // wait this long before asking again after a failure
  limit?: number; // give up after this many milliseconds in all
  onFail?: (reason: string, attempt: number) => void;
};

export function firstGood<T>(ask: (signal: AbortSignal) => Promise<T>, { slowAfter = 2500, pause = 300, limit = 20000, onFail }: Options = {}): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = new AbortController();
    let calls = 0, open = 0, done = false;
    let next: ReturnType<typeof setTimeout> | undefined;
    const finish = (end: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(next);
      clearTimeout(last);
      end();
      stop.abort(); // the slower call is no longer needed
    };
    const start = () => {
      clearTimeout(next);
      const attempt = ++calls;
      open++;
      if (attempt === 1) next = setTimeout(start, slowAfter);
      // The extra then() also turns a direct throw into a failed attempt.
      Promise.resolve().then(() => ask(stop.signal)).then((answer) => finish(() => resolve(answer)), (err) => {
        if (done) return;
        open--;
        onFail?.(err instanceof NoAnswer ? err.message : err?.name ?? "error", attempt);
        if (open > 0) return; // the other call may still answer
        if (calls < 2 && (!(err instanceof NoAnswer) || err.again)) {
          clearTimeout(next);
          next = setTimeout(start, pause);
        } else finish(() => reject(err));
      });
    };
    const last = setTimeout(() => {
      onFail?.("no answer in time", calls);
      finish(() => reject(new NoAnswer("no answer in time")));
    }, limit);
    start();
  });
}
