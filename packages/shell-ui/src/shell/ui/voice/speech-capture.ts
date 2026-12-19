import { createPcm16Framer, resampleTo16k } from "../../engine/speech";

export type IMicrophoneCapture = {
  stop(): Promise<void>;
};

type ICaptureNode = AudioWorkletNode | ScriptProcessorNode;

const WORKLET_SOURCE = `
class ShellSpeechCapture extends AudioWorkletProcessor {
  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0 || !input[0]) return true;
    const frames = input[0].length;
    const mixed = new Float32Array(frames);
    for (let channel = 0; channel < input.length; channel += 1) {
      const data = input[channel];
      for (let frame = 0; frame < frames; frame += 1) {
        mixed[frame] += data[frame] / input.length;
      }
    }
    this.port.postMessage(mixed, [mixed.buffer]);
    return true;
  }
}
registerProcessor("shell-speech-capture", ShellSpeechCapture);
`;

const connectWorklet = async (
  context: AudioContext,
  source: MediaStreamAudioSourceNode,
  onSamples: (samples: Float32Array) => void,
): Promise<ICaptureNode> => {
  const url = URL.createObjectURL(
    new Blob([WORKLET_SOURCE], { type: "application/javascript" }),
  );
  try {
    await context.audioWorklet.addModule(url);
  } finally {
    URL.revokeObjectURL(url);
  }
  const node = new AudioWorkletNode(context, "shell-speech-capture");
  node.port.addEventListener("message", event =>
    onSamples(event.data as Float32Array),
  );
  node.port.start();
  source.connect(node);
  node.connect(context.destination);
  return node;
};

const connectScriptProcessor = (
  context: AudioContext,
  source: MediaStreamAudioSourceNode,
  onSamples: (samples: Float32Array) => void,
): ICaptureNode => {
  const node = context.createScriptProcessor(4096, 1, 1);
  node.addEventListener("audioprocess", event =>
    onSamples(new Float32Array(event.inputBuffer.getChannelData(0))),
  );
  source.connect(node);
  node.connect(context.destination);
  return node;
};

const connectCapture = async (
  context: AudioContext,
  source: MediaStreamAudioSourceNode,
  onSamples: (samples: Float32Array) => void,
): Promise<ICaptureNode> => {
  if (context.audioWorklet) {
    try {
      return await connectWorklet(context, source, onSamples);
    } catch {
      // Fall through to ScriptProcessorNode on browsers without AudioWorklet.
    }
  }
  return connectScriptProcessor(context, source, onSamples);
};

const releaseCapture = async (
  stream: MediaStream,
  context: AudioContext,
  source: MediaStreamAudioSourceNode | undefined,
  node: ICaptureNode | undefined,
) => {
  node?.disconnect();
  source?.disconnect();
  stream.getTracks().forEach(track => track.stop());
  await context.close().catch(() => undefined);
};

export const startMicrophoneCapture = async (
  onPcm: (bytes: Uint8Array) => void,
): Promise<IMicrophoneCapture> => {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("Microphone capture is not supported in this browser.");
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });
  const context = new AudioContext();
  let source: MediaStreamAudioSourceNode | undefined;
  let node: ICaptureNode | undefined;
  try {
    if (context.state === "suspended") await context.resume();
    source = context.createMediaStreamSource(stream);
    const framer = createPcm16Framer(onPcm);
    const inputRate = context.sampleRate;
    node = await connectCapture(context, source, samples => {
      framer.push(resampleTo16k(samples, inputRate));
    });
    let stopped = false;
    return {
      async stop() {
        if (stopped) return;
        stopped = true;
        framer.flush();
        await releaseCapture(stream, context, source, node);
      },
    };
  } catch (error) {
    await releaseCapture(stream, context, source, node);
    throw error;
  }
};
