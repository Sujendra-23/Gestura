import {
  applyOperations,
  colors,
  destructive,
  type Intent,
  type Operation,
  type SceneState,
} from "./schema";
const fail = (clarification: string): Intent => ({
  operations: [],
  confidence: 0,
  clarification,
  requiresConfirmation: false,
  engine: "local",
});
export function parseLocal(text: string, input: SceneState): Intent {
  if (!text.trim() || text.length > 2000)
    return fail("Enter a command of up to 2,000 characters.");
  let state = structuredClone(input);
  const operations: Operation[] = [];
  const clauses = text
    .toLowerCase()
    .replace(/[!?]|\.(?!\d)/g, "")
    .split(/\s*(?:,|\band\b|\bthen\b)\s*/)
    .filter(Boolean);
  for (const clause of clauses) {
    let op: Operation | undefined;
    const color = Object.entries(colors).find(([name]) =>
      new RegExp(`\\b${name}\\b`).test(clause),
    )?.[1];
    const kind = clause.match(/\b(cube|sphere|cylinder)s?\b/)?.[1] as
      "cube" | "sphere" | "cylinder" | undefined;
    if (/^(create|add|spawn|make)\b/.test(clause) && kind) {
      const countText = clause.match(
        /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/,
      )?.[1];
      const words = [
        "one",
        "two",
        "three",
        "four",
        "five",
        "six",
        "seven",
        "eight",
        "nine",
        "ten",
      ];
      const count = countText
        ? Number(countText) || words.indexOf(countText) + 1
        : 1;
      op = { type: "create", kind, count, ...(color ? { color } : {}) };
    } else if (/^(reset|clear)( the)? scene$/.test(clause)) {
      op = { type: "reset" };
    } else {
      let targetId = state.selectedId;
      const exact = state.objects.find(
        (o) =>
          clause.includes(o.id.toLowerCase()) ||
          clause.includes(o.name.toLowerCase()),
      );
      if (exact) targetId = exact.id;
      else if (kind) {
        const matches = state.objects.filter((o) => o.kind === kind);
        const ordinal = clause.match(/\b(first|second|third|\d+)\b/)?.[1];
        if (ordinal) {
          const index = ["first", "second", "third"].includes(ordinal)
            ? ["first", "second", "third"].indexOf(ordinal)
            : Number(ordinal) - 1;
          targetId = matches[index]?.id ?? null;
        } else if (matches.length === 1) targetId = matches[0].id;
        else if (!matches.some((o) => o.id === targetId))
          return fail(`Which ${kind}? Select an object or use its name.`);
      }
      if (!targetId)
        return fail("Which object? Select or point at an object first.");
      if (/^(select|choose|pick)\b/.test(clause))
        op = { type: "select", targetId };
      else if (/\b(delete|remove)\b/.test(clause))
        op = { type: "delete", targetId };
      else if (/\b(duplicate|copy|clone)\b/.test(clause))
        op = { type: "duplicate", targetId };
      else if (/\b(move|shift|translate)\b/.test(clause)) {
        const amount = Number(clause.match(/\b(\d+(?:\.\d+)?)\b/)?.[1] ?? 1);
        const delta: [number, number, number] = [0, 0, 0];
        if (/\bleft\b/.test(clause)) delta[0] = -amount;
        else if (/\bright\b/.test(clause)) delta[0] = amount;
        else if (/\bup\b/.test(clause)) delta[1] = amount;
        else if (/\bdown\b/.test(clause)) delta[1] = -amount;
        else if (/\b(forward|forwards)\b/.test(clause)) delta[2] = -amount;
        else if (/\b(back|backward|backwards)\b/.test(clause))
          delta[2] = amount;
        else
          return fail(
            "Which direction: left, right, up, down, forward, or back?",
          );
        op = { type: "move", targetId, delta };
      } else if (/\b(rotate|turn|spin)\b/.test(clause)) {
        const degrees = Number(clause.match(/\b(\d+(?:\.\d+)?)\b/)?.[1] ?? 45);
        const delta: [number, number, number] = [0, 0, 0];
        delta[/\bx\b/.test(clause) ? 0 : /\bz\b/.test(clause) ? 2 : 1] =
          (degrees * Math.PI) / 180;
        op = { type: "rotate", targetId, delta };
      } else if (
        /\b(big|bigger|larger|size|scale|small|smaller|shrink|grow|double|twice|reduce|half)\b/.test(
          clause,
        )
      ) {
        const factor = /\b(smaller|small|shrink|reduce|half)\b/.test(clause)
          ? 0.5
          : Number(clause.match(/\b(\d+(?:\.\d+)?)\b/)?.[1] ?? 2);
        op = { type: "scale", targetId, factor };
      } else if (color && /\b(color|colour|paint|make|change)\b/.test(clause))
        op = { type: "color", targetId, color };
    }
    if (!op)
      return fail(
        `I couldn't interpret “${clause}”. Try “create a cube” or “move it left”.`,
      );
    try {
      state = applyOperations(state, [op]);
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Invalid operation");
    }
    operations.push(op);
  }
  return {
    operations,
    confidence: 0.96,
    clarification: null,
    requiresConfirmation: destructive(operations),
    engine: "local",
  };
}
