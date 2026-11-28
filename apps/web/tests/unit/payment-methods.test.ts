import { describe, expect, it } from "vitest";
import { eligiblePaymentMethods, isEligiblePaymentMethod } from "../../src/commerce/payment-methods";

describe("[CHK-05] meios de pagamento do checkout", () => {
  it("oferece a transferência somente se o WooCommerce a considera elegível", () => {
    expect(eligiblePaymentMethods(["stripe", "bacs", "cod"])).toEqual([
      { id: "bacs", name: "Transferência bancária" },
    ]);
    expect(eligiblePaymentMethods(["cod"])).toEqual([]);
    expect(eligiblePaymentMethods(undefined)).toEqual([]);
  });

  it("recusa método ausente da revisão ou sem integração", () => {
    expect(isEligiblePaymentMethod("bacs", ["bacs", "cod"])).toBe(true);
    expect(isEligiblePaymentMethod("cod", ["bacs", "cod"])).toBe(false);
    expect(isEligiblePaymentMethod("bacs", ["cod"])).toBe(false);
  });
});
