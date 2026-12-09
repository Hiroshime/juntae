import { secretSantaRoute } from "@/server/http/secret-santa-route";

type Context = { params: Promise<{ communityId: string }> };

export async function GET(request: Request, { params }: Context) {
  return secretSantaRoute(request, params, "list");
}
export async function POST(request: Request, { params }: Context) {
  return secretSantaRoute(request, params, "create");
}
