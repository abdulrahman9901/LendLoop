import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";

export type UserRole = "user" | "admin";

export interface AuthPrincipal {
  _id: string;
  role: UserRole;
}

/**
 * Checks whether an email is listed in the comma-separated ADMIN_EMAILS env var.
 */
export function isAdminEmail(
  email: string | undefined,
  adminEmailsEnv: string | undefined = process.env.ADMIN_EMAILS
): boolean {
  if (!email || !adminEmailsEnv) return false;
  const normalized = email.trim().toLowerCase();
  return adminEmailsEnv
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
    .includes(normalized);
}

/**
 * Server-side RBAC: requires admin role.
 */
export function assertIsAdmin(user: { role: UserRole }): void {
  if (user.role !== "admin") {
    throw new Error("Forbidden: Admin access required.");
  }
}

/**
 * Server-side RBAC:
 * - Regular users can edit or delete ONLY their own tool listings.
 * - Admins can delete ANY tool listing, and edit their own listings.
 */
export function assertCanEditOrDeleteTool(
  user: AuthPrincipal,
  tool: { ownerId: string },
  action: "edit" | "delete"
): void {
  const isOwner = user._id === tool.ownerId;
  if (action === "edit") {
    if (!isOwner) {
      throw new Error("Forbidden: You can only edit your own tool listings.");
    }
    return;
  }

  if (!isOwner && user.role !== "admin") {
    throw new Error(
      "Forbidden: Only the tool owner or an admin can delete this listing."
    );
  }
}

/**
 * Looks up the authenticated user document, or returns null when unauthenticated.
 */
export async function getCurrentUserOrNull(
  ctx: QueryCtx | MutationCtx
): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;

  return await ctx.db
    .query("users")
    .withIndex("by_token_identifier", (q) =>
      q.eq("tokenIdentifier", identity.tokenIdentifier)
    )
    .unique();
}

/**
 * Requires a signed-in, synced user derived strictly from ctx.auth.getUserIdentity().
 */
export async function requireUser(
  ctx: QueryCtx | MutationCtx
): Promise<Doc<"users">> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error("Unauthorized: Please sign in to continue.");
  }

  const user = await ctx.db
    .query("users")
    .withIndex("by_token_identifier", (q) =>
      q.eq("tokenIdentifier", identity.tokenIdentifier)
    )
    .unique();

  if (!user) {
    throw new Error("Account sync in progress. Please retry in a moment.");
  }

  return user;
}

/**
 * Requires an authenticated user with the `admin` role.
 */
export async function requireAdmin(
  ctx: QueryCtx | MutationCtx
): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  assertIsAdmin(user);
  return user;
}
