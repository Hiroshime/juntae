"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import {
  defaultInviteTemplate,
  renderInviteTemplate,
  type InviteTemplate,
} from "@/lib/invite-template";
import { RichText } from "@/components/rich-text";

type Community = {
  id: string;
  name: string;
  description: string | null;
  avatarUrl: string | null;
};

type Invite = {
  id: string;
  status: "ACTIVE" | "REVOKED";
  expiresAt: Date | string | null;
  maxUses: number | null;
  useCount: number;
  revokedAt: Date | string | null;
  createdAt: Date | string;
  createdBy: { name: string };
};

export function CommunitySettingsForms({
  community,
  invites,
  initialTemplate,
  adminName,
}: {
  community: Community;
  invites: Invite[];
  initialTemplate: InviteTemplate | null;
  adminName: string;
}) {
  const router = useRouter();
  const [settingsMessage, setSettingsMessage] = useState<string | null>(null);
  const [inviteMessage, setInviteMessage] = useState<{ text: string; error: boolean } | null>(null);
  function showInviteMessage(text: string, error = false) {
    setInviteMessage({ text, error });
  }
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);
  const [template, setTemplate] = useState(initialTemplate ?? defaultInviteTemplate);
  const [savedTemplate, setSavedTemplate] = useState(initialTemplate ?? defaultInviteTemplate);
  const [recipient, setRecipient] = useState("");
  const [busy, setBusy] = useState<"save" | "send" | null>(null);
  const [templateMessage, setTemplateMessage] = useState("");
  const preview = renderInviteTemplate(template, community.name, adminName);

  function changeTemplate(next: InviteTemplate) {
    setTemplate(next);
    setTemplateMessage("");
  }

  async function saveTemplate() {
    setBusy("save");
    setTemplateMessage("");
    try {
      const response = await fetch(`/api/communities/${community.id}/invites/template`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(template),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Erro ao salvar o modelo.");
      setSavedTemplate(template);
      setTemplateMessage("Modelo salvo para os administradores da comunidade.");
      router.refresh();
    } catch (error) {
      setTemplateMessage(
        error instanceof Error ? error.message : "Não foi possível salvar o modelo.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function saveCommunity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSettingsMessage(null);
    const response = await fetch(`/api/communities/${community.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))),
    });
    const data = (await response.json()) as { error?: string };
    setSettingsMessage(response.ok ? "Comunidade atualizada." : (data.error ?? "Falha ao salvar."));
    if (response.ok) router.refresh();
  }

  async function createInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setInviteMessage(null);
    setGeneratedUrl(null);
    const form = new FormData(formElement);
    const expiration = String(form.get("expiresAt") ?? "");
    const maxUses = String(form.get("maxUses") ?? "");
    const recipientEmail = String(form.get("recipientEmail") ?? "");
    setBusy("send");
    try {
      const response = await fetch(`/api/communities/${community.id}/invites`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expiresAt: expiration ? new Date(expiration).toISOString() : null,
          maxUses: maxUses ? Number(maxUses) : null,
          recipientEmail: recipientEmail || null,
          template: recipientEmail ? template : undefined,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        url?: string;
        email?: { status: "SENT" | "FAILED"; message?: string } | null;
      };
      if (!response.ok || !data.url) {
        showInviteMessage(data.error ?? "Falha ao criar convite.", true);
        return;
      }
      setGeneratedUrl(data.url);
      showInviteMessage(
        data.email?.status === "SENT"
          ? "Convite criado e enviado por e-mail. O link completo é exibido somente agora."
          : data.email?.status === "FAILED"
            ? `Convite criado, mas o e-mail falhou: ${data.email.message ?? "verifique o SMTP"}`
            : "Convite criado. O link completo é exibido somente agora.",
        data.email?.status === "FAILED",
      );
      formElement.reset();
      if (data.email?.status === "SENT") changeTemplate(savedTemplate);
      setRecipient("");
      router.refresh();
    } catch {
      showInviteMessage("O envio falhou. Confira os convites gerados antes de repetir.", true);
    } finally {
      setBusy(null);
    }
  }

  async function revokeInvite(inviteId: string) {
    const response = await fetch(`/api/communities/${community.id}/invites/${inviteId}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      const data = (await response.json()) as { error?: string };
      showInviteMessage(data.error ?? "Falha ao revogar convite.", true);
      return;
    }
    showInviteMessage("Convite revogado.");
    router.refresh();
  }

  async function copyInvite() {
    if (!generatedUrl) return;
    await navigator.clipboard.writeText(generatedUrl);
    showInviteMessage("Link copiado.");
  }

  return (
    <div className="grid grid-2 profile-grid">
      <section className="card">
        <h2>Informações da comunidade</h2>
        <p className="muted">Visíveis apenas para quem participa.</p>
        <form className="form" onSubmit={saveCommunity}>
          {settingsMessage && (
            <div
              className={settingsMessage.includes("atualizada") ? "success" : "error"}
              role={settingsMessage.includes("atualizada") ? "status" : "alert"}
            >
              {settingsMessage}
            </div>
          )}
          <div className="field">
            <label htmlFor="settings-name">Nome</label>
            <input id="settings-name" name="name" defaultValue={community.name} required />
          </div>
          <div className="field">
            <label htmlFor="settings-description">Descrição</label>
            <textarea
              id="settings-description"
              name="description"
              defaultValue={community.description ?? ""}
              rows={4}
              maxLength={1000}
            />
          </div>
          <div className="field">
            <label htmlFor="settings-avatar">URL do avatar</label>
            <input
              id="settings-avatar"
              name="avatarUrl"
              type="url"
              defaultValue={community.avatarUrl ?? ""}
            />
          </div>
          <button className="button" type="submit">
            Salvar alterações
          </button>
        </form>
      </section>

      <section className="card">
        <h2>Novo convite</h2>
        <p className="muted">
          O link permite criar uma conta ou adicionar uma conta existente. O token não é armazenado
          em texto puro e só aparece uma vez.
        </p>
        <form className="form" onSubmit={createInvite}>
          {inviteMessage && (
            <div
              className={inviteMessage.error ? "error" : "success"}
              role={inviteMessage.error ? "alert" : "status"}
            >
              {inviteMessage.text}
            </div>
          )}
          <div className="field">
            <label htmlFor="invite-recipient-email">Enviar por e-mail (opcional)</label>
            <input
              id="invite-recipient-email"
              name="recipientEmail"
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="pessoa@exemplo.com"
              type="email"
            />
            <span className="field-help">
              O convite continua sendo um link comum e não fica vinculado a este endereço.
            </span>
          </div>
          <details className="invite-template">
            <summary>Personalizar e-mail do convite</summary>
            <div className="form">
              <div className="field">
                <label htmlFor="invite-subject">Assunto do convite</label>
                <input
                  id="invite-subject"
                  maxLength={160}
                  value={template.subject}
                  onChange={(e) => changeTemplate({ ...template, subject: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="invite-body">Mensagem do convite</label>
                <textarea
                  id="invite-body"
                  rows={7}
                  maxLength={3000}
                  value={template.body}
                  onChange={(e) => changeTemplate({ ...template, body: e.target.value })}
                />
                <span className="field-help">
                  Use {"{{comunidade}}"} e {"{{administrador}}"} para inserir os nomes. Aceita
                  **negrito**, *itálico* e listas. O link de entrada é incluído automaticamente.
                </span>
              </div>
              <div className="invite-preview">
                <div className="eyebrow">Prévia do e-mail</div>
                <strong>{preview.subject}</strong>
                <RichText value={preview.body} />
                <span className="pill">Abrir convite</span>
              </div>
              <p className="field-help">
                As alterações valem para este envio. Salve o modelo se quiser que todos os
                administradores possam reutilizá-lo.
              </p>
              <div className="actions compact-actions">
                <button
                  type="button"
                  className="button secondary"
                  disabled={!!busy}
                  onClick={() => void saveTemplate()}
                >
                  {busy === "save" ? "Salvando…" : "Salvar modelo da comunidade"}
                </button>
                <button
                  type="button"
                  className="button ghost"
                  disabled={!!busy}
                  onClick={() => changeTemplate(defaultInviteTemplate)}
                >
                  Usar texto padrão
                </button>
              </div>
              {templateMessage && <p role="status">{templateMessage}</p>}
            </div>
          </details>
          <div className="field">
            <label htmlFor="invite-expiration">Expira em (opcional)</label>
            <input id="invite-expiration" name="expiresAt" type="datetime-local" />
          </div>
          <div className="field">
            <label htmlFor="invite-max-uses">Limite de usos (opcional)</label>
            <input id="invite-max-uses" name="maxUses" type="number" min={1} max={100} />
          </div>
          <button className="button" disabled={!!busy} type="submit">
            {busy === "send"
              ? "Gerando convite…"
              : recipient.trim()
                ? "Gerar e enviar convite"
                : "Gerar link de convite"}
          </button>
        </form>
        {generatedUrl && (
          <div className="generated-link">
            <code>{generatedUrl}</code>
            <button className="button secondary" type="button" onClick={copyInvite}>
              Copiar
            </button>
          </div>
        )}
      </section>

      <section className="card full-span">
        <div className="card-header">
          <div>
            <h2>Convites gerados</h2>
            <p className="muted small">Por segurança, links antigos não podem ser recuperados.</p>
          </div>
          <span className="pill">{invites.length}</span>
        </div>
        <div className="member-list">
          {invites.map((invite) => {
            const expired = invite.expiresAt ? new Date(invite.expiresAt) <= new Date() : false;
            const exhausted = invite.maxUses != null && invite.useCount >= invite.maxUses;
            const active =
              invite.status === "ACTIVE" && !invite.revokedAt && !expired && !exhausted;
            return (
              <div className="member-row" key={invite.id}>
                <div>
                  <strong>{active ? "Convite ativo" : "Convite encerrado"}</strong>
                  <div className="muted small">
                    Criado por {invite.createdBy.name} · {invite.useCount}/{invite.maxUses ?? "∞"}{" "}
                    usos
                    {invite.expiresAt
                      ? ` · expira ${new Date(invite.expiresAt).toLocaleString("pt-BR")}`
                      : ""}
                  </div>
                </div>
                <span className={`status-dot ${active ? "active" : "inactive"}`}>
                  {active ? "Ativo" : "Encerrado"}
                </span>
                {active && (
                  <button
                    className="button danger-outline"
                    type="button"
                    onClick={() => revokeInvite(invite.id)}
                  >
                    Revogar
                  </button>
                )}
              </div>
            );
          })}
          {!invites.length && <p className="muted">Nenhum convite gerado.</p>}
        </div>
      </section>
    </div>
  );
}
