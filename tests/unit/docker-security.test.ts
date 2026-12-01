import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const dockerfile = readFileSync(resolve(process.cwd(), "Dockerfile"), "utf8");
const stages = dockerfile.split(/^FROM /m).slice(1);

describe("segurança da imagem Docker", () => {
  it("fixa a versão da base Debian e a compartilha entre os três estágios, sem BusyBox/Alpine", () => {
    expect(dockerfile).toMatch(/^ARG NODE_IMAGE=node:\d+\.\d+\.\d+-trixie-slim$/m);
    expect(stages).toHaveLength(3);
    expect(stages.every((stage) => stage.startsWith("${NODE_IMAGE} AS "))).toBe(true);
    expect(dockerfile).not.toMatch(/alpine|apk add|busybox/i);
  });

  it("atualiza os pacotes Debian em cada estágio e inclui TLS sem desativar verificações", () => {
    for (const stage of stages) {
      expect(stage.indexOf("apt-get update")).toBeGreaterThan(-1);
      expect(stage.indexOf("apt-get upgrade -y")).toBeGreaterThan(stage.indexOf("apt-get update"));
      expect(stage).toContain("--no-install-recommends ca-certificates openssl");
      expect(stage).toContain("rm -rf /var/lib/apt/lists/*");
    }
    expect(dockerfile).not.toMatch(/--allow-unauthenticated|--no-check-certificate|trusted=yes/);
  });

  it("mantém execução sem privilégios, dependências de produção e a inicialização com migração", () => {
    const runner = stages[2];
    expect(runner).toContain("--uid 1001 --gid nodejs");
    expect(runner).toMatch(/^USER nextjs$/m);
    expect(runner).toContain("npm ci --omit=dev");
    expect(runner).toContain("rm -rf /usr/local/lib/node_modules/npm");
    expect(runner).toContain("prisma migrate deploy && exec node_modules/.bin/next start");
  });
});
