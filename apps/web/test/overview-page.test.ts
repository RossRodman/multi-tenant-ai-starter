import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const requireUser = vi.fn();
const currentOrganization = vi.fn();
const getBilling = vi.fn();
const listMembers = vi.fn();

vi.mock("@/server/session", () => ({ requireUser }));
vi.mock("@/server/supabase/client", () => ({ getSupabase: () => Promise.resolve({}) }));
vi.mock("@/server/organizations", () => ({ currentOrganization }));
vi.mock("@/server/billing", () => ({ getBilling }));
vi.mock("@/server/members", () => ({ listMembers }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not-found");
  },
}));

const { default: OverviewPage } = await import("../src/app/o/[slug]/page");

const organization = { id: "org-1", name: "Acme", slug: "acme" };
const member = (n: number, role: "owner" | "admin" | "member", joinedAt: string) => ({
  userId: `user-${String(n)}`,
  email: `person${String(n)}@acme.test`,
  name: null,
  role,
  joinedAt,
});
const members = [
  member(1, "owner", "2026-11-01T00:00:00Z"),
  member(2, "member", "2026-11-20T00:00:00Z"),
];

const render = () =>
  OverviewPage({ params: Promise.resolve({ slug: "acme" }) }).then(renderToStaticMarkup);

beforeEach(() => {
  vi.clearAllMocks();
  requireUser.mockResolvedValue({ id: "user-1" });
  listMembers.mockResolvedValue(members);
  getBilling.mockResolvedValue({
    plan: "free",
    subscription: null,
    seats: { used: 2, members: 2, pending: 1, limit: 3 },
  });
});

describe("overview page", () => {
  it("shows an owner the plan, seats, invitations, actions and the newest member first", async () => {
    currentOrganization.mockResolvedValue({ ...organization, role: "owner" });
    const html = await render();
    expect(html).toContain("Free plan");
    expect(html).toContain("2 of 3 members used");
    expect(html).toContain("Upgrade");
    expect(html).toContain("/o/acme/members?tab=invitations");
    expect(html).toContain("Invite members");
    expect(html.indexOf("person2@acme.test")).toBeLessThan(html.indexOf("person1@acme.test"));
  });

  it("gives a member the plan and the members only", async () => {
    currentOrganization.mockResolvedValue({ ...organization, role: "member" });
    const html = await render();
    expect(html).toContain("Free plan");
    expect(html).not.toContain("Upgrade");
    expect(html).not.toContain("Pending invitations");
    expect(html).not.toContain("Quick actions");
    expect(html).not.toContain("Get started");
  });

  it("shows the checklist until the team is invited and a plan is chosen", async () => {
    currentOrganization.mockResolvedValue({ ...organization, role: "admin" });
    expect(await render()).toContain("Choose a plan");

    getBilling.mockResolvedValue({
      plan: "pro",
      subscription: { status: "active" },
      seats: { used: 2, members: 2, pending: 0, limit: 10 },
    });
    expect(await render()).not.toContain("Get started");
  });

  it("warns a manager about a failed payment, and nobody else", async () => {
    getBilling.mockResolvedValue({
      plan: "pro",
      subscription: { status: "past_due" },
      seats: { used: 2, members: 2, pending: 0, limit: 10 },
    });
    currentOrganization.mockResolvedValue({ ...organization, role: "owner" });
    expect(await render()).toContain("Your last payment failed.");

    currentOrganization.mockResolvedValue({ ...organization, role: "member" });
    expect(await render()).not.toContain("Your last payment failed.");
  });

  it("hides the upgrade button on the top plan and shows unlimited members", async () => {
    getBilling.mockResolvedValue({
      plan: "team",
      subscription: { status: "active" },
      seats: { used: 12, members: 12, pending: 0, limit: null },
    });
    currentOrganization.mockResolvedValue({ ...organization, role: "owner" });
    const html = await render();
    expect(html).not.toContain("Upgrade");
    expect(html).toContain("12 members used · Unlimited");
  });
});
