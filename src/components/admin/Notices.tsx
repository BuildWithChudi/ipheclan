import { checkoutOpen } from "@/lib/commerce/app";
import { paymentProviderName, paymentsAreLive } from "@/lib/commerce/env";

/** The one-line warning about payments, shown wherever something is sold. */
export function PaymentNotice() {
  if (!checkoutOpen()) {
    return (
      <p className="border border-danger/60 p-4 font-sans text-sm text-fg">
        Checkout is closed: no payment provider is connected yet. People can see
        events and join the waitlist, but nobody can pay.
      </p>
    );
  }
  if (paymentProviderName() === "mock") {
    return (
      <p className="border border-line p-4 font-sans text-sm text-muted">
        Payments are in <span className="text-fg">practice mode</span>: the pay
        page is a stand-in and no money moves.
      </p>
    );
  }
  if (paymentProviderName() === "paystack" && !paymentsAreLive()) {
    return (
      <p className="border border-line p-4 font-sans text-sm text-muted">
        Paystack is connected in <span className="text-fg">test mode</span>: the
        pay page is the real one, but only Paystack&apos;s test cards work and no
        money moves. Swap in the live key to take real payments.
      </p>
    );
  }
  return null;
}

/** Page title with a line under it saying what the page is for. */
export function PageHead({ title, intro, children }: { title: string; intro: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5">
      <div>
        <h1 className="font-display text-5xl uppercase leading-none tracking-tight text-fg md:text-6xl">{title}</h1>
        <p className="mt-4 max-w-xl font-sans text-base text-muted">{intro}</p>
      </div>
      {children ? <div className="flex flex-wrap gap-3">{children}</div> : null}
    </div>
  );
}
