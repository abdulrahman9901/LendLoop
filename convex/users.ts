import { internalMutation, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { getCurrentUserOrNull, isAdminEmail, requireAdmin } from "./lib/auth";

/**
 * Syncs the authenticated Clerk user into Convex's `users` table.
 * Role is derived strictly server-side from ADMIN_EMAILS — never from client args.
 */
export const syncCurrentUser = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Unauthorized: Please sign in first.");
    }

    const email = (identity.email ?? "").trim().toLowerCase();
    const displayName =
      identity.name?.trim() ||
      identity.nickname?.trim() ||
      (email ? email.split("@")[0] : "Neighbor");

    const now = Date.now();
    const shouldBeAdmin = isAdminEmail(email);

    const existing = await ctx.db
      .query("users")
      .withIndex("by_token_identifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (existing) {
      const nextRole = shouldBeAdmin ? "admin" : existing.role;
      await ctx.db.patch(existing._id, {
        name: displayName,
        email,
        role: nextRole,
        updatedAt: now,
      });
      return {
        _id: existing._id,
        name: displayName,
        email,
        role: nextRole,
        isTrustedLender: existing.isTrustedLender,
      };
    }

    const role = shouldBeAdmin ? "admin" : "user";
    const userId = await ctx.db.insert("users", {
      clerkId: identity.subject,
      tokenIdentifier: identity.tokenIdentifier,
      name: displayName,
      email,
      role,
      isTrustedLender: false,
      createdAt: now,
      updatedAt: now,
    });

    return {
      _id: userId,
      name: displayName,
      email,
      role,
      isTrustedLender: false,
    };
  },
});

/**
 * Returns the currently signed-in user's minimized profile, or null.
 */
export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUserOrNull(ctx);
    if (!user) return null;

    return {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      isTrustedLender: user.isTrustedLender,
    };
  },
});

/**
 * Admin-only: lists all users so admins can manage "Trusted Lender" status.
 */
export const listLendersForAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);

    const users = await ctx.db.query("users").collect();
    const tools = await ctx.db.query("tools").collect();

    const toolCountByOwner = new Map<string, number>();
    for (const tool of tools) {
      const key = tool.ownerId as string;
      toolCountByOwner.set(key, (toolCountByOwner.get(key) ?? 0) + 1);
    }

    return users
      .map((u) => ({
        _id: u._id,
        name: u.name,
        email: u.email,
        role: u.role,
        isTrustedLender: u.isTrustedLender,
        toolCount: toolCountByOwner.get(u._id as string) ?? 0,
        createdAt: u.createdAt,
      }))
      .sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * Admin-only: toggles "Trusted Lender" badge on any user.
 */
export const setTrustedLender = mutation({
  args: {
    userId: v.id("users"),
    isTrustedLender: v.boolean(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);

    const target = await ctx.db.get(args.userId);
    if (!target) {
      throw new Error("User not found.");
    }

    await ctx.db.patch(args.userId, {
      isTrustedLender: args.isTrustedLender,
      updatedAt: Date.now(),
    });

    return { ok: true, userId: args.userId, isTrustedLender: args.isTrustedLender };
  },
});

/**
 * Internal-only CLI helper for local role testing:
 *   npx convex run users:setUserRoleByEmail '{"email":"you@example.com","role":"admin"}'
 */
export const setUserRoleByEmail = internalMutation({
  args: {
    email: v.string(),
    role: v.union(v.literal("user"), v.literal("admin")),
  },
  handler: async (ctx, args) => {
    const normalized = args.email.trim().toLowerCase();
    const user = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", normalized))
      .unique();

    if (!user) {
      throw new Error(`No synced user found with email: ${normalized}`);
    }

    await ctx.db.patch(user._id, {
      role: args.role,
      updatedAt: Date.now(),
    });

    return { ok: true, userId: user._id, email: normalized, role: args.role };
  },
});
