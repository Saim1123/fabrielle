export type AdminPageAuthorization =
  | {
      ok: true;
      user: { id: string; role: string; isActive: boolean };
    }
  | {
      ok: false;
      response: Pick<Response, "status">;
    };

export type AdminPageAccess =
  | { kind: "allowed"; user: { id: string; role: string; isActive: boolean } }
  | { kind: "login-required" }
  | { kind: "forbidden" }
  | { kind: "unavailable" };

export async function resolveAdminPageAccess(
  requireAdmin: () => Promise<AdminPageAuthorization>,
): Promise<AdminPageAccess> {
  try {
    const result = await requireAdmin();
    if (result.ok) return { kind: "allowed", user: result.user };
    if (result.response.status === 401) return { kind: "login-required" };
    if (result.response.status === 403) return { kind: "forbidden" };
    return { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}
