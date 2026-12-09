"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { ShareActions } from "@/components/share-actions";
import type { SecretSantaDetail, SecretSantaPair } from "@/lib/secret-santa";
import { MAX_SECRET_SANTA_PARTICIPANTS } from "@/lib/validation/secret-santa";
import { secretSantaDate, secretSantaStatusLabels } from "./labels";
import { secretSantaRequest } from "./request";

type SecretSantaDrawProps = {
  initialDraw: SecretSantaDetail;
  communityId: string;
  communitySlug: string;
};

export function SecretSantaDraw(props: SecretSantaDrawProps) {
  // A different draw must never inherit another draw's private result or revealed list.
  return (
    <SecretSantaDrawContent
      key={`${props.communityId}:${props.initialDraw.id}:${props.initialDraw.canReveal}`}
      {...props}
    />
  );
}

function SecretSantaDrawContent({ initialDraw, communityId, communitySlug }: SecretSantaDrawProps) {
  const router = useRouter();
  const [draw, setDraw] = useState(initialDraw);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pairs, setPairs] = useState<SecretSantaPair[] | null>(null);
  const pairsId = useId();
  const url = `/api/communities/${communityId}/secret-santas/${draw.id}`;

  useEffect(() => {
    setDraw(initialDraw);
    setPairs(null);
  }, [initialDraw]);

  const refreshDraw = useCallback(async () => {
    setPending(true);
    setError("");
    setPairs(null);
    try {
      const result = await secretSantaRequest<{ draw: SecretSantaDetail }>(url, "GET");
      setDraw(result.draw);
      if (!result.draw.canReveal) setPairs(null);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Não foi possível atualizar o amigo secreto.",
      );
    } finally {
      setPending(false);
    }
  }, [url]);

  useEffect(() => {
    if (draw.status !== "OPEN") return;
    // Use the server's remaining time so an incorrect device clock cannot open registration longer.
    const remaining = Date.parse(draw.registrationClosesAt) - Date.parse(draw.serverNow);
    const timer = window.setTimeout(
      () => void refreshDraw(),
      Math.min(Math.max(remaining + 250, 250), 2_147_483_647),
    );
    return () => window.clearTimeout(timer);
  }, [draw.registrationClosesAt, draw.serverNow, draw.status, refreshDraw]);

  async function participate(participating: boolean) {
    if (
      !participating &&
      !window.confirm(
        "Sair deste amigo secreto? Você pode entrar novamente até o prazo de inscrição.",
      )
    )
      return;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const result = await secretSantaRequest<{ draw: SecretSantaDetail }>(
        `${url}/participation`,
        "PUT",
        { participating },
      );
      setDraw(result.draw);
      setMessage(participating ? "Você está participando!" : "Você saiu deste amigo secreto.");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Não foi possível alterar sua participação.",
      );
    } finally {
      setPending(false);
    }
  }

  async function performDraw() {
    if (
      !window.confirm(
        "Sortear agora? Cada participante poderá consultar quem tirou. O resultado será salvo e não poderá ser sorteado novamente.",
      )
    )
      return;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const result = await secretSantaRequest<{ draw: SecretSantaDetail }>(`${url}/draw`, "POST");
      setDraw(result.draw);
      setPairs(null);
      setMessage("Sorteio realizado. Cada participante já pode consultar quem tirou nesta página.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível realizar o sorteio.");
    } finally {
      setPending(false);
    }
  }

  async function reveal() {
    if (!window.confirm("Esta lista revela quem cada pessoa tirou. Deseja abrir a lista completa?"))
      return;
    setPending(true);
    setError("");
    try {
      const result = await secretSantaRequest<{ pairs: SecretSantaPair[] }>(
        `${url}/reveal`,
        "POST",
        { confirmed: true },
      );
      setPairs(result.pairs);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível abrir a lista completa.");
    } finally {
      setPending(false);
    }
  }

  const deadline = secretSantaDate(draw.registrationClosesAt, draw.timezone);

  return (
    <div className="secret-santa-detail">
      <section className="card secret-santa-overview" aria-labelledby="secret-santa-heading">
        <span className="pill" aria-live="polite">
          {secretSantaStatusLabels[draw.status]}
        </span>
        <h1 id="secret-santa-heading">{draw.title}</h1>
        {draw.description && <p className="secret-santa-description">{draw.description}</p>}
        <p>
          <strong>Prazo de inscrição:</strong> {deadline}{" "}
          <span className="small muted">({draw.timezone})</span>
        </p>
        <p className="small muted">Criado por {draw.createdByName}</p>
        {draw.status === "OPEN" && (
          <div className="secret-santa-action-block">
            <p>Até o prazo, cada pessoa pode entrar ou sair por conta própria.</p>
            {draw.participating ? (
              <>
                <strong>Você está participando.</strong>
                <button
                  className="button secondary"
                  type="button"
                  disabled={pending}
                  onClick={() => participate(false)}
                >
                  Sair do amigo secreto
                </button>
              </>
            ) : (
              <button
                className="button"
                type="button"
                disabled={pending || draw.participantCount >= MAX_SECRET_SANTA_PARTICIPANTS}
                onClick={() => participate(true)}
              >
                Vou participar
              </button>
            )}
            {draw.participantCount >= MAX_SECRET_SANTA_PARTICIPANTS && !draw.participating && (
              <p className="small muted">
                Este amigo secreto atingiu o limite de 1.000 participantes.
              </p>
            )}
          </div>
        )}
        {draw.status === "READY" && (
          <div className="secret-santa-action-block">
            <p>As inscrições terminaram. Não é mais possível entrar ou sair.</p>
            {draw.participantCount < 2 ? (
              <p>
                São necessárias pelo menos 2 pessoas para sortear. Este amigo secreto encerrou as
                inscrições sem participantes suficientes.
              </p>
            ) : draw.canManage ? (
              <>
                <p>
                  Cada pessoa vai tirar alguém diferente de si, e ninguém será tirado duas vezes. O
                  sorteio será definitivo.
                </p>
                <button
                  className="button"
                  type="button"
                  disabled={pending || !draw.canDraw}
                  onClick={performDraw}
                >
                  Sortear
                </button>
              </>
            ) : (
              <p>Aguardando o criador ou um administrador realizar o sorteio.</p>
            )}
          </div>
        )}
        {draw.status === "DRAWN" && draw.drawnAt && (
          <p className="small muted">
            Sorteado em {secretSantaDate(draw.drawnAt, draw.timezone)} ({draw.timezone}). O
            resultado foi preservado.
          </p>
        )}
        <div className="secret-santa-refresh">
          <button
            className="button ghost"
            type="button"
            disabled={pending}
            onClick={() => void refreshDraw()}
          >
            {pending ? "Aguarde…" : "Atualizar situação"}
          </button>
        </div>
        {draw.status === "OPEN" && (
          <ShareActions
            path={`/app/${communitySlug}/randomizers/secret-santa/${draw.id}`}
            title={draw.title}
            text={`🎁 ${draw.title}\nEntre no amigo secreto pelo Juntaê até ${deadline} (${draw.timezone}).`}
          />
        )}
      </section>

      {draw.status === "DRAWN" && (
        <section
          className="card secret-santa-private-result"
          aria-labelledby="secret-santa-result-title"
        >
          <div className="eyebrow">Seu resultado</div>
          <h2 id="secret-santa-result-title">
            {draw.myRecipient ? "Você tirou" : "Sorteio realizado"}
          </h2>
          {draw.myRecipient ? (
            <>
              <p className="secret-santa-recipient">{draw.myRecipient.name}</p>
              <p className="small muted">
                Este é o seu amigo secreto. O resultado das outras pessoas não é exibido aqui.
              </p>
            </>
          ) : (
            <p>Você não participou deste amigo secreto.</p>
          )}
        </section>
      )}

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="success" role="status">
          {message}
        </p>
      )}

      <section className="card" aria-labelledby="secret-santa-participants-title">
        <div className="card-header">
          <h2 id="secret-santa-participants-title">Participantes</h2>
          <strong>{draw.participantCount}</strong>
        </div>
        {draw.participants.length ? (
          <ul className="secret-santa-participants">
            {draw.participants.map((person) => (
              <li key={person.id}>{person.name}</li>
            ))}
          </ul>
        ) : (
          <p className="muted">
            {draw.status === "OPEN"
              ? "Ninguém se inscreveu ainda. Entre para participar e compartilhe o convite com a comunidade."
              : "Não há participantes inscritos que continuem na comunidade."}
          </p>
        )}
        <p className="small muted">
          {draw.status === "DRAWN"
            ? "Participantes e nomes preservados no momento do sorteio, inclusive de quem saiu da comunidade depois."
            : "Apenas inscritos que continuam na comunidade entram no sorteio. São aceitos de 2 a 1.000 participantes."}
        </p>
      </section>

      {draw.status === "DRAWN" && draw.canReveal && (
        <section className="card secret-santa-admin" aria-labelledby="secret-santa-admin-title">
          <h2 id="secret-santa-admin-title">Administração</h2>
          <p className="small muted">
            A lista completa é restrita a administradores e fica oculta por padrão. Ao abri-la, você
            descobrirá todos os pares.
          </p>
          <button
            className="button secondary"
            type="button"
            disabled={pending}
            aria-expanded={pairs !== null}
            aria-controls={pairs !== null ? pairsId : undefined}
            onClick={() => (pairs === null ? void reveal() : setPairs(null))}
          >
            {pairs === null ? "Ver lista completa" : "Ocultar lista completa"}
          </button>
          {pairs !== null && (
            <div
              id={pairsId}
              className="secret-santa-revealed-list"
              role="region"
              aria-labelledby={`${pairsId}-title`}
            >
              <h3 id={`${pairsId}-title`}>Lista completa do amigo secreto</h3>
              <ol className="secret-santa-pairs">
                {pairs.map((pair) => (
                  <li key={pair.giver.id}>
                    <span>{pair.giver.name}</span>
                    <span className="small muted">tirou</span>
                    <strong>{pair.recipient.name}</strong>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
