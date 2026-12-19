"""Provider wire schema, adapted to the supported Structured Outputs subset.

Use nested anyOf unions rather than discriminators/oneOf, and homogeneous
three-element arrays rather than JSON Schema tuple prefixItems. The result is
still validated with the common action schema before leaving the backend.
"""
from typing import Literal
from .schemas import Strict, Kind, Color, Number, ID, Select, Scale, Paint, TargetAction, Reset
from pydantic import Field

class ProviderCreate(Strict):
    type: Literal['create']
    kind: Kind
    color: Color
    count: int = Field(ge=1, le=10)

class ProviderMove(Strict):
    type: Literal['move', 'rotate']
    targetId: ID
    delta: list[Number] = Field(min_length=3, max_length=3)

class ProviderPlan(Strict):
    operations: list[ProviderCreate | Select | ProviderMove | Scale | Paint | TargetAction | Reset] = Field(max_length=30)
    confidence: float = Field(ge=0, le=1, allow_inf_nan=False)
    clarification: str | None = Field(max_length=500)
