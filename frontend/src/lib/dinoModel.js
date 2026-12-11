import { normalizeVector } from "./dinoLogic";

// DINOv2 Small (quantized ONNX, Apache 2.0) is downloaded lazily, only
// after an explicit user action, and then kept in the browser cache.
// The ONNX Runtime Web engine is also loaded on demand from a pinned
// CDN version, so neither it nor the ~24 MB model is in the initial
// application bundle. Photos are embedded locally and never uploaded.

export const DINO_MODEL_URL =
  "https://huggingface.co/Xenova/dinov2-small/resolve/main/onnx/model_quantized.onnx";
export const DINO_MODEL_BYTES = 24451943;
const ORT_VERSION = "1.19.2";
const ORT_MODULE_URL = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/ort.min.mjs`;
const ORT_WASM_PATH = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;
const MODEL_CACHE = "vintago-dino-v1";

let sessionPromise = null;

function abortError() {
  const error = new Error("Aborted");
  error.name = "AbortError";
  return error;
}

function throwIfAborted(signal) {
  if (signal?.aborted) throw abortError();
}

async function downloadModel(signal, onProgress) {
  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(MODEL_CACHE);
      const cached = await cache.match(DINO_MODEL_URL);
      if (cached) {
        const buffer = await cached.arrayBuffer();
        onProgress?.({ loaded: buffer.byteLength, total: buffer.byteLength, cached: true });
        return buffer;
      }
    } catch {
      // Cache Storage can be unavailable (private mode, quota): fall
      // back to a plain download instead of failing recognition.
    }
  }

  const response = await fetch(DINO_MODEL_URL, { signal });
  if (!response.ok) throw new Error(`Model download failed (${response.status})`);
  const total = Number(response.headers.get("content-length")) || DINO_MODEL_BYTES;
  let buffer;
  if (response.body?.getReader) {
    const reader = response.body.getReader();
    const chunks = [];
    let loaded = 0;
    for (;;) {
      throwIfAborted(signal);
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.byteLength;
      onProgress?.({ loaded, total, cached: false });
    }
    buffer = new Uint8Array(loaded);
    let offset = 0;
    chunks.forEach((chunk) => {
      buffer.set(chunk, offset);
      offset += chunk.byteLength;
    });
    buffer = buffer.buffer;
  } else {
    buffer = await response.arrayBuffer();
    onProgress?.({ loaded: buffer.byteLength, total: buffer.byteLength, cached: false });
  }

  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(MODEL_CACHE);
      await cache.put(
        DINO_MODEL_URL,
        new Response(buffer.slice(0), {
          headers: { "Content-Type": "application/octet-stream" },
        })
      );
    } catch {
      // Keeping the model is an optimisation, not a requirement.
    }
  }
  return buffer;
}

async function createSession(signal, onProgress) {
  onProgress?.({ phase: "runtime" });
  const ort = await import(/* webpackIgnore: true */ ORT_MODULE_URL);
  throwIfAborted(signal);
  ort.env.wasm.wasmPaths = ORT_WASM_PATH;
  ort.env.wasm.numThreads = 1;
  onProgress?.({ phase: "model", loaded: 0, total: DINO_MODEL_BYTES });
  const model = await downloadModel(signal, (progress) =>
    onProgress?.({ phase: "model", ...progress })
  );
  throwIfAborted(signal);
  onProgress?.({ phase: "prepare" });
  const session = await ort.InferenceSession.create(model, {
    executionProviders: ["wasm"],
    graphOptimizationLevel: "all",
  });
  return { ort, session };
}

export async function loadDinoSession(signal, onProgress) {
  if (!sessionPromise) {
    sessionPromise = createSession(signal, onProgress).catch((error) => {
      sessionPromise = null;
      throw error;
    });
  } else {
    onProgress?.({ phase: "prepare", cached: true });
  }
  const loaded = await sessionPromise;
  throwIfAborted(signal);
  return loaded;
}

async function decodeBlob(blob) {
  if (typeof createImageBitmap === "function") {
    try {
      return { image: await createImageBitmap(blob, { imageOrientation: "from-image" }), cleanup: null };
    } catch {
      try {
        return { image: await createImageBitmap(blob), cleanup: null };
      } catch {
        // fall through to <img>
      }
    }
  }
  const url = URL.createObjectURL(blob);
  const image = new Image();
  image.crossOrigin = "anonymous";
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = reject;
    image.src = url;
  });
  return { image, cleanup: () => URL.revokeObjectURL(url) };
}

async function sourceToBlob(source, signal) {
  if (source instanceof Blob) return source;
  const response = await fetch(source, { signal });
  if (!response.ok) throw new Error(`Image download failed (${response.status})`);
  return response.blob();
}

// Verified preprocessing for Xenova/dinov2-small: resize the shortest
// side to 256, centre-crop 224x224, ImageNet normalisation.
export function imageDataToTensorData(imageData) {
  const { data, width, height } = imageData;
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  const output = new Float32Array(3 * width * height);
  const plane = width * height;
  for (let i = 0; i < plane; i += 1) {
    for (let channel = 0; channel < 3; channel += 1) {
      output[channel * plane + i] =
        (data[i * 4 + channel] / 255 - mean[channel]) / std[channel];
    }
  }
  return output;
}

async function preprocess(source, signal) {
  const blob = await sourceToBlob(source, signal);
  throwIfAborted(signal);
  const { image, cleanup } = await decodeBlob(blob);
  try {
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    if (!width || !height) throw new Error("Image could not be decoded");
    const scale = 256 / Math.min(width, height);
    const resizedWidth = Math.round(width * scale);
    const resizedHeight = Math.round(height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = 224;
    canvas.height = 224;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(
      image,
      Math.round((224 - resizedWidth) / 2),
      Math.round((224 - resizedHeight) / 2),
      resizedWidth,
      resizedHeight
    );
    if (typeof image.close === "function") image.close();
    return imageDataToTensorData(ctx.getImageData(0, 0, 224, 224));
  } finally {
    cleanup?.();
  }
}

export async function embedImage(runtime, source, signal) {
  throwIfAborted(signal);
  const pixels = await preprocess(source, signal);
  throwIfAborted(signal);
  const inputName = runtime.session.inputNames?.[0] || "pixel_values";
  const tensor = new runtime.ort.Tensor("float32", pixels, [1, 3, 224, 224]);
  const output = await runtime.session.run({ [inputName]: tensor });
  const first = output[runtime.session.outputNames?.[0]] || Object.values(output)[0];
  const data = first?.data;
  if (!data || data.length < 384) throw new Error("Unexpected model output");
  // last_hidden_state is [1, 257, 384]; the first token is CLS.
  return normalizeVector(Array.from(data.slice(0, 384)));
}

export async function fetchReferenceBlob(url, signal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  const onAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) throw abortError();
    signal.addEventListener("abort", onAbort, { once: true });
  }
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Reference download failed (${response.status})`);
    return await response.blob();
  } catch (error) {
    if (signal?.aborted) throw abortError();
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}
