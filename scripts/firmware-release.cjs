// Run "prepare" before compilation and "publish" only after a verified build.
const fs = require("node:fs"),
  crypto = require("node:crypto"),
  path = require("node:path");
const dir = "firmware/esp32_smart_soil/";
const keyPath = path.join(require("node:os").homedir(), ".smartsoil-signing.pem");
const header = dir + "update_key.h";
if (!fs.existsSync(keyPath)) {
  if (fs.existsSync(header) || process.argv[2] !== "prepare")
    throw Error("Restore original signing key from backup");
  const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  fs.writeFileSync(keyPath, privateKey.export({ type: "pkcs8", format: "pem" }), {
    flag: "wx",
    mode: 0o600,
  });
}
const key = fs.readFileSync(keyPath);
const pub = crypto.createPublicKey(key).export({ type: "spki", format: "pem" });
const expected = '#pragma once\nstatic const char OTA_PUBLIC_KEY[] = R"KEY(' + pub + ')KEY";\n';
if (fs.existsSync(header) && fs.readFileSync(header, "utf8").replaceAll("\r", "") !== expected)
  throw Error("Signing key mismatch");
if (process.argv[2] === "prepare") {
  fs.writeFileSync(header, expected);
  const roots = require("node:tls").rootCertificates.filter((p) =>
    /ISRG Root|GTS Root|DigiCert Global Root|Amazon Root CA|GlobalSign Root|USERTrust|Sectigo Public Server/.test(
      new crypto.X509Certificate(p).subject
    )
  );
  if (!roots.length) throw Error("Missing trust anchors");
  fs.writeFileSync(
    dir + "trust_roots.h",
    '#pragma once\nstatic const char SOIL_ROOTS[] = R"PEM(' + roots.join("\n") + '\n)PEM";\n'
  );
} else if (process.argv[2] === "publish") {
  const image = fs.readFileSync(dir + ".pio/build/esp32-s3-n16r8/firmware.bin");
  if (image[0] !== 0xe9 || !image.includes(pub) || image.includes("sk_soil_"))
    throw Error("Invalid firmware or embedded credentials");
  const sig = crypto.sign("sha256", image, key);
  if (!crypto.verify("sha256", image, pub, sig)) throw Error("Invalid signature");
  // Keep the deployed legacy 3S channel separate from 1S6P hardware.
  const channel = "esp32s3-1s6p.bin";
  if (!image.includes("/firmware/" + channel) || !image.includes("-1s6p-esp32s3"))
    throw Error("Expected Smart Soil 1S6P firmware");
  fs.writeFileSync(path.join("public/firmware", channel), Buffer.concat([sig, image]));
  console.log("Local OTA channel", channel);
  console.log("Signed firmware", image.length);
} else throw Error("Use prepare or publish");
