import { googleJson, googleUrl, type IGoogleApiOptions } from "../http";
import { orDefault } from "../values";

const SHEETS_ORIGIN = "https://sheets.googleapis.com";

type ISheetProperties = {
  sheetId?: number;
  title?: string;
  index?: number;
  sheetType?: string;
  gridProperties?: { rowCount?: number; columnCount?: number };
};

type ISpreadsheet = {
  spreadsheetId?: string;
  spreadsheetUrl?: string;
  properties?: { title?: string; locale?: string; timeZone?: string };
  sheets?: Array<{ properties?: ISheetProperties }>;
};

type IValueRange = {
  range?: string;
  majorDimension?: string;
  values?: unknown[][];
};

const spreadsheetUrl = (spreadsheetId: string) =>
  `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/edit`;

const spreadsheetPath = (spreadsheetId: string, suffix = "") =>
  `/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}${suffix}`;

const sheetView = (sheet: { properties?: ISheetProperties }) => {
  const props = orDefault(sheet.properties, {});
  const grid = orDefault(props.gridProperties, {});
  return {
    sheetId: orDefault(props.sheetId, null),
    title: orDefault(props.title, ""),
    index: orDefault(props.index, null),
    sheetType: orDefault(props.sheetType, null),
    rowCount: orDefault(grid.rowCount, null),
    columnCount: orDefault(grid.columnCount, null),
  };
};

const readSheetValues = async (
  options: IGoogleApiOptions,
  input: { spreadsheetId: string; range: string },
) => {
  const data = await googleJson<IValueRange>(
    options,
    "GET",
    googleUrl(
      SHEETS_ORIGIN,
      spreadsheetPath(
        input.spreadsheetId,
        `/values/${encodeURIComponent(input.range)}`,
      ),
    ),
  );
  return {
    spreadsheetId: input.spreadsheetId,
    range: orDefault(data?.range, input.range),
    majorDimension: orDefault(data?.majorDimension, "ROWS"),
    values: orDefault(data?.values, []),
    url: spreadsheetUrl(input.spreadsheetId),
  };
};

const readSheetMetadata = async (
  options: IGoogleApiOptions,
  spreadsheetId: string,
) => {
  const data = await googleJson<ISpreadsheet>(
    options,
    "GET",
    googleUrl(SHEETS_ORIGIN, spreadsheetPath(spreadsheetId), {
      includeGridData: false,
      fields:
        "spreadsheetId,spreadsheetUrl,properties(title,locale,timeZone),sheets(properties(sheetId,title,index,sheetType,gridProperties(rowCount,columnCount)))",
    }),
  );
  const props = orDefault(data?.properties, {});
  return {
    spreadsheetId: orDefault(data?.spreadsheetId, spreadsheetId),
    title: orDefault(props.title, ""),
    locale: orDefault(props.locale, null),
    timeZone: orDefault(props.timeZone, null),
    sheets: orDefault(data?.sheets, []).map(sheetView),
    url: orDefault(data?.spreadsheetUrl, spreadsheetUrl(spreadsheetId)),
  };
};

export const readGoogleSheet = async (
  options: IGoogleApiOptions,
  input: { spreadsheetId: string; range?: string },
) => {
  const range = input.range?.trim();
  if (range) {
    return readSheetValues(options, {
      spreadsheetId: input.spreadsheetId,
      range,
    });
  }
  return readSheetMetadata(options, input.spreadsheetId);
};

const cleanTitles = (titles?: string[]) =>
  orDefault(titles, [])
    .map(title => title.trim())
    .filter(Boolean);

export const createGoogleSheet = async (
  options: IGoogleApiOptions,
  input: { title: string; sheetTitles?: string[] },
) => {
  const titles = cleanTitles(input.sheetTitles);
  const body: Record<string, unknown> = { properties: { title: input.title } };
  if (titles.length > 0) {
    body.sheets = titles.map(title => ({ properties: { title } }));
  }
  const data = await googleJson<ISpreadsheet>(
    options,
    "POST",
    googleUrl(SHEETS_ORIGIN, "/v4/spreadsheets"),
    body,
  );
  const spreadsheetId = data?.spreadsheetId;
  if (!spreadsheetId) {
    throw new Error("Google Sheets did not return a spreadsheet id");
  }
  const props = orDefault(data?.properties, {});
  return {
    spreadsheetId,
    title: orDefault(props.title, input.title),
    sheets: orDefault(data?.sheets, []).map(sheetView),
    url: orDefault(data?.spreadsheetUrl, spreadsheetUrl(spreadsheetId)),
  };
};

const cleanValues = (rows: unknown[][]) =>
  rows.map(row => row.map(cell => (cell === null ? "" : cell)));

const rangePath = (spreadsheetId: string, range: string, suffix = "") =>
  spreadsheetPath(
    spreadsheetId,
    `/values/${encodeURIComponent(range)}${suffix}`,
  );

export const writeGoogleSheet = async (
  options: IGoogleApiOptions,
  input: {
    spreadsheetId: string;
    range: string;
    values: unknown[][];
    majorDimension?: string;
    valueInputOption?: string;
  },
) => {
  const data = await googleJson<IValueRange>(
    options,
    "PUT",
    googleUrl(SHEETS_ORIGIN, rangePath(input.spreadsheetId, input.range), {
      valueInputOption: input.valueInputOption ?? "USER_ENTERED",
    }),
    {
      range: input.range,
      majorDimension: input.majorDimension ?? "ROWS",
      values: cleanValues(input.values),
    },
  );
  return {
    spreadsheetId: input.spreadsheetId,
    range: data?.range ?? input.range,
    values: data?.values ?? [],
    url: spreadsheetUrl(input.spreadsheetId),
  };
};

export const appendGoogleSheet = async (
  options: IGoogleApiOptions,
  input: {
    spreadsheetId: string;
    range: string;
    values: unknown[][];
    majorDimension?: string;
    valueInputOption?: string;
  },
) => {
  const data = await googleJson<{
    spreadsheetId?: string;
    tableRange?: string;
    updates?: {
      updatedRange?: string;
      updatedRows?: number;
      updatedColumns?: number;
      updatedCells?: number;
    };
  }>(
    options,
    "POST",
    googleUrl(
      SHEETS_ORIGIN,
      rangePath(input.spreadsheetId, input.range, ":append"),
      {
        valueInputOption: input.valueInputOption ?? "USER_ENTERED",
        insertDataOption: "INSERT_ROWS",
      },
    ),
    {
      range: input.range,
      majorDimension: input.majorDimension ?? "ROWS",
      values: cleanValues(input.values),
    },
  );
  return {
    spreadsheetId: input.spreadsheetId,
    tableRange: data?.tableRange ?? null,
    updates: data?.updates ?? null,
    url: spreadsheetUrl(input.spreadsheetId),
  };
};

export const batchUpdateGoogleSheet = async (
  options: IGoogleApiOptions,
  input: { spreadsheetId: string; requests: Record<string, unknown>[] },
) => {
  const data = await googleJson<{ replies?: unknown[] }>(
    options,
    "POST",
    googleUrl(
      SHEETS_ORIGIN,
      spreadsheetPath(input.spreadsheetId, ":batchUpdate"),
    ),
    { requests: input.requests },
  );
  return {
    spreadsheetId: input.spreadsheetId,
    replies: data?.replies ?? [],
    url: spreadsheetUrl(input.spreadsheetId),
  };
};
