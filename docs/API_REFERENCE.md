# API reference

Start the API from `apps/api` using `.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000`. Open http://127.0.0.1:8000/docs for generated OpenAPI with complete schemas.

`GET /api/health` returns `{ "status": "ok", "openaiConfigured": false }` when no key is configured.

`POST /api/interpret` accepts:

```json
{
  "transcript": "Make it blue",
  "scene": {
    "selectedId": "cube-1",
    "objects": [
      {
        "id": "cube-1",
        "name": "Cube 01",
        "kind": "cube",
        "position": [0, 1, 0],
        "rotation": [0, 0, 0],
        "scale": [1, 1, 1],
        "color": "#a7c8ae"
      }
    ]
  },
  "recentContext": []
}
```

A successful structured response has `operations`, `confidence` in [0,1], nullable `clarification`, recomputed `requiresConfirmation`, and `engine: "openai"`. Example operation: `{ "type": "color", "targetId": "cube-1", "color": "#739bc9" }`. A clarification strips all operations. IDs must come from the scene. Extra fields are forbidden. The server never changes scene state.

| Operation | Parameters                                                             |
| --------- | ---------------------------------------------------------------------- |
| create    | kind: cube/sphere/cylinder; optional color, optional count 1–10        |
| select    | targetId: existing ID or null                                          |
| move      | targetId, delta: [x,y,z] relative world units                          |
| rotate    | targetId, delta: [x,y,z] radians                                       |
| scale     | targetId, factor: 0.1–10; resulting scale must also be 0.1–10          |
| color     | targetId, color: six-digit hexadecimal RGB                             |
| duplicate | targetId                                                               |
| delete    | targetId; confirmation required on client execution                    |
| reset     | confirmation required on client execution                              |
| update    | SDK-only targetId + partial name/position/rotation/scale/color changes |

Coordinates and radians are bounded to [-50,50]. The SDK caps scenes at 100 objects, plans at 30 operations, and validates resulting transforms. The frontend accepts any valid six-digit RGB color; local language color names use the exported `colors` palette. The backend has no arbitrary action registration endpoint.

Errors: 413 body >64 KiB, 422 schema/scene validation failure, 429 quota/provider limit, 502 invalid/unavailable provider, 503 missing credential, 504 deadline exceeded. Missing key does not create a fake OpenAI response; the frontend explicitly falls back to its local parser. Requests are limited to 2,000 transcript characters, 100 scene objects and 10 recent strings of up to 300 characters.

Environment: `OPENAI_API_KEY` and optional `OPENAI_MODEL`. Keys stay in the backend and ignored `.env` files. The existing workspace root environment is untouched. No audio or image bytes are accepted by the endpoint.

OpenAI wire requests use the official Responses API with `store=False`. The provider returns only operations, confidence and clarification. The server stamps the engine and derives confirmation requirements. Nested provider schemas use `anyOf` and fixed-length homogeneous numeric arrays before conversion to the internal tuple-based action models. Refusals, missing parsed output and invalid/incomplete responses fail safely.
