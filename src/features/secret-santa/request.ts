export async function secretSantaRequest<T>(
  url: string,
  method: "GET" | "POST" | "PUT",
  body?: unknown,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      cache: "no-store",
      credentials: "same-origin",
      ...(body === undefined
        ? {}
        : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new Error("Não foi possível conectar. Confira sua conexão e tente novamente.");
  }
  const result = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok)
    throw new Error(
      result?.error || "Não foi possível concluir a ação. Atualize e tente novamente.",
    );
  if (!result) throw new Error("Não foi possível ler a resposta. Atualize e tente novamente.");
  return result;
}
