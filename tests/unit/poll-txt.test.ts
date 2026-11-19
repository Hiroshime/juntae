import { describe, expect, it } from "vitest";
import { parsePollOptionsTxt, validatePollTxtSelection, MAX_POLL_TXT_BYTES } from "@/lib/polls/txt";
import { createPollSchema } from "@/lib/validation/poll";
const bytes = (text: string) => new TextEncoder().encode(text);
const parse = (text: string, dates = false) =>
  parsePollOptionsTxt(bytes(text), "opcoes.txt", dates);
describe("TXT de opções de votação", () => {
  it("aceita UTF-8 com BOM, quebras Windows, espaços, comentários e marcadores opcionais", () => {
    expect(parse("\uFEFF# Almoço\r\n\r\n  Churrasco  \r\n- Macarrão\r\n• Yakisoba\r\n")).toEqual([
      "Churrasco",
      "Macarrão",
      "Yakisoba",
    ]);
    expect(parsePollOptionsTxt(bytes("Café\rPizza"), "OPCOES.TXT")).toEqual(["Café", "Pizza"]);
  });
  it("trata o conteúdo como rótulo, sem executar HTML ou interpretar separadores", () => {
    expect(parse("<script>alert(1)</script>\nPizza | Massa fina")).toEqual([
      "<script>alert(1)</script>",
      "Pizza | Massa fina",
    ]);
  });
  it("informa a linha de opções vazias, repetidas e longas", () => {
    expect(() => parse("# início\nChurrasco\n churrasco ")).toThrow(/Linha 3.*repetida/);
    expect(() => parse("Bom\n" + "x".repeat(161))).toThrow(/Linha 2/);
    expect(() => parse("-\nPizza")).toThrow(/Linha 1/);
    expect(parse("x".repeat(160))).toHaveLength(1);
  });
  it("recusa arquivos vazios, binários, codificação inválida, extensão e tamanho", () => {
    for (const text of ["", "\n # só comentário\n", "abc\u0000def"])
      expect(() => parse(text)).toThrow();
    expect(() => parsePollOptionsTxt(bytes("Pizza"), "opcoes.csv")).toThrow(/\.txt/);
    expect(() => parsePollOptionsTxt(new Uint8Array([0xff, 0xfe, 0x41, 0]), "file.txt")).toThrow(
      /UTF-8/,
    );
    expect(() => parsePollOptionsTxt(new Uint8Array(MAX_POLL_TXT_BYTES + 1), "file.txt")).toThrow(
      /64 KB/,
    );
  });
  it("limita a 20 e valida duplicatas e espaço disponível na pergunta de destino", () => {
    const labels = Array.from({ length: 20 }, (_, i) => `Opção ${i}`);
    expect(parse(labels.join("\n"))).toHaveLength(20);
    expect(() => parse([...labels, "Extra"].join("\n"))).toThrow(/20/);
    expect(() => validatePollTxtSelection([" cinema "], ["Cinema"])).toThrow(/já existe/);
    expect(() => validatePollTxtSelection(["Nova"], labels)).toThrow(/espaço para 0/);
    expect(() => validatePollTxtSelection(["Nova"], ["Cinema"], 20)).toThrow(/espaço para 0/);
    expect(() => validatePollTxtSelection(["Nova"], ["Cinema"])).not.toThrow();
  });
  it("valida datas civis e informa o formato na linha problemática", () => {
    expect(parse("2030-02-28\n2030-03-01", true)).toEqual(["2030-02-28", "2030-03-01"]);
    for (const value of ["2030-02-30", "28/02/2030", "2030-2-28"])
      expect(() => parse(value, true)).toThrow(/Linha 1.*AAAA-MM-DD/);
  });
  it("valida passado no fuso persistido e intervalo combinado com datas anteriores", () => {
    const now = new Date("2030-01-02T01:00:00Z");
    expect(() =>
      validatePollTxtSelection(["2030-01-01"], [], 0, true, "America/Sao_Paulo", now),
    ).not.toThrow();
    expect(() => validatePollTxtSelection(["2030-01-01"], [], 0, true, "UTC", now)).toThrow(
      /passado/,
    );
    expect(() =>
      validatePollTxtSelection(["2032-01-01"], ["2030-01-02"], 1, true, "UTC", now),
    ).toThrow(/367/);
  });
  it("o resultado usa a mesma validação de criação para escolhas simples, múltiplas e perguntas", () => {
    const options = parse("Churrasco\nMacarrão");
    const base = { title: "Refeições", description: "", closesAt: null };
    for (const type of ["SINGLE_CHOICE", "MULTIPLE_CHOICE"] as const)
      expect(createPollSchema.safeParse({ ...base, type, options }).success).toBe(true);
    expect(
      createPollSchema.safeParse({
        ...base,
        type: "GROUPED",
        questions: [
          { title: "Almoço", type: "SINGLE_CHOICE", options },
          { title: "Jantar", type: "MULTIPLE_CHOICE", options },
        ],
      }).success,
    ).toBe(true);
  });
});
