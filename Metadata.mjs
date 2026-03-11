// file: tools/write-image-metadata.mjs
/**
 * Write metadata into an image file (EXIF/IPTC/XMP) using ExifTool.
 *
 * Install:
 *   npm i exiftool-vendored yargs
 *
 * Usage:
 *   node tools/write-image-metadata.mjs --in photo.jpg --out photo.tagged.jpg --meta meta.json
 *
 * meta.json example:
 * {
 *   "title": "My Photo",
 *   "description": "Yerevan sunset",
 *   "artist": "Your Name",
 *   "copyright": "© 2026 Your Name",
 *   "keywords": ["armenia", "yerevan", "sunset"],
 *   "gps": { "lat": 40.1872, "lon": 44.5152, "alt": 985 },
 *   "dateTimeOriginal": "2026-03-01T18:30:00+04:00"
 * }
 */

import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import yargs from "yargs/yargs";
import { hideBin } from "yargs/helpers";
import { exiftool } from "exiftool-vendored";

function isFiniteNumber(x) {
  return typeof x === "number" && Number.isFinite(x);
}

function toExiftoolDate(s) {
  // Accept ISO strings; ExifTool usually understands many formats.
  // We keep as-is if provided.
  return typeof s === "string" && s.trim() ? s.trim() : undefined;
}

function buildTags(meta) {
  const tags = {};

  // ----------------------------
  // Standard EXIF GPS
  // ----------------------------
  if (isFiniteNumber(meta.GPSLatitude) && isFiniteNumber(meta.GPSLongitude)) {
    tags["EXIF:GPSLatitude"] = meta.GPSLatitude;
    tags["EXIF:GPSLongitude"] = meta.GPSLongitude;
    tags["XMP:GPSLatitude"] = meta.GPSLatitude;
    tags["XMP:GPSLongitude"] = meta.GPSLongitude;
  }

  if (isFiniteNumber(meta.GPSAltitude)) {
    tags["EXIF:GPSAltitude"] = meta.GPSAltitude;
    tags["XMP:GPSAltitude"] = meta.GPSAltitude;
  }

  // ----------------------------
  // DJI Drone Attitude (XMP namespace)
  // ----------------------------
  if (isFiniteNumber(meta.FlightPitchDegree)) {
    tags["XMP-drone-dji:FlightPitchDegree"] = meta.FlightPitchDegree;
  }

  if (isFiniteNumber(meta.FlightRollDegree)) {
    tags["XMP-drone-dji:FlightRollDegree"] = meta.FlightRollDegree;
  }

  if (isFiniteNumber(meta.FlightYawDegree)) {
    tags["XMP-drone-dji:FlightYawDegree"] = meta.FlightYawDegree;
  }

  if (isFiniteNumber(meta.GimbalPitchDegree)) {
    tags["XMP-drone-dji:GimbalPitchDegree"] = meta.GimbalPitchDegree;
  }

  if (isFiniteNumber(meta.GimbalRollDegree)) {
    tags["XMP-drone-dji:GimbalRollDegree"] = meta.GimbalRollDegree;
  }

  if (isFiniteNumber(meta.GimbalYawDegree)) {
    tags["XMP-drone-dji:GimbalYawDegree"] = meta.GimbalYawDegree;
  }

  if (typeof meta.GimbalMode === "string") {
    tags["XMP-drone-dji:GimbalMode"] = meta.GimbalMode;
  }

  if (isFiniteNumber(meta.AbsoluteAltitude)) {
    tags["XMP-drone-dji:AbsoluteAltitude"] = meta.AbsoluteAltitude;
  }

  // ----------------------------
  // General Info
  // ----------------------------
  if (typeof meta.DroneModel === "string") {
    tags["XMP:Model"] = meta.DroneModel;
  }

  if (typeof meta.AppName === "string") {
    tags["XMP:CreatorTool"] = meta.AppName;
  }

  if (typeof meta.UserComment === "string") {
    tags["EXIF:UserComment"] = meta.UserComment;
  }

  // ----------------------------
  // Extra passthrough (keeps all your fields safe)
  // ----------------------------
  for (const [k, v] of Object.entries(meta)) {
    if (!tags[k] && v !== undefined && (typeof v === "string" || typeof v === "number")) {
      tags[`XMP:${k}`] = v;
    }
  }

  return tags;
}

async function fileExists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const argv = await yargs(hideBin(process.argv))
    .option("in", { type: "string", demandOption: true, describe: "Input image path" })
    .option("out", { type: "string", demandOption: true, describe: "Output image path" })
    .option("meta", { type: "string", demandOption: true, describe: "Metadata JSON path" })
    .strict()
    .help().argv;

  const inPath = path.resolve(argv.in);
  const outPath = path.resolve(argv.out);
  const metaPath = path.resolve(argv.meta);

  if (!(await fileExists(inPath))) throw new Error(`Input not found: ${inPath}`);
  if (!(await fileExists(metaPath))) throw new Error(`Meta JSON not found: ${metaPath}`);

  const metaRaw = await fs.readFile(metaPath, "utf8");
  let meta;
  try {
    meta = JSON.parse(metaRaw);
  } catch (e) {
    throw new Error(`Invalid JSON in ${metaPath}: ${e.message}`);
  }

  const tags = buildTags(meta);
  if (!Object.keys(tags).length) {
    throw new Error("No valid metadata fields found in meta.json");
  }

  await fs.mkdir(path.dirname(outPath), { recursive: true });
  await fs.copyFile(inPath, outPath);

  try {
    await exiftool.write(outPath, tags, ["-overwrite_original"]);
  } finally {
    await exiftool.end();
  }

  console.log("✅ Done");
  console.log("Input :", inPath);
  console.log("Output:", outPath);
  console.log("Tags written:", Object.keys(tags));
}

main().catch((err) => {
  console.error("❌ Error:", err?.message ?? err);
  process.exitCode = 1;
});