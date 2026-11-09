import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { CONFIG, PROVIDER } from "../../../platform/common/tokens";
import { ServiceError } from "../../../platform/common/service-error";
import { OcrConfig } from "./ocr.config";
import { ImageProcessor } from "./image.processor";
import { ImageInfo, OcrProvider, OcrResult } from "./ocr.types";
const pause = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

@Injectable()
export class OcrService {
  private busy = false;
  private lastCall = 0;
  constructor(
    @Inject(CONFIG) private readonly config: OcrConfig,
    @Inject(PROVIDER) private readonly provider: OcrProvider,
    @Inject(ImageProcessor) private readonly images: ImageProcessor,
  ) {}

  // Stateless entry point for a single image. Does not store the image or result.
  async recognize(image: Buffer) {
    if (!image) throw new BadRequestException("FILE_REQUIRED");
    const prepared = await this.images.prepare(image);
    const requestId = randomUUID();
    const result = await this.recognizePrepared(
      prepared.processed,
      requestId,
      prepared.info,
    );
    return { requestId, imageInfo: prepared.info, result };
  }

  // Existing workers reuse their already-prepared PNG without processing it twice.
  async recognizePrepared(
    image: Buffer,
    pageId: string,
    imageInfo: ImageInfo,
    beforeCall?: () => Promise<boolean>,
  ): Promise<OcrResult> {
    // A single shared slot bounds billed calls from both workers and the direct API.
    // Reject concurrent work instead of creating an unbounded in-memory queue.
    if (this.busy) throw new ServiceError("OCR_BUSY", true);
    this.busy = true;
    try {
      await pause(
        Math.max(
          0,
          this.config.PROVIDER_MIN_INTERVAL_MS - (Date.now() - this.lastCall),
        ),
      );
      // Workers renew their lease after waiting and immediately before external I/O.
      if (beforeCall && !(await beforeCall()))
        throw new ServiceError("WORKER_LEASE_LOST");
      this.lastCall = Date.now();
      const result = await this.provider.recognize(image, pageId);
      const warnings = [
        ...new Set([...imageInfo.warnings, ...result.warnings]),
      ];
      let quality = result.quality;
      if (imageInfo.warnings.length && quality === "unverified")
        quality = "needs_review";
      if (
        imageInfo.warnings.includes("LOW_RESOLUTION") &&
        imageInfo.warnings.includes("POSSIBLE_BLUR")
      )
        quality = "recapture_required";
      return { ...result, warnings, quality };
    } finally {
      this.busy = false;
    }
  }
}
