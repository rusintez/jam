export type IRecordedRequest = {
  url: string;
  method: string;
  headers: Headers;
  body: string;
};

const urlOf = (input: RequestInfo | URL) => {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
};

const bodyOf = (body: BodyInit | null | undefined) => {
  if (typeof body === "string") return body;
  if (body instanceof URLSearchParams) return body.toString();
  return "";
};

export const mockFetch = (
  handler: (request: IRecordedRequest) => Response | Promise<Response>,
) => {
  const calls: IRecordedRequest[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request: IRecordedRequest = {
      url: urlOf(input),
      method: init?.method ?? "GET",
      headers: new Headers(init?.headers),
      body: bodyOf(init?.body),
    };
    calls.push(request);
    return handler(request);
  }) as typeof fetch;
  return { fetchImpl, calls };
};

export const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

export const textResponse = (
  body: string,
  contentType = "text/plain",
  status = 200,
) =>
  new Response(body, {
    status,
    headers: { "content-type": contentType },
  });
