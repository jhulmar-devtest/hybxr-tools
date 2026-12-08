import { env, pipeline } from "@huggingface/transformers";

env.allowLocalModels = false;

let recognizer;
let currentKey;
let device = "cpu";

self.onmessage = async ({ data }) => {
  const post = (message) => self.postMessage(message);
  try {
    const key = `${data.model}:${data.gpu}`;
    if (key !== currentKey) {
      post({ t: "load" });
      const progress_callback = (event) => {
        if (event.status === "progress") post({ t: "dl", p: event.progress });
      };
      if (data.gpu) {
        try {
          recognizer = await pipeline(
            "automatic-speech-recognition",
            data.model,
            {
              device: "webgpu",
              dtype: "fp32",
              progress_callback,
            },
          );
          device = "gpu";
        } catch {
          recognizer = await pipeline(
            "automatic-speech-recognition",
            data.model,
            {
              dtype: "q8",
              progress_callback,
            },
          );
          device = "cpu";
        }
      } else {
        recognizer = await pipeline(
          "automatic-speech-recognition",
          data.model,
          {
            dtype: "q8",
            progress_callback,
          },
        );
        device = "cpu";
      }
      currentKey = key;
    }

    post({ t: "run", dev: device });
    let result;
    try {
      result = await recognizer(data.audio, data.opts);
    } catch (error) {
      if (device !== "gpu") throw error;
      recognizer = await pipeline("automatic-speech-recognition", data.model, {
        dtype: "q8",
      });
      device = "cpu";
      post({ t: "run", dev: device });
      result = await recognizer(data.audio, data.opts);
    }
    post({ t: "done", chunks: result.chunks, text: result.text });
  } catch (error) {
    post({ t: "err", m: String(error?.message || error) });
  }
};
