from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

class Strict(BaseModel):
    model_config = ConfigDict(extra='forbid')

Number = Annotated[float, Field(ge=-50, le=50, allow_inf_nan=False)]
Vec = tuple[Number, Number, Number]
ScaleValue = Annotated[float, Field(ge=.1, le=10, allow_inf_nan=False)]
Color = Annotated[str, StringConstraints(pattern=r'^#[0-9a-fA-F]{6}$')]
ID = Annotated[str, StringConstraints(min_length=1, max_length=80)]
Kind = Literal['cube', 'sphere', 'cylinder']

class SceneObject(Strict):
    id: ID
    name: ID
    kind: Kind
    position: Vec
    rotation: Vec
    scale: tuple[ScaleValue, ScaleValue, ScaleValue]
    color: Color

class Scene(Strict):
    objects: list[SceneObject] = Field(max_length=100)
    selectedId: ID | None

    @model_validator(mode='after')
    def valid_scene(self):
        ids = [obj.id for obj in self.objects]
        if len(ids) != len(set(ids)) or (self.selectedId and self.selectedId not in ids):
            raise ValueError('Invalid scene identifiers')
        return self

class Create(Strict):
    type: Literal['create']
    kind: Kind
    color: Color = '#a7c8ae'
    count: int = Field(default=1, ge=1, le=10)
class Select(Strict):
    type: Literal['select']
    targetId: ID | None
class Move(Strict):
    type: Literal['move', 'rotate']
    targetId: ID
    delta: Vec
class Scale(Strict):
    type: Literal['scale']
    targetId: ID
    factor: ScaleValue
class Paint(Strict):
    type: Literal['color']
    targetId: ID
    color: Color
class TargetAction(Strict):
    type: Literal['duplicate', 'delete']
    targetId: ID
class Reset(Strict):
    type: Literal['reset']
Operation = Annotated[Create | Select | Move | Scale | Paint | TargetAction | Reset, Field(discriminator='type')]

class Interpretation(Strict):
    operations: list[Operation] = Field(max_length=30)
    confidence: float = Field(ge=0, le=1, allow_inf_nan=False)
    clarification: str | None = Field(max_length=500)
    requiresConfirmation: bool
    engine: Literal['openai'] = 'openai'

class Request(Strict):
    transcript: str = Field(min_length=1, max_length=2000)
    scene: Scene
    recentContext: list[Annotated[str, StringConstraints(max_length=300)]] = Field(default_factory=list, max_length=10)

SUPPORTED = ['create', 'select', 'move', 'rotate', 'scale', 'color', 'duplicate', 'delete', 'reset']

def validate_interpretation(result: Interpretation, request: Request) -> Interpretation:
    # Revalidate SDK output even when a provider returns a constructed Pydantic instance.
    result = Interpretation.model_validate(result.model_dump())
    ids = {obj.id for obj in request.scene.objects}
    for op in result.operations:
        target = getattr(op, 'targetId', None)
        if target is not None and target not in ids:
            raise ValueError('Provider referenced an unknown object')
    if result.clarification:
        result.operations = []
    result.requiresConfirmation = any(op.type in ('delete', 'reset') for op in result.operations)
    return result
