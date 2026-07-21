import { createHash } from "node:crypto";
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";

const appRoot = path.resolve(import.meta.dirname, "..");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function read(relativePath) {
  return readFile(path.join(appRoot, relativePath), "utf8");
}

async function inventory(root) {
  const result = new Map();
  async function visit(current, relative = "") {
    for (const name of (await readdir(current)).sort()) {
      const absolute = path.join(current, name);
      const nextRelative = path.posix.join(relative, name);
      const entry = await stat(absolute);
      if (entry.isDirectory()) await visit(absolute, nextRelative);
      else {
        const contents = await readFile(absolute);
        result.set(nextRelative, createHash("sha256").update(contents).digest("hex"));
      }
    }
  }
  await visit(root);
  return result;
}

const config = JSON.parse(await read("capacitor.config.json"));
assert(config.appId === "com.sortoria.game", "Unexpected Capacitor application ID");
assert(config.webDir === "dist", "Capacitor webDir must be dist");

const variables = await read("android/variables.gradle");
assert(/minSdkVersion = 24\b/u.test(variables), "Android minSdk must be 24");
assert(/compileSdkVersion = 36\b/u.test(variables), "Android compileSdk must be 36");
assert(/targetSdkVersion = 36\b/u.test(variables), "Android targetSdk must be 36");

const gradle = await read("android/app/build.gradle");
assert(/applicationId "com\.sortoria\.game"/u.test(gradle), "Gradle application ID drift");
assert(/versionCode 1\b/u.test(gradle), "Android versionCode drift");
assert(/versionName "0\.1\.0"/u.test(gradle), "Android versionName drift");

const manifest = await read("android/app/src/main/AndroidManifest.xml");
assert(/android:screenOrientation="portrait"/u.test(manifest), "Portrait policy drift");
assert(/android:allowBackup="false"/u.test(manifest), "Backup policy drift");
assert(
  /android\.permission\.INTERNET" tools:node="remove"/u.test(manifest),
  "Offline network permission policy drift",
);

const distFiles = await inventory(path.join(appRoot, "dist"));
const nativeFiles = await inventory(path.join(appRoot, "android/app/src/main/assets/public"));
for (const [name, digest] of distFiles) {
  assert(nativeFiles.get(name) === digest, `Capacitor sync content drift: ${name}`);
}
const capacitorGeneratedFiles = new Set(["cordova.js", "cordova_plugins.js"]);
for (const name of nativeFiles.keys()) {
  assert(
    distFiles.has(name) || capacitorGeneratedFiles.has(name),
    `Unexpected native asset: ${name}`,
  );
}
assert(
  nativeFiles.size === distFiles.size + capacitorGeneratedFiles.size,
  "Capacitor generated-asset inventory drift",
);
assert(distFiles.has("index.html"), "Native bundle is missing index.html");
assert(!distFiles.has("gameplay.html"), "Native bundle must not contain test fixture pages");
const qaSync = process.argv.includes("--qa-sync");
assert(
  qaSync === distFiles.has("spike.html"),
  qaSync ? "QA bundle is missing the stress entry" : "Shipping bundle contains QA stress entry",
);
assert(!distFiles.has("navigation.html"), "Native bundle contains navigation fixture");
assert(!distFiles.has("renderer.html"), "Native bundle contains renderer fixture");

const artifactVariant = process.argv.includes("--debug-artifact")
  ? "debug"
  : process.argv.includes("--qa-artifact")
    ? "qa"
    : process.argv.includes("--bundle-artifact")
      ? "release"
      : undefined;
if (artifactVariant) {
  const capitalizedVariant = `${artifactVariant[0].toUpperCase()}${artifactVariant.slice(1)}`;
  const mergedManifest = await read(
    `android/app/build/intermediates/merged_manifests/${artifactVariant}/process${capitalizedVariant}Manifest/AndroidManifest.xml`,
  );
  const permissions = Array.from(
    mergedManifest.matchAll(/<uses-permission android:name="([^"]+)"/gu),
    (match) => match[1],
  ).sort();
  assert(
    JSON.stringify(permissions) ===
      JSON.stringify([
        "android.permission.VIBRATE",
        "com.sortoria.game.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION",
      ]),
    `Unexpected merged permissions: ${permissions.join(", ")}`,
  );
  if (artifactVariant === "qa") {
    assert(/android:versionName="0\.1\.0-qa"/u.test(mergedManifest), "QA version drift");
    assert(
      !/android:debuggable="true"/u.test(mergedManifest),
      "QA artifact must remain non-debuggable",
    );
    assert(
      /android:scheme="sortoria-qa"/u.test(mergedManifest) &&
        /android:host="stress"/u.test(mergedManifest),
      "QA stress-entry intent filter is missing",
    );
  }
  const artifact =
    artifactVariant === "debug"
      ? "android/app/build/outputs/apk/debug/app-debug.apk"
      : artifactVariant === "qa"
        ? "android/app/build/outputs/apk/qa/app-qa.apk"
        : "android/app/build/outputs/bundle/release/app-release.aab";
  await stat(path.join(appRoot, artifact));
  if (artifactVariant !== "release") {
    const sdkRoot = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
    assert(sdkRoot, "ANDROID_HOME or ANDROID_SDK_ROOT is required for APK signature verification");
    const buildToolsRoot = path.join(sdkRoot, "build-tools");
    const versions = (await readdir(buildToolsRoot, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort((left, right) => right.localeCompare(left, undefined, { numeric: true }));
    const executable = process.platform === "win32" ? "apksigner.bat" : "apksigner";
    const latestBuildTools = versions[0];
    assert(latestBuildTools, "Android build-tools were not found");
    const apksigner = path.join(buildToolsRoot, latestBuildTools, executable);
    const signerArgs = ["verify", "--verbose", "--print-certs", path.join(appRoot, artifact)];
    const verification =
      process.platform === "win32"
        ? spawnSync(
            process.env.ComSpec ?? "cmd.exe",
            ["/d", "/s", "/c", apksigner, ...signerArgs],
            {
              encoding: "utf8",
            },
          )
        : spawnSync(apksigner, signerArgs, { encoding: "utf8" });
    const signatureOutput = `${verification.stdout ?? ""}\n${verification.stderr ?? ""}`;
    assert(verification.status === 0, `APK signature verification failed: ${signatureOutput}`);
    assert(
      /Verified using v2 scheme[^:]*: true/u.test(signatureOutput),
      "APK v2 signature missing",
    );
    assert(/Number of signers: 1/u.test(signatureOutput), "APK must have exactly one signer");
    assert(
      /certificate DN: C=US, O=Android, CN=Android Debug/u.test(signatureOutput),
      "Unexpected QA/debug APK signer",
    );
  }
}

process.stdout.write(`Android policy and sync verified (${distFiles.size} files).\n`);
