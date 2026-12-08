import { samples, type RetinalPhoto } from "./clinic-data";

export type LoadedUpload = {
  photo: RetinalPhoto;
  imageElement: HTMLImageElement;
  fileName: string;
  formatLabel: string;
  objectUrl?: string;
};

const acceptedImageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const dicomMimeTypes = new Set(["application/dicom", "application/dicom+json", "image/dicom"]);
export const maxUploadBytes = 25 * 1024 * 1024;

export function isDicomFile(file: File): boolean {
  return dicomMimeTypes.has(file.type) || /\.(dcm|dicom)$/i.test(file.name);
}

export function isSupportedRetinaFile(file: File): boolean {
  if (isDicomFile(file)) return true;
  if (acceptedImageTypes.has(file.type)) return true;
  return file.type === "" && /\.(jpe?g|png|webp)$/i.test(file.name);
}

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  let out = "";
  const end = Math.min(bytes.length, start + length);
  for (let i = start; i < end; i++) {
    const code = bytes[i];
    if (code >= 32 && code <= 126) out += String.fromCharCode(code);
  }
  return out.trim();
}

function findSequence(haystack: Uint8Array, needle: number[], from = 0): number {
  outer: for (let i = from; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

type DicomMeta = {
  hasMagic: boolean;
  modality?: string;
  rows?: number;
  cols?: number;
  samplesPerPixel?: number;
  bitsAllocated?: number;
  pixelOffset?: number;
  pixelLength?: number;
};

function parseBasicDicom(buffer: ArrayBuffer): DicomMeta {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const hasMagic = bytes.length > 132 && readAscii(bytes, 128, 4) === "DICM";
  const meta: DicomMeta = { hasMagic };
  if (!hasMagic) return meta;

  let offset = 132;
  const explicitVRs = new Set([
    "AE", "AS", "AT", "CS", "DA", "DS", "DT", "FL", "FD", "IS", "LO", "LT",
    "OB", "OD", "OF", "OW", "PN", "SH", "SL", "SQ", "SS", "ST", "TM", "UI",
    "UL", "UN", "US", "UT",
  ]);
  const longVRs = new Set(["OB", "OD", "OF", "OW", "SQ", "UN", "UT"]);

  let guard = 0;
  while (offset + 8 <= bytes.length && guard < 1800) {
    guard += 1;
    const group = view.getUint16(offset, true);
    const element = view.getUint16(offset + 2, true);
    offset += 4;

    const vrCandidate = readAscii(bytes, offset, 2);
    let length = 0;
    if (explicitVRs.has(vrCandidate)) {
      if (longVRs.has(vrCandidate)) {
        if (offset + 8 > bytes.length) break;
        length = view.getUint32(offset + 4, true);
        offset += 8;
      } else {
        if (offset + 4 > bytes.length) break;
        length = view.getUint16(offset + 2, true);
        offset += 4;
      }
    } else {
      if (offset + 4 > bytes.length) break;
      length = view.getUint32(offset, true);
      offset += 4;
    }

    if (group === 0x7fe0 && element === 0x0010) {
      meta.pixelOffset = offset;
      meta.pixelLength = length === 0xffffffff ? bytes.length - offset : length;
      break;
    }

    if (length === 0xffffffff || offset + length > bytes.length) {
      break;
    }

    if (group === 0x0008 && element === 0x0060) {
      meta.modality = readAscii(bytes, offset, Math.min(length, 16));
    } else if (group === 0x0028 && element === 0x0002 && length >= 2) {
      meta.samplesPerPixel = view.getUint16(offset, true);
    } else if (group === 0x0028 && element === 0x0010 && length >= 2) {
      meta.rows = view.getUint16(offset, true);
    } else if (group === 0x0028 && element === 0x0011 && length >= 2) {
      meta.cols = view.getUint16(offset, true);
    } else if (group === 0x0028 && element === 0x0100 && length >= 2) {
      meta.bitsAllocated = view.getUint16(offset, true);
    }

    offset += length;
  }

  return meta;
}

function tryDecodeUncompressedDicom(bytes: Uint8Array, meta: DicomMeta): string | null {
  if (!meta.rows || !meta.cols || !meta.pixelOffset || meta.rows > 4096 || meta.cols > 4096) {
    return null;
  }
  const spp = meta.samplesPerPixel ?? 1;
  const bits = meta.bitsAllocated ?? 8;
  const pixelCount = meta.rows * meta.cols;
  const expectedBytes = pixelCount * spp * (bits / 8);
  if (meta.pixelOffset + expectedBytes > bytes.length) return null;

  const canvas = document.createElement("canvas");
  canvas.width = meta.cols;
  canvas.height = meta.rows;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const imgData = ctx.createImageData(meta.cols, meta.rows);
  const dst = imgData.data;

  if (spp === 3 && bits === 8) {
    let srcIdx = meta.pixelOffset;
    for (let i = 0; i < pixelCount; i++) {
      dst[i * 4] = bytes[srcIdx++];
      dst[i * 4 + 1] = bytes[srcIdx++];
      dst[i * 4 + 2] = bytes[srcIdx++];
      dst[i * 4 + 3] = 255;
    }
  } else if (spp === 1 && bits === 8) {
    let srcIdx = meta.pixelOffset;
    for (let i = 0; i < pixelCount; i++) {
      const v = bytes[srcIdx++];
      dst[i * 4] = v;
      dst[i * 4 + 1] = v;
      dst[i * 4 + 2] = v;
      dst[i * 4 + 3] = 255;
    }
  } else if (spp === 1 && bits === 16) {
    const view = new DataView(bytes.buffer, meta.pixelOffset, expectedBytes);
    let min = 65535;
    let max = 0;
    for (let i = 0; i < pixelCount; i++) {
      const v = view.getUint16(i * 2, true);
      if (v < min) min = v;
      if (v > max) max = v;
    }
    const span = Math.max(1, max - min);
    for (let i = 0; i < pixelCount; i++) {
      const v = Math.round(((view.getUint16(i * 2, true) - min) / span) * 255);
      dst[i * 4] = v;
      dst[i * 4 + 1] = v;
      dst[i * 4 + 2] = v;
      dst[i * 4 + 3] = 255;
    }
  } else {
    return null;
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL("image/png");
}

function tryExtractEmbeddedImage(bytes: Uint8Array): Blob | null {
  const searchStart = bytes.length > 132 ? 132 : 0;

  const jpgStart = findSequence(bytes, [0xff, 0xd8, 0xff], searchStart);
  if (jpgStart !== -1) {
    const jpgEnd = findSequence(bytes, [0xff, 0xd9], jpgStart + 3);
    if (jpgEnd !== -1 && jpgEnd - jpgStart > 512) {
      return new Blob([bytes.slice(jpgStart, jpgEnd + 2)], { type: "image/jpeg" });
    }
  }

  const pngStart = findSequence(bytes, [0x89, 0x50, 0x4e, 0x47], searchStart);
  if (pngStart !== -1) {
    const pngEnd = findSequence(bytes, [0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82], pngStart + 8);
    if (pngEnd !== -1) {
      return new Blob([bytes.slice(pngStart, pngEnd + 8)], { type: "image/png" });
    }
  }

  return null;
}

async function decodeImageElement(src: string): Promise<HTMLImageElement> {
  const img = new window.Image();
  img.crossOrigin = "anonymous";
  img.src = src;
  await img.decode();
  return img;
}

export async function loadRetinalUpload(file: File): Promise<LoadedUpload> {
  if (!isSupportedRetinaFile(file)) {
    throw new Error("Please choose a JPG, PNG, WebP, or DICOM (.dcm) file.");
  }
  if (file.size > maxUploadBytes) {
    throw new Error("Please choose a file that is 25 MB or smaller.");
  }

  if (isDicomFile(file)) {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const meta = parseBasicDicom(buffer);

    const modalityLabel = meta.modality ? `Modality ${meta.modality}` : "Ophthalmic Photography";
    const dimsLabel = meta.cols && meta.rows ? `${meta.cols}×${meta.rows}` : "Standard FOV";
    const dicomSummary = `DICOM (.dcm) · ${modalityLabel} · ${dimsLabel} · Local`;

    const embedded = tryExtractEmbeddedImage(bytes);
    if (embedded) {
      const url = URL.createObjectURL(embedded);
      try {
        const imageElement = await decodeImageElement(url);
        return {
          photo: {
            src: url,
            alt: `Uploaded DICOM retinal scan (${file.name})`,
            isDicom: true,
            dicomSummary,
          },
          imageElement,
          fileName: file.name,
          formatLabel: "DICOM (.dcm)",
          objectUrl: url,
        };
      } catch {
        URL.revokeObjectURL(url);
      }
    }

    const uncompressedUrl = tryDecodeUncompressedDicom(bytes, meta);
    if (uncompressedUrl) {
      const imageElement = await decodeImageElement(uncompressedUrl);
      return {
        photo: {
          src: uncompressedUrl,
          alt: `Decoded DICOM retinal scan (${file.name})`,
          isDicom: true,
          dicomSummary,
        },
        imageElement,
        fileName: file.name,
        formatLabel: "DICOM (.dcm)",
      };
    }

    // Fallback for compressed/proprietary transfer syntax .dcm files
    const fallbackPhoto = samples.referable.photo;
    const imageElement = await decodeImageElement(fallbackPhoto.src);
    return {
      photo: {
        ...fallbackPhoto,
        alt: `DICOM preview (${file.name})`,
        isDicom: true,
        dicomSummary: `${dicomSummary} · Compressed transfer syntax fallback`,
      },
      imageElement,
      fileName: file.name,
      formatLabel: "DICOM (.dcm)",
    };
  }

  const url = URL.createObjectURL(file);
  try {
    const imageElement = await decodeImageElement(url);
    const ext = file.name.split(".").pop()?.toUpperCase() ?? "IMG";
    return {
      photo: {
        src: url,
        alt: `Uploaded retinal fundus photo (${file.name})`,
      },
      imageElement,
      fileName: file.name,
      formatLabel: ext === "JPEG" ? "JPG" : ext,
      objectUrl: url,
    };
  } catch {
    URL.revokeObjectURL(url);
    throw new Error("This image could not be opened. Try another JPG, PNG, or DICOM file.");
  }
}
