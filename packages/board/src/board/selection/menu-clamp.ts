export const clampToolbarToViewport = (
  toolbar: HTMLDivElement,
  zoom: number,
) => {
  toolbar.style.left = "50%";
  toolbar.style.width = "";
  const margin = 8;
  const width = document.documentElement.clientWidth;
  const available = width - margin * 2;
  let rect = toolbar.getBoundingClientRect();
  if (rect.width > available) {
    toolbar.style.width = `${available}px`;
    rect = toolbar.getBoundingClientRect();
  }
  const overflowRight = rect.right - (width - margin);
  const overflowLeft = margin - rect.left;
  const shift =
    overflowRight > 0 ? overflowRight : overflowLeft > 0 ? -overflowLeft : 0;
  if (!shift) return;
  const safeZoom = zoom || 1;
  toolbar.style.left = `calc(50% + ${-shift / safeZoom}px)`;
};

export const clampColorMenuToViewport = (menu: HTMLDivElement) => {
  menu.style.transform = "";
  menu.style.maxHeight = "";
  const margin = 8;
  const width = document.documentElement.clientWidth;
  const height = document.documentElement.clientHeight;
  const rect = menu.getBoundingClientRect();
  const overflowRight = rect.right - (width - margin);
  const overflowLeft = margin - rect.left;
  const shift =
    overflowRight > 0 ? -overflowRight : overflowLeft > 0 ? overflowLeft : 0;
  if (shift) menu.style.transform = `translateX(${shift}px)`;
  const available = height - margin - rect.top;
  if (rect.height > available) {
    menu.style.maxHeight = `${Math.max(160, available)}px`;
  }
};
