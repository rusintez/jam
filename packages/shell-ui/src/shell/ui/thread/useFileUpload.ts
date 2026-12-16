import * as React from "react";
import type { IShellTransport } from "../../transport/types";

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export const useFileUpload = (
  transport: IShellTransport | undefined,
  threadId: string | undefined,
) => {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const upload = React.useCallback(
    async (file: File) => {
      if (!transport?.uploadFile || !threadId || busy) return;
      if (file.size > MAX_UPLOAD_BYTES) {
        setError("File exceeds the 15 MB limit");
        return;
      }
      setBusy(true);
      setError("");
      try {
        await transport.uploadFile(threadId, file);
      } catch (nextError) {
        setError(
          nextError instanceof Error ? nextError.message : "Upload failed",
        );
      } finally {
        setBusy(false);
      }
    },
    [busy, threadId, transport],
  );
  return { busy, error, upload };
};
