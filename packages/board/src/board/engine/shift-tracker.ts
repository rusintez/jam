export const createShiftTracker = () => {
  let held = false;
  const track = (event: KeyboardEvent | PointerEvent) => {
    held = event.shiftKey;
  };
  const clear = () => {
    held = false;
  };
  window.addEventListener("keydown", track);
  window.addEventListener("keyup", track);
  window.addEventListener("pointerdown", track, true);
  window.addEventListener("blur", clear);
  return {
    isHeld: () => held,
    destroy: () => {
      window.removeEventListener("keydown", track);
      window.removeEventListener("keyup", track);
      window.removeEventListener("pointerdown", track, true);
      window.removeEventListener("blur", clear);
    },
  };
};
