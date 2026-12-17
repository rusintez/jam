export const SITE_PORTAL_PORT = 18080;
export const SITE_PORTAL_SERVICE = "shell-sites";
export const SITE_PORTAL_VERSION = 2;
export const SITE_PORTAL_VERSION_LINE = `# shell-portal-version: ${SITE_PORTAL_VERSION}`;

export const sitePortalScript = String.raw`${SITE_PORTAL_VERSION_LINE}
import asyncio
import json
import os

HOST = "0.0.0.0"
PORT = 18080
SECRET = os.environ.get("SHELL_PORTAL_SECRET", "")

def error_response(status, reason, body):
    payload = body.encode("utf-8")
    head = (
        "HTTP/1.1 " + str(status) + " " + reason + "\r\n"
        "Content-Type: text/plain; charset=utf-8\r\n"
        "Content-Length: " + str(len(payload)) + "\r\n"
        "Cache-Control: no-store\r\n"
        "Connection: close\r\n\r\n"
    )
    return head.encode("latin1") + payload

def parse_request(data):
    text = data.decode("latin1")
    lines = text.split("\r\n")
    request_line = lines[0]
    headers = []
    for line in lines[1:]:
        if not line:
            continue
        if ":" in line:
            key, value = line.split(":", 1)
            headers.append((key.strip(), value.strip()))
    return request_line, headers

def header_value(headers, name):
    target = name.lower()
    for key, value in headers:
        if key.lower() == target:
            return value
    return None

def sanitize_cookie(value):
    kept = []
    for part in value.split(";"):
        item = part.strip()
        if not item or "=" not in item:
            continue
        name = item.split("=", 1)[0].strip().lower()
        if name.startswith("shell_"):
            continue
        kept.append(item)
    return "; ".join(kept)

def rewrite_headers(headers, upgrade):
    forwarded_host = (
        header_value(headers, "x-shell-external-host")
        or header_value(headers, "x-forwarded-host")
        or header_value(headers, "host")
        or ""
    )
    forwarded_proto = (
        header_value(headers, "x-shell-external-proto")
        or header_value(headers, "x-forwarded-proto")
        or "http"
    )
    out = []
    has_host = False
    for key, value in headers:
        lower = key.lower()
        if lower in (
            "x-shell-target-port",
            "x-shell-portal-secret",
            "x-shell-external-host",
            "x-shell-external-proto",
            "x-forwarded-host",
            "x-forwarded-proto",
        ):
            continue
        if lower == "cookie":
            cleaned = sanitize_cookie(value)
            if cleaned:
                out.append((key, cleaned))
            continue
        if lower == "host":
            out.append((key, forwarded_host or value))
            has_host = True
            continue
        if lower == "connection" and not upgrade:
            continue
        out.append((key, value))
    if not has_host and forwarded_host:
        out.insert(0, ("Host", forwarded_host))
    if forwarded_host:
        out.append(("X-Forwarded-Host", forwarded_host))
    if forwarded_proto:
        out.append(("X-Forwarded-Proto", forwarded_proto))
    if not upgrade:
        out.append(("Connection", "close"))
    return out

async def pipe(reader, writer):
    try:
        while True:
            chunk = await reader.read(65536)
            if not chunk:
                break
            writer.write(chunk)
            await writer.drain()
    except Exception:
        pass

async def handle_client(reader, writer):
    try:
        head = await reader.readuntil(b"\r\n\r\n")
    except Exception:
        writer.close()
        return
    try:
        request_line, headers = parse_request(head)
        parts = request_line.split(" ", 2)
        target = parts[1]
    except Exception:
        writer.write(error_response(400, "Bad Request", "Bad request"))
        await writer.drain()
        writer.close()
        return
    path = target.split("?", 1)[0]
    if path == "/__shell_portal/health":
        body = json.dumps({"ok": True}).encode("utf-8")
        writer.write(b"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: " + str(len(body)).encode() + b"\r\nConnection: close\r\n\r\n" + body)
        await writer.drain()
        writer.close()
        return
    provided = header_value(headers, "x-shell-portal-secret") or ""
    if not SECRET or provided != SECRET:
        writer.write(error_response(403, "Forbidden", "Forbidden"))
        await writer.drain()
        writer.close()
        return
    raw_port = header_value(headers, "x-shell-target-port") or ""
    try:
        port = int(raw_port)
    except Exception:
        port = 0
    if port < 1024 or port > 65535 or port == PORT:
        writer.write(error_response(400, "Bad Request", "Invalid target port"))
        await writer.drain()
        writer.close()
        return
    try:
        up_reader, up_writer = await asyncio.open_connection("127.0.0.1", port, limit=262144)
    except Exception:
        writer.write(error_response(502, "Bad Gateway", "Target port is not reachable"))
        await writer.drain()
        writer.close()
        return
    upgrade = (header_value(headers, "upgrade") or "").lower() == "websocket"
    out_headers = rewrite_headers(headers, upgrade)
    head_out = request_line + "\r\n" + "".join(k + ": " + v + "\r\n" for k, v in out_headers) + "\r\n"
    up_writer.write(head_out.encode("latin1"))
    try:
        await up_writer.drain()
    except Exception:
        up_writer.close()
        writer.close()
        return
    to_client = asyncio.create_task(pipe(up_reader, writer))
    to_upstream = asyncio.create_task(pipe(reader, up_writer))
    done, pending = await asyncio.wait({to_client, to_upstream}, return_when=asyncio.FIRST_COMPLETED)
    if to_upstream in done and to_client not in done:
        try:
            up_writer.write_eof()
        except Exception:
            pass
        await to_client
    else:
        for task in pending:
            task.cancel()
    try:
        up_writer.close()
    except Exception:
        pass
    try:
        writer.close()
    except Exception:
        pass

async def main():
    server = await asyncio.start_server(handle_client, HOST, PORT, limit=262144)
    async with server:
        await server.serve_forever()

if __name__ == "__main__":
    asyncio.run(main())
`;
