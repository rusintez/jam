export function waitForImages(
  images: HTMLImageElement[],
  timeout = 1_500,
): Promise<void[]> {
  return Promise.all(
    images.map(
      image =>
        new Promise<void>(resolve => {
          if (image.complete) {
            resolve();
            return;
          }
          let timer = 0;
          const done = () => {
            image.removeEventListener("load", done);
            image.removeEventListener("error", done);
            window.clearTimeout(timer);
            resolve();
          };
          image.addEventListener("load", done, { once: true });
          image.addEventListener("error", done, { once: true });
          timer = window.setTimeout(done, timeout);
        }),
    ),
  );
}
