import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const dockerfile = readFileSync(resolve(process.cwd(), "Dockerfile"), "utf8");
const stages = dockerfile.split(/^FROM /m).slice(1);
const entrypoint = readFileSync(resolve(process.cwd(), "deploy/start.mjs"), "utf8");

describe("segurança da imagem Docker", () => {
  it("fixa o Node de build e usa somente a base mínima Debian na execução", () => {
    expect(dockerfile).toMatch(/^ARG NODE_IMAGE=node:\d+\.\d+\.\d+-trixie-slim$/m);
    expect(stages).toHaveLength(4);
    expect(stages.slice(0, 3).every((stage) => stage.startsWith("${NODE_IMAGE} AS "))).toBe(true);
    expect(stages[3]).toMatch(
      /^gcr\.io\/distroless\/cc-debian13:nonroot@sha256:[a-f0-9]{64} AS runner/,
    );
    expect(dockerfile).not.toMatch(/alpine|apk add|busybox/i);
  });

  it("atualiza os pacotes Debian em cada estágio e inclui TLS sem desativar verificações", () => {
    for (const stage of stages.slice(0, 3)) {
      expect(stage.indexOf("apt-get update")).toBeGreaterThan(-1);
      expect(stage.indexOf("apt-get upgrade -y")).toBeGreaterThan(stage.indexOf("apt-get update"));
      expect(stage).toContain("--no-install-recommends ca-certificates openssl");
      expect(stage).toContain("rm -rf /var/lib/apt/lists/*");
    }
    expect(dockerfile).not.toMatch(/--allow-unauthenticated|--no-check-certificate|trusted=yes/);
  });

  it("mantém execução sem privilégios, dependências de produção e a inicialização com migração", () => {
    const runner = stages[3];
    expect(runner).toMatch(/^USER 1001:1001$/m);
    expect(stages[2]).toContain("npm ci --omit=dev");
    expect(runner).toContain(
      "COPY --from=production-dependencies /usr/local/bin/node /usr/local/bin/node",
    );
    expect(runner).not.toMatch(/\bnpm\b|\bperl\b|\btar\b|^RUN /m);
    expect(runner).toContain('CMD ["node", "start.mjs"]');
    expect(entrypoint).toContain('"migrate", "deploy"');
    expect(entrypoint).toContain("if (migration.status !== 0) process.exit");
    expect(entrypoint).toContain('await import("next/dist/bin/next")');
  });
});
