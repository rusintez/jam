export function createLatestGate() {
  let current = 0;
  return {
    start() {
      current += 1;
      return current;
    },
    isCurrent(token: number) {
      return token === current;
    },
  };
}
