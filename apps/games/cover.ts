import { readFileSync } from "node:fs";

/** 从真实 WebP 的画布头取宽高；上传前再由 Pillow 完整解码。 */
export function aspect(path: string): number {
  const image = readFileSync(path);
  const format = image.toString("ascii", 12, 16);
  if (image.toString("ascii", 0, 4) !== "RIFF" || image.toString("ascii", 8, 12) !== "WEBP"
      || image.readUInt32LE(4) + 8 !== image.length) throw new Error("Invalid WebP: " + path);
  if (format === "VP8X") return (1 + image.readUIntLE(24, 3)) / (1 + image.readUIntLE(27, 3));
  if (format === "VP8L" && image[20] === 47) {
    const size = image.readUInt32LE(21);
    return ((size & 16383) + 1) / (((size >>> 14) & 16383) + 1);
  }
  if (format === "VP8 ") {
    const width = image.readUInt16LE(26) & 16383;
    const height = image.readUInt16LE(28) & 16383;
    if (width && height) return width / height;
  }
  throw new Error("Unsupported WebP: " + path);
}
