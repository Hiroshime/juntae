import { beforeEach, describe, expect, it, vi } from "vitest";
import { sendSmtpMessage } from "@/server/email/smtp-sender";

const mocks = vi.hoisted(() => ({
  lookup: vi.fn(),
  resolve4: vi.fn(),
  resolve6: vi.fn(),
  transport: vi.fn(),
}));
vi.mock("node:dns/promises", () => ({
  lookup: mocks.lookup,
  Resolver: class {
    resolve4 = mocks.resolve4;
    resolve6 = mocks.resolve6;
  },
}));
vi.mock("nodemailer", () => ({ default: { createTransport: mocks.transport } }));

const message = {
  host: "smtp.gmail.com",
  port: 587 as const,
  secure: false,
  username: "user",
  password: "test",
  fromName: "Grupo",
  fromEmail: "a@example.org",
  replyTo: null,
  to: "b@example.org",
  subject: "Teste",
  text: "Teste",
  html: "Teste",
};

describe("resolução de DNS para SMTP", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.lookup.mockRejectedValue({ code: "EAI_AGAIN" });
    mocks.resolve6.mockRejectedValue({ code: "ENODATA" });
    mocks.transport.mockReturnValue({ sendMail: vi.fn(), close: vi.fn() });
  });

  it("recupera a consulta usando o DNS local e mantém a validação TLS no nome original", async () => {
    mocks.resolve4.mockResolvedValue(["142.250.0.109"]);
    await sendSmtpMessage(message);
    expect(mocks.resolve4).toHaveBeenCalledWith(message.host);
    expect(mocks.transport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: "142.250.0.109",
        requireTLS: true,
        tls: expect.objectContaining({ servername: message.host, rejectUnauthorized: true }),
      }),
    );
  });

  it("prefere IPv4 quando disponível sem repetir uma consulta bem-sucedida", async () => {
    mocks.lookup.mockResolvedValue([
      { address: "2607:f8b0:4004:c1b::6d" },
      { address: "142.250.0.109" },
    ]);
    await sendSmtpMessage(message);
    expect(mocks.transport).toHaveBeenCalledWith(
      expect.objectContaining({ host: "142.250.0.109" }),
    );
    expect(mocks.resolve4).not.toHaveBeenCalled();
  });

  it("bloqueia respostas privadas em qualquer consulta", async () => {
    mocks.lookup.mockResolvedValueOnce([{ address: "127.0.0.1" }]);
    await expect(sendSmtpMessage(message)).rejects.toMatchObject({ code: "UNSAFE_SMTP_HOST" });
    expect(mocks.resolve4).not.toHaveBeenCalled();
    mocks.resolve4.mockResolvedValue(["142.250.0.109"]);
    mocks.resolve6.mockResolvedValue(["::1"]);
    await expect(sendSmtpMessage(message)).rejects.toMatchObject({ code: "UNSAFE_SMTP_HOST" });
    expect(mocks.transport).not.toHaveBeenCalled();
  });

  it.each([
    ["ETIMEOUT", "SMTP_DNS_UNAVAILABLE"],
    ["ENOTFOUND", "SMTP_DNS_FAILED"],
  ])("distingue %s sem tentar enviar", async (code, expected) => {
    mocks.resolve4.mockRejectedValue({ code });
    await expect(sendSmtpMessage(message)).rejects.toMatchObject({ code: expected });
    expect(mocks.transport).not.toHaveBeenCalled();
  });
});
