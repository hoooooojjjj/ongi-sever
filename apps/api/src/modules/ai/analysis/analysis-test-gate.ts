import { Injectable } from "@nestjs/common";
import { ServiceError } from "../../../platform/common/service-error";
@Injectable()
export class AnalysisTestGate {
  private busy = false;
  acquire() {
    if (this.busy) throw new ServiceError("ANALYSIS_BUSY");
    this.busy = true;
    return () => {
      this.busy = false;
    };
  }
}
