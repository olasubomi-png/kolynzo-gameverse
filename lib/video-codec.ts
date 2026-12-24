/**
 * Client-side video codec probing for uploads.
 *
 * HEVC/H.265 clips (the iPhone default) play in Safari but render
 * black in Chrome and many Android browsers, so we detect the codec
 * before upload and block HEVC with guidance to re-export as H.264.
 *
 * MP4/MOV: walk the ISO-BMFF box structure (ftyp/moov/mdat …),
 * reading only box headers via Blob.slice so a large file is never
 * loaded into memory. The `moov` box (usually small, may sit at the
 * end of the file) is read with a size cap and parsed for each
 * track's sample-entry fourcc (avc1 = H.264, hvc1/hev1 = HEVC …).
 *
 * WebM: scan the first chunk for EBML CodecID strings
 * (V_VP8 / V_VP9 / V_AV1 / V_MPEGH/ISO/HEVC …).
 *
 * Anything we cannot determine returns "unknown" and the upload is
 * allowed — we never false-block a clip we failed to parse.
 */

export type VideoCodecKind = "h264" | "hevc" | "vp8" | "vp9" | "av1" | "unknown";

export type VideoCodecProbe = {
  kind: VideoCodecKind;
  /** Raw codec identifier found (fourcc or EBML CodecID), if any. */
  codecId: string | null;
};

const UNKNOWN: VideoCodecProbe = { kind: "unknown", codecId: null };

/** Cap on bytes read for the moov box (metadata is normally < 1 MB). */
const MAX_MOOV_BYTES = 8 * 1024 * 1024;
/** Cap on top-level boxes scanned while looking for moov. */
const MAX_TOP_LEVEL_BOXES = 64;
/** Bytes scanned from the head of a WebM file for CodecID strings. */
const WEBM_SCAN_BYTES = 256 * 1024;

type SliceReader = {
  size: number;
  read: (start: number, end: number) => Promise<Uint8Array>;
};

function blobReader(blob: Blob): SliceReader {
  return {
    size: blob.size,
    read: async (start, end) =>
      new Uint8Array(await blob.slice(start, end).arrayBuffer()),
  };
}

function fourcc(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3]
  );
}

function u32(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset] * 0x1000000 +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

type Box = { type: string; start: number; size: number; headerSize: number };

/** Parse one box header inside an in-memory buffer. */
function boxAt(bytes: Uint8Array, offset: number, limit: number): Box | null {
  if (offset + 8 > limit) return null;
  let size = u32(bytes, offset);
  const type = fourcc(bytes, offset + 4);
  let headerSize = 8;
  if (size === 1) {
    // 64-bit largesize follows the type.
    if (offset + 16 > limit) return null;
    const hi = u32(bytes, offset + 8);
    const lo = u32(bytes, offset + 12);
    size = hi * 0x100000000 + lo;
    headerSize = 16;
  } else if (size === 0) {
    size = limit - offset; // box extends to end of parent/file
  }
  if (size < headerSize) return null;
  return { type, start: offset, size: Math.min(size, limit - offset), headerSize };
}

/** Iterate child boxes of a container box inside an in-memory buffer. */
function* childBoxes(bytes: Uint8Array, parent: Box): Generator<Box> {
  let offset = parent.start + parent.headerSize;
  const limit = parent.start + parent.size;
  let guard = 0;
  while (offset + 8 <= limit && guard++ < 512) {
    const box = boxAt(bytes, offset, limit);
    if (!box) return;
    yield box;
    offset += box.size;
  }
}

function findChild(bytes: Uint8Array, parent: Box, type: string): Box | null {
  for (const child of childBoxes(bytes, parent)) {
    if (child.type === type) return child;
  }
  return null;
}

/**
 * Extract the video sample-entry fourcc from a moov box buffer.
 * Returns null when no video track / stsd entry can be found.
 */
export function videoFourccFromMoov(moov: Uint8Array): string | null {
  const moovBox = boxAt(moov, 0, moov.length);
  if (!moovBox || moovBox.type !== "moov") return null;

  for (const trak of childBoxes(moov, moovBox)) {
    if (trak.type !== "trak") continue;
    const mdia = findChild(moov, trak, "mdia");
    if (!mdia) continue;

    // hdlr: version/flags(4) + pre_defined(4) + handler_type(4)
    const hdlr = findChild(moov, mdia, "hdlr");
    let handler: string | null = null;
    if (hdlr && hdlr.start + hdlr.headerSize + 12 <= moov.length) {
      handler = fourcc(moov, hdlr.start + hdlr.headerSize + 8);
    }
    if (handler && handler !== "vide") continue;

    const minf = findChild(moov, mdia, "minf");
    const stbl = minf ? findChild(moov, minf, "stbl") : null;
    const stsd = stbl ? findChild(moov, stbl, "stsd") : null;
    if (!stsd) continue;

    // stsd: version/flags(4) + entry_count(4), then entries of
    // size(4) + format fourcc(4) + …
    const entriesStart = stsd.start + stsd.headerSize + 8;
    if (entriesStart + 8 > moov.length) continue;
    const entry = boxAt(moov, entriesStart, stsd.start + stsd.size);
    if (entry) return entry.type;
  }
  return null;
}

function classifyFourcc(codecId: string): VideoCodecKind {
  switch (codecId) {
    case "avc1":
    case "avc3":
      return "h264";
    case "hvc1":
    case "hev1":
    case "hvc2":
    case "hev2":
      return "hevc";
    case "vp08":
      return "vp8";
    case "vp09":
      return "vp9";
    case "av01":
      return "av1";
    default:
      return "unknown";
  }
}

/** Probe an MP4/MOV file by walking top-level box headers. */
export async function probeMp4Codec(reader: SliceReader): Promise<VideoCodecProbe> {
  let offset = 0;
  for (let i = 0; i < MAX_TOP_LEVEL_BOXES && offset + 8 <= reader.size; i++) {
    const header = await reader.read(offset, Math.min(offset + 16, reader.size));
    if (header.length < 8) return UNKNOWN;
    let size = u32(header, 0);
    const type = fourcc(header, 4);
    let headerSize = 8;
    if (size === 1) {
      if (header.length < 16) return UNKNOWN;
      size = u32(header, 8) * 0x100000000 + u32(header, 12);
      headerSize = 16;
    } else if (size === 0) {
      size = reader.size - offset;
    }
    if (size < headerSize) return UNKNOWN;

    if (type === "moov") {
      const readSize = Math.min(size, MAX_MOOV_BYTES, reader.size - offset);
      const moov = await reader.read(offset, offset + readSize);
      const codecId = videoFourccFromMoov(moov);
      if (!codecId) return UNKNOWN;
      return { kind: classifyFourcc(codecId), codecId };
    }
    offset += size;
  }
  return UNKNOWN;
}

const WEBM_CODECS: Array<[string, VideoCodecKind]> = [
  ["V_MPEGH/ISO/HEVC", "hevc"],
  ["V_MPEG4/ISO/AVC", "h264"],
  ["V_VP8", "vp8"],
  ["V_VP9", "vp9"],
  ["V_AV1", "av1"],
];

/** Probe a WebM file by scanning the head for EBML CodecID strings. */
export async function probeWebmCodec(reader: SliceReader): Promise<VideoCodecProbe> {
  const head = await reader.read(0, Math.min(WEBM_SCAN_BYTES, reader.size));
  const text = new TextDecoder("latin1").decode(head);
  for (const [codecId, kind] of WEBM_CODECS) {
    if (text.includes(codecId)) return { kind, codecId };
  }
  return UNKNOWN;
}

/**
 * Probe a selected upload. Never throws; undetectable codecs come
 * back "unknown" so the upload is allowed rather than false-blocked.
 */
export async function probeVideoCodec(file: Blob): Promise<VideoCodecProbe> {
  try {
    const reader = blobReader(file);
    const head = await reader.read(0, Math.min(16, reader.size));
    if (head.length < 8) return UNKNOWN;
    // EBML magic for WebM/Matroska: 1A 45 DF A3
    const isEbml =
      head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3;
    if (isEbml) return await probeWebmCodec(reader);
    // ISO-BMFF: first box is usually ftyp (bytes 4..8)
    return await probeMp4Codec(reader);
  } catch {
    return UNKNOWN;
  }
}

export const HEVC_UPLOAD_ERROR =
  "This video is HEVC/H.265, which many browsers (Chrome, Android) can't play — it would show as a black screen in the feed. Please re-export or re-record it as H.264 and upload again. On iPhone: Settings > Camera > Formats > Most Compatible, then record again (or convert the clip to H.264 in an editor).";
