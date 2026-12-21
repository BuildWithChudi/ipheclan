import Link from "next/link";

/** The marketing opt-in. Never pre-ticked: consent has to be a real choice. */
export default function ConsentBox({ id = "marketingConsent" }: { id?: string }) {
  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        name="marketingConsent"
        type="checkbox"
        data-cursor="hover"
        className="mt-1 h-5 w-5 shrink-0 appearance-none border border-fg/60 bg-bg checked:border-fg checked:bg-fg consent-tick"
      />
      <label htmlFor={id} className="font-sans text-sm leading-relaxed text-muted">
        <span className="text-fg">Keep me posted.</span> Iphe can message me about
        future events, drops and news by email and WhatsApp. Optional, and you can
        stop any time. See the{" "}
        <Link
          href="/privacy"
          target="_blank"
          data-cursor="hover"
          className="text-fg underline underline-offset-4 transition-colors hover:text-accent"
        >
          privacy notice
        </Link>
        .
      </label>
    </div>
  );
}
