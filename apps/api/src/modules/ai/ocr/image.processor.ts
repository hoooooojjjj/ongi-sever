import {
  Injectable,
  Inject,
  BadRequestException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from "@nestjs/common";
import sharp from "sharp";
import { OcrConfig } from "./ocr.config";
import { CONFIG } from "../../../platform/common/tokens";
import { ImageInfo } from "./ocr.types";
@Injectable()
export class ImageProcessor {
  constructor(@Inject(CONFIG) private c: OcrConfig) {}
  async prepare(
    b: Buffer,
  ): Promise<{ original: Buffer; processed: Buffer; info: ImageInfo }> {
    if (!b.length || b.length > this.c.MAX_FILE_BYTES)
      throw new PayloadTooLargeException("FILE_SIZE_LIMIT");
    const png = b
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const jpg = b[0] === 255 && b[1] === 216 && b[2] === 255;
    if (!png && !jpg) throw new UnsupportedMediaTypeException("JPEG_PNG_ONLY");
    try {
      const image = sharp(b, {
        limitInputPixels: this.c.MAX_IMAGE_PIXELS,
        failOn: "warning",
      });
      const m = await image.metadata();
      if (
        !m.width ||
        !m.height ||
        (m.pages ?? 1) > 1 ||
        !["png", "jpeg"].includes(m.format ?? "")
      )
        throw new Error("invalid");
      if (m.width * m.height > this.c.MAX_IMAGE_PIXELS)
        throw new PayloadTooLargeException("IMAGE_PIXEL_LIMIT");
      // Sharp removes metadata by default. Original bytes remain separate and private.
      const { data, info } = await image
        .autoOrient()
        .png()
        .toBuffer({ resolveWithObject: true });
      if (data.length > this.c.MAX_OCR_BYTES)
        throw new PayloadTooLargeException("OCR_IMAGE_SIZE_LIMIT");
      const { data: gray, info: g } = await sharp(data)
        .resize({
          width: 512,
          height: 512,
          fit: "inside",
          withoutEnlargement: true,
        })
        .flatten({ background: "#ffffff" })
        .greyscale()
        .raw()
        .toBuffer({ resolveWithObject: true });
      let bright = 0,
        dark = 0,
        sum = 0,
        sq = 0,
        n = 0;
      for (const v of gray) {
        if (v >= 250) bright++;
        if (v <= 5) dark++;
      }
      for (let y = 1; y < g.height - 1; y++)
        for (let x = 1; x < g.width - 1; x++) {
          const i = y * g.width + x;
          const l =
            4 * gray[i] -
            gray[i - 1] -
            gray[i + 1] -
            gray[i - g.width] -
            gray[i + g.width];
          sum += l;
          sq += l * l;
          n++;
        }
      const warnings: string[] = [];
      if (Math.min(info.width, info.height) < this.c.MIN_SHORT_EDGE)
        warnings.push("LOW_RESOLUTION");
      if (n && sq / n - (sum / n) ** 2 < this.c.BLUR_VARIANCE_THRESHOLD)
        warnings.push("POSSIBLE_BLUR");
      if (
        bright / gray.length > this.c.EXPOSURE_FRACTION ||
        dark / gray.length > this.c.EXPOSURE_FRACTION
      )
        warnings.push("POSSIBLE_EXPOSURE");
      return {
        original: b,
        processed: data,
        info: {
          original: {
            width: m.width,
            height: m.height,
            orientation: m.orientation ?? 1,
            format: m.format!,
          },
          processed: { width: info.width, height: info.height, format: "png" },
          transform: {
            operation: "exif_auto_orient",
            exifOrientation: m.orientation ?? 1,
            resize: false,
            crop: false,
          },
          warnings,
        },
      };
    } catch (e) {
      if (e instanceof PayloadTooLargeException) throw e;
      if (e instanceof Error && /pixel limit/i.test(e.message))
        throw new PayloadTooLargeException("IMAGE_PIXEL_LIMIT");
      throw new BadRequestException("CORRUPT_IMAGE");
    }
  }
}
