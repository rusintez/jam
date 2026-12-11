export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(
      () => reject(new Error("Request timed out")),
      ms,
    );
    promise.then(
      value => {
        window.clearTimeout(timer);
        resolve(value);
      },
      reason => {
        window.clearTimeout(timer);
        reject(reason);
      },
    );
  });
}
