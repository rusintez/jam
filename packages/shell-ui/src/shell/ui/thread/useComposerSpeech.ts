import * as React from "react";
import type { ISpeechConfig } from "@uikit/shell-api/contracts";
import type { IShellTransport } from "../../transport/types";
import {
  DEFAULT_SPEECH_LANGUAGE,
  parseSpeechLanguage,
  readSpeechLanguage,
  speechProviderReady,
  writeSpeechLanguage,
  type SpeechLanguage,
} from "../../engine/speech";

const readStoredSpeechLanguage = (): SpeechLanguage => {
  try {
    return readSpeechLanguage(globalThis.localStorage);
  } catch {
    return DEFAULT_SPEECH_LANGUAGE;
  }
};

const useSpeechConfig = (transport?: IShellTransport) => {
  const [config, setConfig] = React.useState<ISpeechConfig | null>(null);
  const load = transport?.getSpeechConfig;
  React.useEffect(() => {
    if (!load) return;
    let cancelled = false;
    void load
      .call(transport)
      .then(next => {
        if (!cancelled) setConfig(next);
      })
      .catch(() => {
        if (!cancelled) {
          setConfig({ enabled: false, provider: null, wsUrl: null });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [load, transport]);
  if (!load) {
    return {
      enabled: false,
      provider: null,
      wsUrl: null,
    } satisfies ISpeechConfig;
  }
  return config;
};

const useSpeechLanguage = () => {
  const [language, setLanguageState] = React.useState<SpeechLanguage>(
    readStoredSpeechLanguage,
  );
  const setLanguage = React.useCallback((next: SpeechLanguage) => {
    const parsed = parseSpeechLanguage(next);
    setLanguageState(parsed);
    try {
      writeSpeechLanguage(globalThis.localStorage, parsed);
    } catch {
      // Storage can be unavailable; the chosen language still applies locally.
    }
  }, []);
  return { language, setLanguage };
};

export const useComposerSpeechSettings = (transport?: IShellTransport) => {
  const config = useSpeechConfig(transport);
  const { language, setLanguage } = useSpeechLanguage();
  const ready = speechProviderReady(config, {
    transcribe: Boolean(transport?.transcribeSpeech),
  });
  return { config, ready, language, setLanguage };
};
