import { describe, expect, it, vi } from "vitest";

import { cancelCustomerBilling } from "../src";
import { fakeStripe } from "./helpers";

function stripeWith({
  subscriptions = [],
  sessions = [],
  fail,
}: {
  subscriptions?: { id: string; status: string }[];
  sessions?: { id: string }[];
  fail?: "cancel" | "expire";
}) {
  const live = new Map(subscriptions.map((subscription) => [subscription.id, subscription]));
  const cancel = vi.fn((id: string) => {
    if (fail === "cancel") return Promise.reject(new Error("stripe down"));
    const subscription = live.get(id);
    if (subscription) subscription.status = "canceled";
    return Promise.resolve(subscription);
  });
  const expire = vi.fn(() =>
    fail === "expire" ? Promise.reject(new Error("stripe down")) : Promise.resolve({}),
  );
  const stripe = fakeStripe({
    subscriptions: { list: vi.fn(() => [...live.values()]), cancel },
    checkout: { sessions: { list: vi.fn(() => sessions), expire } },
  });
  return { stripe, cancel, expire };
}

describe("cancelCustomerBilling", () => {
  it.each(["active", "trialing", "past_due", "incomplete"])(
    "cancels a %s subscription immediately, without proration",
    async (status) => {
      const { stripe, cancel } = stripeWith({ subscriptions: [{ id: "sub_1", status }] });
      await cancelCustomerBilling({ stripe, customerId: "cus_1" });
      expect(cancel).toHaveBeenCalledExactlyOnceWith("sub_1", {
        invoice_now: false,
        prorate: false,
      });
    },
  );

  it.each(["canceled", "incomplete_expired"])("skips a %s subscription", async (status) => {
    const { stripe, cancel } = stripeWith({ subscriptions: [{ id: "sub_1", status }] });
    await cancelCustomerBilling({ stripe, customerId: "cus_1" });
    expect(cancel).not.toHaveBeenCalled();
  });

  it("expires every open Checkout session", async () => {
    const { stripe, expire } = stripeWith({ sessions: [{ id: "cs_1" }, { id: "cs_2" }] });
    await cancelCustomerBilling({ stripe, customerId: "cus_1" });
    expect(expire.mock.calls).toEqual([["cs_1"], ["cs_2"]]);
  });

  it("makes no cancel call on a second run", async () => {
    const { stripe, cancel } = stripeWith({
      subscriptions: [
        { id: "sub_1", status: "active" },
        { id: "sub_2", status: "past_due" },
      ],
    });
    await cancelCustomerBilling({ stripe, customerId: "cus_1" });
    expect(cancel).toHaveBeenCalledTimes(2);
    await cancelCustomerBilling({ stripe, customerId: "cus_1" });
    expect(cancel).toHaveBeenCalledTimes(2);
  });

  it.each(["cancel", "expire"] as const)("throws when Stripe fails to %s", async (fail) => {
    const { stripe } = stripeWith({
      subscriptions: [{ id: "sub_1", status: "active" }],
      sessions: [{ id: "cs_1" }],
      fail,
    });
    await expect(cancelCustomerBilling({ stripe, customerId: "cus_1" })).rejects.toThrow(
      "stripe down",
    );
  });
});
