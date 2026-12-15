export type ITouchState = {
  panMode: boolean;
  lastTap: { id: string; time: number } | null;
};

export const createTouchState = (): ITouchState => ({
  panMode: false,
  lastTap: null,
});
