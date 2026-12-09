import { secretSantaRoute } from "@/server/http/secret-santa-route";

type Context = { params: Promise<{ communityId: string; drawId: string }> };

export async function PUT(request: Request, { params }: Context) {
  return secretSantaRoute(request, params, "participate");
}
