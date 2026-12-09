import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AppHeader } from "@/components/app-header";
import { SecretSantaDraw } from "@/features/secret-santa/draw";
import { requirePageUser } from "@/lib/auth/page-session";
import { getMembershipBySlug } from "@/server/services/community-service";
import { getSecretSanta } from "@/server/services/secret-santa-service";

export const dynamic = "force-dynamic";

export default async function SecretSantaPage({
  params,
}: {
  params: Promise<{ community: string; drawId: string }>;
}) {
  const { community: slug, drawId } = await params;
  const user = await requirePageUser(`/app/${slug}/randomizers/secret-santa/${drawId}`);
  const membership = await getMembershipBySlug(user.id, slug);
  if (!membership || !z.string().uuid().safeParse(drawId).success) notFound();
  const draw = await getSecretSanta(user.id, membership.communityId, drawId).catch(() => null);
  if (!draw) notFound();

  return (
    <main className="shell">
      <div className="container">
        <AppHeader user={user} community={membership.community} role={membership.role} />
        <section className="page secret-santa-page">
          <Link className="small muted" href={`/app/${slug}/randomizers/secret-santa`}>
            ← Voltar para amigos secretos
          </Link>
          <SecretSantaDraw
            initialDraw={draw}
            communityId={membership.communityId}
            communitySlug={slug}
          />
        </section>
      </div>
    </main>
  );
}
