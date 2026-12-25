"""Time controls shared by friend matches and tournaments."""

from pydantic import BaseModel, ConfigDict, Field, model_validator


class MatchTiming(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")
    ready_seconds: int = Field(default=300, ge=0, le=86400, strict=True)
    turn_seconds: int | None = Field(default=60, gt=0, le=86400, strict=True)
    bank_seconds: int | None = Field(default=600, gt=0, le=86400, strict=True)
    increment_seconds: int = Field(default=0, ge=0, le=3600, strict=True)
    delay_seconds: int = Field(default=0, ge=0, le=3600, strict=True)

    @model_validator(mode="after")
    def validate_clocks(self):
        if self.turn_seconds is None and self.bank_seconds is None:
            raise ValueError("Set a turn limit, a time bank, or both")
        if self.increment_seconds and self.delay_seconds:
            raise ValueError("Choose increment or delay")
        if self.bank_seconds is None and (self.increment_seconds or self.delay_seconds):
            raise ValueError("Extra time requires a time bank")
        return self
