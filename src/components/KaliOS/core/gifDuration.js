// Parses GIF87a/GIF89a Graphic Control Extension blocks to determine the exact
// single-cycle animation duration in milliseconds.

const FALLBACK_DURATION_MS = 5500;
const MIN_DURATION_MS = 2000;
const MAX_DURATION_MS = 25000;

export function parseGifDurationFromBuffer(buffer) {
  try {
    const bytes = new Uint8Array(buffer);
    if (bytes.length < 14) return null;

    const sig = String.fromCharCode(bytes[0], bytes[1], bytes[2]);
    if (sig !== 'GIF') return null;

    const packed = bytes[10];
    const hasGct = (packed & 0x80) !== 0;
    const gctSize = hasGct ? 3 * (1 << ((packed & 0x07) + 1)) : 0;

    let pos = 13 + gctSize;
    let totalMs = 0;
    let frameCount = 0;
    let pendingDelayMs = null;

    const skipSubBlocks = () => {
      while (pos < bytes.length) {
        const size = bytes[pos++];
        if (size === 0) break;
        pos += size;
      }
    };

    while (pos < bytes.length) {
      const introducer = bytes[pos++];
      if (introducer === 0x3b) {
        // GIF Trailer
        break;
      } else if (introducer === 0x21) {
        // Extension block
        if (pos >= bytes.length) break;
        const label = bytes[pos++];
        if (label === 0xf9 && pos + 4 < bytes.length) {
          const blockSize = bytes[pos];
          if (blockSize >= 4) {
            const delayCs = bytes[pos + 2] | (bytes[pos + 3] << 8);
            // Browsers treat 0 or 1 centisecond frame delays as 100ms
            pendingDelayMs = delayCs < 2 ? 100 : delayCs * 10;
          }
        }
        skipSubBlocks();
      } else if (introducer === 0x2c) {
        // Image Descriptor (9 bytes after 0x2C)
        if (pos + 9 > bytes.length) break;
        const lctPacked = bytes[pos + 8];
        pos += 9;
        if ((lctPacked & 0x80) !== 0) {
          pos += 3 * (1 << ((lctPacked & 0x07) + 1));
        }
        if (pos >= bytes.length) break;
        pos += 1; // LZW minimum code size
        skipSubBlocks();

        totalMs += pendingDelayMs !== null ? pendingDelayMs : 100;
        frameCount += 1;
        pendingDelayMs = null;
      } else {
        break;
      }
    }

    if (frameCount <= 1 || totalMs <= 0) return null;
    return {
      frameCount,
      durationMs: Math.min(MAX_DURATION_MS, Math.max(MIN_DURATION_MS, totalMs)),
    };
  } catch {
    return null;
  }
}

export async function getGifCycleDuration(gifUrl) {
  try {
    const resp = await fetch(gifUrl);
    if (!resp.ok) return FALLBACK_DURATION_MS;
    const buf = await resp.arrayBuffer();
    const parsed = parseGifDurationFromBuffer(buf);
    return parsed ? parsed.durationMs : FALLBACK_DURATION_MS;
  } catch {
    return FALLBACK_DURATION_MS;
  }
}
