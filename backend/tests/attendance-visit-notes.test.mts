import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { VisitClockInDto, MorningClockInDto, EveningClockOutDto } from "../src/modules/attendance/dto.mts";

describe("Attendance VisitClockInDto internalNote", () => {
  it("accepts optional internalNote, trims whitespace, and normalizes blank to null", () => {
    const trimmed = VisitClockInDto.parse({
      placeName: "Customer HQ",
      internalNote: "  Follow up on router replacement  ",
    });
    assert.equal(trimmed.internalNote, "Follow up on router replacement");

    const blank = VisitClockInDto.parse({
      placeName: "Customer HQ",
      internalNote: "   \n\t  ",
    });
    assert.equal(blank.internalNote, null);

    const omitted = VisitClockInDto.parse({
      placeName: "Customer HQ",
    });
    assert.equal(omitted.internalNote, undefined);
  });

  it("rejects internalNote exceeding 2000 characters", () => {
    assert.throws(() =>
      VisitClockInDto.parse({
        placeName: "Customer HQ",
        internalNote: "a".repeat(2001),
      }),
    );
  });

  it("does not accept internalNote on MorningClockInDto or EveningClockOutDto", () => {
    const morning = MorningClockInDto.parse({
      placeName: "Office",
      internalNote: "should be stripped",
    }) as Record<string, unknown>;
    assert.equal("internalNote" in morning, false);

    const evening = EveningClockOutDto.parse({
      placeName: "Home",
      internalNote: "should be stripped",
    }) as Record<string, unknown>;
    assert.equal("internalNote" in evening, false);
  });
});
