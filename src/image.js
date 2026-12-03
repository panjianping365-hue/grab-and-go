// Check an uploaded photo before it goes anywhere: base64 shape, size, real file type.
// Uses atob/Uint8Array so it runs in Node and in the browser.
export function decodeImage(b64, maxBytes = 6 * 1024 * 1024) {
  if (typeof b64 !== "string" || !/^[A-Za-z0-9+/]*={0,2}$/.test(b64) || b64.length > maxBytes * 1.4) throw new Error("bad image");
  const bin = atob(b64);
  if (bin.length < 12 || bin.length > maxBytes) throw new Error("image size not ok (max 6 MB)");
  const b = Uint8Array.from(bin.slice(0, 16), c => c.charCodeAt(0));
  const ascii = (i, j) => String.fromCharCode(...b.slice(i, j));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { size: bin.length, mime: "image/jpeg" };
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => b[i] === v)) return { size: bin.length, mime: "image/png" };
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return { size: bin.length, mime: "image/webp" };
  throw new Error("only JPEG, PNG, WebP");
}
