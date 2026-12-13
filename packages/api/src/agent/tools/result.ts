export type IToolResult = {
  output: { type: "text"; text: string }[];
  isError?: boolean;
};

export const jsonResult = (value: unknown): IToolResult => ({
  output: [{ type: "text", text: JSON.stringify(value) }],
});

export const missingBoardResult = (): IToolResult => ({
  output: [{ type: "text", text: "Board snapshot is unavailable." }],
  isError: true,
});
