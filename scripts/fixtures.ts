import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";
(async () => {
  await mkdir("fixtures", { recursive: true });
  for (let i = 1; i <= 2; i++) {
    await sharp({
      create: { width: 1000, height: 1400, channels: 3, background: "white" },
    })
      .png()
      .toFile(`fixtures/page-${i}.png`);
  }
  await writeFile(
    "fixtures/README.txt",
    "Generated blank synthetic images; mock returns fixed synthetic text. These are NOT OCR accuracy fixtures.\n",
  );
})();
