// Check an uploaded photo before it goes anywhere: base64 shape, size, real file type.
export function decodeImage(b64, maxBytes = 6 * 1024 * 1024) {
  if (typeof b64 !== "string" || !/^[A-Za-z0-9+/]*={0,2}$/.test(b64) || b64.length > maxBytes * 1.4) throw new Error("bad image");
  const b = Buffer.from(b64, "base64");
  if (b.length < 12 || b.length > maxBytes) throw new Error("image size not ok (max 6 MB)");
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { bytes: b, mime: "image/jpeg" };
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { bytes: b, mime: "image/png" };
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return { bytes: b, mime: "image/webp" };
  throw new Error("only JPEG, PNG, WebP");
}
