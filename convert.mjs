import sharp from "sharp";

await sharp("DSC00570.JPG")
  .jpeg({ quality: 100 })
  .toFile("DSC00570_real.jpg");

console.log("Converted to real JPEG");