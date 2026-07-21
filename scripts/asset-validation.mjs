import { readFile, stat } from "node:fs/promises";
import path from "node:path";

export const MAX_ASSET_BYTES = 512 * 1024;

function inspectSvg(buffer) {
  const source = buffer.toString("utf8");
  if (!/<svg\b/iu.test(source)) return undefined;
  const width = Number(/\bwidth=["'](\d+)["']/iu.exec(source)?.[1]);
  const height = Number(/\bheight=["'](\d+)["']/iu.exec(source)?.[1]);
  return Number.isInteger(width) && Number.isInteger(height) ? { width, height } : undefined;
}

function inspectPng(buffer) {
  const signature = "89504e470d0a1a0a";
  if (buffer.length < 24 || buffer.subarray(0, 8).toString("hex") !== signature) return undefined;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function inspectWebp(buffer) {
  if (
    buffer.length < 30 ||
    buffer.subarray(0, 4).toString("ascii") !== "RIFF" ||
    buffer.subarray(8, 12).toString("ascii") !== "WEBP"
  )
    return undefined;
  const chunk = buffer.subarray(12, 16).toString("ascii");
  if (chunk === "VP8X") {
    return {
      width: buffer.readUIntLE(24, 3) + 1,
      height: buffer.readUIntLE(27, 3) + 1,
    };
  }
  if (chunk === "VP8 " && buffer.subarray(23, 26).toString("hex") === "9d012a") {
    return {
      width: buffer.readUInt16LE(26) & 0x3fff,
      height: buffer.readUInt16LE(28) & 0x3fff,
    };
  }
  if (chunk === "VP8L" && buffer[20] === 0x2f) {
    const bits = buffer.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  return undefined;
}

function inspect(buffer, mediaType) {
  if (mediaType === "image/svg+xml") return inspectSvg(buffer);
  if (mediaType === "image/png") return inspectPng(buffer);
  if (mediaType === "image/webp") return inspectWebp(buffer);
  return undefined;
}

const MEDIA_TYPE_EXTENSIONS = new Map([
  ["image/svg+xml", ".svg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
]);

export async function validateAssetFiles(bundlePath, assets) {
  const issues = [];
  const assetRoot = path.dirname(path.resolve(bundlePath));

  await Promise.all(
    assets.map(async (asset, index) => {
      const assetPath = path.resolve(assetRoot, asset.path);
      if (!assetPath.startsWith(`${assetRoot}${path.sep}`)) {
        issues.push({
          code: "unsafe_asset_path",
          path: `$.shipped.manifest.assets[${index}].path`,
        });
        return;
      }
      const expectedExtension = MEDIA_TYPE_EXTENSIONS.get(asset.mediaType);
      if (expectedExtension && path.extname(assetPath).toLowerCase() !== expectedExtension)
        issues.push({
          code: "asset_extension_mismatch",
          path: `$.shipped.manifest.assets[${index}].path`,
        });
      let fileStat;
      let buffer;
      try {
        [fileStat, buffer] = await Promise.all([stat(assetPath), readFile(assetPath)]);
      } catch {
        issues.push({
          code: "missing_asset_file",
          path: `$.shipped.manifest.assets[${index}].path`,
        });
        return;
      }
      if (!fileStat.isFile()) {
        issues.push({
          code: "invalid_asset_file",
          path: `$.shipped.manifest.assets[${index}].path`,
        });
        return;
      }
      if (fileStat.size > MAX_ASSET_BYTES)
        issues.push({
          code: "asset_file_budget",
          path: `$.shipped.manifest.assets[${index}].path`,
        });
      const dimensions = inspect(buffer, asset.mediaType);
      if (!dimensions) {
        issues.push({
          code: "asset_format_mismatch",
          path: `$.shipped.manifest.assets[${index}].mediaType`,
        });
        return;
      }
      if (dimensions.width !== asset.width)
        issues.push({
          code: "asset_width_mismatch",
          path: `$.shipped.manifest.assets[${index}].width`,
        });
      if (dimensions.height !== asset.height)
        issues.push({
          code: "asset_height_mismatch",
          path: `$.shipped.manifest.assets[${index}].height`,
        });
    }),
  );
  return issues.sort(
    (left, right) => left.path.localeCompare(right.path) || left.code.localeCompare(right.code),
  );
}
