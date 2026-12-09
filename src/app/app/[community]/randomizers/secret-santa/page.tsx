import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AppHeader } from "@/components/app-header";
import { CreateSecretSantaForm } from "@/features/secret-santa/create-form";
import { secretSantaDate, secretSantaStatusLabels } from "@/features/secret-santa/labels";
import { requirePageUser } from "@/lib/auth/page-session";
import { getMembershipBySlug } from "@/server/services/community-service";
import { listSecretSantas } from "@/server/services/secret-santa-service";

export const dynamic = "force-dynamic";

export default async function SecretSantasPage({
  params,
  searchParams,
}: {
  params: Promise<{ community: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { community: slug } = await params;
  const user = await requirePageUser(`/app/${slug}/randomizers/secret-santa`);
  const membership = await getMembershipBySlug(user.id, slug);
  if (!membership) notFound();
  const query = await searchParams;
  const page = z.coerce
    .number()
    .int()
    .min(1)
    .max(100000)
    .catch(1)
    .parse(query.page || 1);
  const result = await listSecretSantas(user.id, membership.communityId, { page, take: 20 });

  return (
    <main className="shell">
      <div className="container">
        <AppHeader user={user} community={membership.community} role={membership.role} />
        <section className="page secret-santa-page">
          <Link className="small muted" href={`/app/${slug}/randomizers`}>
            ← Voltar para sorteios
          </Link>
          <div className="page-heading">
            <div>
              <div className="eyebrow">Sorteios da comunidade</div>
              <h1>Amigo secreto</h1>
              <p className="lead">
                O grupo se inscreve, o prazo termina e cada pessoa descobre só quem tirou.
              </p>
            </div>
          </div>
          <div className="secret-santa-layout">
            <section
              className="card secret-santa-create"
              aria-labelledby="secret-santa-create-title"
            >
              <h2 id="secret-santa-create-title">Novo amigo secreto</h2>
              <p className="small muted">
                Defina os combinados e até quando as pessoas podem participar.
              </p>
              <CreateSecretSantaForm
                communityId={membership.communityId}
                communitySlug={slug}
                timezone={user.timezone || "America/Sao_Paulo"}
              />
            </section>
            <section aria-labelledby="secret-santa-list-title">
              <h2 id="secret-santa-list-title">Amigos secretos da comunidade</h2>
              <div className="secret-santa-list">
                {result.draws.map((draw) => (
                  <Link
                    className="card secret-santa-list-card"
                    key={draw.id}
                    href={`/app/${slug}/randomizers/secret-santa/${draw.id}`}
                  >
                    <div className="secret-santa-list-heading">
                      <h3>{draw.title}</h3>
                      <span className="pill">{secretSantaStatusLabels[draw.status]}</span>
                    </div>
                    <p className="small">
                      {draw.participantCount}{" "}
                      {draw.participantCount === 1 ? "participante" : "participantes"}
                      {draw.participating ? " · Você está participando" : ""}
                    </p>
                    <p className="small muted">
                      Prazo: {secretSantaDate(draw.registrationClosesAt, draw.timezone)} (
                      {draw.timezone})
                    </p>
                    <p className="small muted">Por {draw.createdByName}</p>
                    <strong className="small">
                      {draw.status === "DRAWN" ? "Consultar sorteio →" : "Ver amigo secreto →"}
                    </strong>
                  </Link>
                ))}
                {!result.draws.length && (
                  <div className="card empty-state compact">
                    <p>
                      {page > 1
                        ? "Nenhum amigo secreto nesta página."
                        : "Nenhum amigo secreto por aqui ainda."}
                    </p>
                    <p className="small muted">
                      Crie um amigo secreto e compartilhe o convite com a comunidade.
                    </p>
                  </div>
                )}
              </div>
              {(page > 1 || result.hasMore) && (
                <nav className="pagination" aria-label="Paginação de amigos secretos">
                  {page > 1 ? (
                    <Link
                      className="button secondary"
                      href={`/app/${slug}/randomizers/secret-santa?page=${page - 1}`}
                    >
                      ← Anterior
                    </Link>
                  ) : (
                    <span />
                  )}
                  <span>Página {page}</span>
                  {result.hasMore ? (
                    <Link
                      className="button secondary"
                      href={`/app/${slug}/randomizers/secret-santa?page=${page + 1}`}
                    >
                      Próxima →
                    </Link>
                  ) : (
                    <span />
                  )}
                </nav>
              )}
            </section>
          </div>
        </section>
      </div>
    </main>
  );
}
