class TestPointerEvent extends MouseEvent {
  pointerId = 1;
  pointerType = "mouse";
  isPrimary = true;
  width = 1;
  height = 1;
  pressure = 0.5;
}

if (!("PointerEvent" in window)) {
  Object.defineProperty(window, "PointerEvent", {
    configurable: true,
    value: TestPointerEvent,
  });
}

document.elementFromPoint = () => null;
Element.prototype.scrollIntoView = () => undefined;
document.execCommand = () => true;
HTMLAnchorElement.prototype.click = () => undefined;
URL.createObjectURL = () => "blob:test";
URL.revokeObjectURL = () => undefined;

if (typeof performance.getEntriesByType !== "function") {
  Object.defineProperty(performance, "getEntriesByType", {
    configurable: true,
    value: () => [],
  });
}
