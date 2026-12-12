export type IEventRow = {
  seq: number;
  kind: string;
  data: string;
  created_at: number;
};

export function withLatestRun(rows: IEventRow[], latestRun?: IEventRow) {
  if (!latestRun || rows.some(row => row.seq === latestRun.seq)) return rows;
  return [latestRun, ...rows].toSorted((a, b) => a.seq - b.seq);
}
