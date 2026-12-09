import { describe, expect, it } from "vitest";
import { generateSecretSantaAssignments } from "@/server/domain/secret-santa";

const ids = (count: number) => Array.from({ length: count }, (_, index) => `participant-${index}`);

describe("sorteio de amigo secreto", () => {
  it.each([2, 3, 17, 1000])(
    "cada uma das %i pessoas dá e recebe exatamente uma vez, sem tirar a si mesma",
    (count) => {
      const participants = ids(count);
      const original = [...participants];
      for (let attempt = 0; attempt < 12; attempt++) {
        const result = generateSecretSantaAssignments(participants);
        expect(result).toHaveLength(count);
        expect(result.map((pair) => pair.giverId).sort()).toEqual([...participants].sort());
        expect(result.map((pair) => pair.recipientId).sort()).toEqual([...participants].sort());
        expect(result.every((pair) => pair.giverId !== pair.recipientId)).toBe(true);
      }
      expect(participants).toEqual(original);
    },
  );

  it("com três participantes só produz uma das duas permutações válidas", () => {
    const allowed = new Set(["b,c,a", "c,a,b"]);
    for (let attempt = 0; attempt < 64; attempt++) {
      const result = generateSecretSantaAssignments(["a", "b", "c"]);
      const byGiver = new Map(result.map((pair) => [pair.giverId, pair.recipientId]));
      expect(allowed.has(["a", "b", "c"].map((id) => byGiver.get(id)).join(","))).toBe(true);
    }
  });

  it("recusa inscrições duplicadas e grupos sem distribuição válida", () => {
    for (const participants of [[], ["alone"], ["same", "same"], ["valid", " "], ids(1001)]) {
      expect(() => generateSecretSantaAssignments(participants)).toThrow();
    }
  });
});
