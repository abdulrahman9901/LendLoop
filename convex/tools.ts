import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { toolCategoryValidator, toolConditionValidator } from "./schema";
import { assertCanEditOrDeleteTool, requireUser } from "./lib/auth";
import { sanitizeRequiredText } from "./lib/validation";

/**
 * PUBLIC (unauthenticated) query.
 * STRICT DATA MINIMIZATION: Returns ONLY `id`, `name`, `category`, and `availability`.
 * Never queries or exposes ownerId, owner details, descriptions, or loan history.
 */
export const listPublicAvailableTools = query({
  args: {},
  handler: async (ctx) => {
    const availableTools = await ctx.db
      .query("tools")
      .withIndex("by_availability", (q) => q.eq("availability", "available"))
      .collect();

    return availableTools
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((tool) => ({
        id: tool._id,
        name: tool.name,
        category: tool.category,
        availability: tool.availability,
      }));
  },
});

/**
 * Authenticated view: All tools with availability, optional category filter,
 * and "Trusted Lender" badge. Owner email is intentionally NOT returned.
 */
export const listAuthenticatedTools = query({
  args: {
    category: v.optional(toolCategoryValidator),
  },
  handler: async (ctx, args) => {
    const currentUser = await requireUser(ctx);

    const tools = args.category
      ? await ctx.db
          .query("tools")
          .withIndex("by_category", (q) => q.eq("category", args.category!))
          .collect()
      : await ctx.db.query("tools").collect();

    const ownerIds = Array.from(new Set(tools.map((t) => t.ownerId)));
    const owners = await Promise.all(ownerIds.map((id) => ctx.db.get(id)));
    const ownerMap = new Map(
      owners
        .filter((u): u is NonNullable<typeof u> => u !== null)
        .map((u) => [u._id, u])
    );

    return tools
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((tool) => {
        const owner = ownerMap.get(tool.ownerId);
        return {
          _id: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          availability: tool.availability,
          ownerName: owner?.name ?? "Neighbor",
          ownerIsTrustedLender: owner?.isTrustedLender ?? false,
          isOwnTool: tool.ownerId === currentUser._id,
          createdAt: tool.createdAt,
        };
      });
  },
});

/**
 * Authenticated view: Current user's own tool listings.
 */
export const listMyListings = query({
  args: {},
  handler: async (ctx) => {
    const currentUser = await requireUser(ctx);

    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", currentUser._id))
      .collect();

    return tools.sort((a, b) => b.createdAt - a.createdAt);
  },
});

/**
 * Authenticated mutation: Create a new tool listing owned by the signed-in user.
 */
export const createTool = mutation({
  args: {
    name: v.string(),
    category: toolCategoryValidator,
    condition: toolConditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const currentUser = await requireUser(ctx);

    const name = sanitizeRequiredText(args.name, "Tool name", 100);
    const description = sanitizeRequiredText(
      args.description,
      "Description",
      500
    );
    const now = Date.now();

    const toolId = await ctx.db.insert("tools", {
      ownerId: currentUser._id,
      name,
      category: args.category,
      condition: args.condition,
      description,
      availability: "available",
      createdAt: now,
      updatedAt: now,
    });

    return { toolId };
  },
});

/**
 * Authenticated mutation: Edit a tool listing (owner only).
 */
export const updateTool = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.string(),
    category: toolCategoryValidator,
    condition: toolConditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const currentUser = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new Error("Tool listing not found.");
    }

    assertCanEditOrDeleteTool(currentUser, tool, "edit");

    const name = sanitizeRequiredText(args.name, "Tool name", 100);
    const description = sanitizeRequiredText(
      args.description,
      "Description",
      500
    );

    await ctx.db.patch(args.toolId, {
      name,
      category: args.category,
      condition: args.condition,
      description,
      updatedAt: Date.now(),
    });

    return { ok: true };
  },
});

/**
 * Authenticated mutation: Delete a tool listing.
 * Allowed for the tool owner OR any admin (server-side RBAC).
 */
export const deleteTool = mutation({
  args: {
    toolId: v.id("tools"),
  },
  handler: async (ctx, args) => {
    const currentUser = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool) {
      throw new Error("Tool listing not found.");
    }

    assertCanEditOrDeleteTool(currentUser, tool, "delete");

    const loans = await ctx.db
      .query("loans")
      .withIndex("by_tool", (q) => q.eq("toolId", args.toolId))
      .collect();

    const hasActiveLoan = loans.some((l) => l.status === "approved");
    if (hasActiveLoan && currentUser.role !== "admin") {
      throw new Error(
        "Cannot delete a tool while it is currently on loan. Mark it returned first."
      );
    }

    const now = Date.now();
    for (const loan of loans) {
      if (loan.status === "pending") {
        await ctx.db.patch(loan._id, {
          status: "declined",
          lastAutomationSummary: "Listing removed",
          updatedAt: now,
        });
      }
    }

    await ctx.db.delete(args.toolId);
    return { ok: true };
  },
});
