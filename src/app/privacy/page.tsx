import type { Metadata } from "next";
import Reveal from "@/components/commerce/Reveal";
import { displayHeading, eyebrow } from "@/components/commerce/ui";

const title = "Privacy";
const description =
  "What the Iphe Clan site collects when you buy a ticket, join a waitlist or order merch, why, and how to get it changed or deleted.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/privacy" },
  openGraph: { title: `${title} | Iphe`, description, url: "/privacy", type: "website" },
};

const EMAIL = "contact@ipheclan.com";
const UPDATED = "December 2026";

const mail = (
  <a href={`mailto:${EMAIL}`} data-cursor="hover" className="text-fg underline underline-offset-4 transition-colors hover:text-accent">
    {EMAIL}
  </a>
);

type Row = { what: string; why: string };

const COLLECTED: Row[] = [
  {
    what: "Your name, email address, and phone or WhatsApp number",
    why: "To issue your ticket or order, send it to you, check you in at the door, and reach you if the event changes or is cancelled.",
  },
  {
    what: "Your city",
    why: "So Iphe knows where the Clan actually is when he decides where to hold the next event.",
  },
  {
    what: "Your Instagram handle, if you choose to give it",
    why: "So he can recognise and tag the people who came. It is optional and nothing depends on it.",
  },
  {
    what: "A delivery address, for merch that is posted to you",
    why: "To get the parcel to you. It is not asked for when you collect at an event.",
  },
  {
    what: "What you ordered, what you paid, and when",
    why: "To run the order, deal with refunds, and keep the financial records the law requires.",
  },
  {
    what: "The time your ticket was scanned at the door",
    why: "So one ticket lets one person in, once.",
  },
  {
    what: "A scrambled fingerprint of your internet address, while an order is unpaid",
    why: "To stop one person or bot holding every ticket at once. It is a one-way code, not your actual address, and it is not used to track you.",
  },
];

function Section({ n, heading, children }: { n: string; heading: string; children: React.ReactNode }) {
  return (
    <section className="grid grid-cols-1 gap-6 border-t border-line py-12 md:grid-cols-[220px_1fr] md:gap-16 md:py-16">
      <div>
        <p className={eyebrow}>{n}</p>
        <h2 className="mt-3 font-display text-3xl uppercase leading-none tracking-tight text-fg md:text-4xl">
          {heading}
        </h2>
      </div>
      <div className="max-w-2xl space-y-5 font-sans text-base leading-relaxed text-muted sm:text-lg">
        {children}
      </div>
    </section>
  );
}

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-bg px-6 pb-24 pt-36 md:px-10 md:pb-40 md:pt-48">
      <div className="mx-auto max-w-7xl">
        <Reveal immediate y={12}>
          <p className={eyebrow}>Privacy · Updated {UPDATED}</p>
        </Reveal>
        <Reveal immediate y={40}>
          <h1 className={`mt-8 ${displayHeading}`} style={{ fontSize: "clamp(3.5rem, 12vw, 11rem)" }}>
            Your Details
          </h1>
        </Reveal>
        <Reveal immediate delay={0.2} y={20}>
          <p className="mt-8 max-w-2xl font-sans text-lg leading-relaxed text-fg sm:text-xl">
            The short version: we collect what we need to get you a ticket or an
            order, we only message you about other things if you say yes, we
            never see your card details, and we never sell your information.
          </p>
        </Reveal>

        <div className="mt-20 md:mt-28">
          <Section n="01" heading="Who is asking">
            <p>
              This site is run for Iphe (Iphe Afolabi), a content creator based
              in the United Kingdom. He is the person responsible for the details
              you give here. In legal terms he is the &ldquo;data controller&rdquo;.
            </p>
            <p>Questions, or anything you want changed or removed: {mail}.</p>
          </Section>

          <Section n="02" heading="What and why">
            <p>
              You can read every page of this site without giving us anything. We
              only ask for details when you buy a ticket, order merch, or join a
              waitlist. This is all of it:
            </p>
            <dl className="border-t border-line">
              {COLLECTED.map((row) => (
                <div key={row.what} className="border-b border-line py-5">
                  <dt className="font-sans text-base text-fg sm:text-lg">{row.what}</dt>
                  <dd className="mt-2 font-sans text-base text-muted">{row.why}</dd>
                </div>
              ))}
            </dl>
            <p>
              If you join a waitlist, we use the same details to tell you when a
              spot opens up or when the next event is announced, because that is
              what you asked for.
            </p>
          </Section>

          <Section n="03" heading="Messages from Iphe">
            <p>
              At checkout and on the waitlist form there is a box that says
              &ldquo;Keep me posted&rdquo;. It is never ticked for you. If you
              tick it, Iphe can message you by email and WhatsApp about future
              events, merch drops and news.
            </p>
            <p>
              If you leave it empty, you will only hear from us about the thing
              you bought or signed up for. You can change your mind at any time:
              email {mail} and you will be taken off.
            </p>
          </Section>

          <Section n="04" heading="Payments">
            <p>
              You pay on our payment partner&apos;s page, not on this site. Your
              card or bank details go straight to them. We never see or store
              them. They tell us only whether the payment went through, how much
              it was, and a reference number.
            </p>
          </Section>

          <Section n="05" heading="Who sees it">
            <p>
              Iphe, and the small number of people who help him run an event or
              keep this site working. Nobody else, and it is never sold or
              swapped.
            </p>
            <p>
              To run the site we use a few companies that store or handle data
              for us and may only use it on our instructions: a database and file
              host (Supabase), a website host (Vercel), an email sender (Resend),
              and the payment partner. Some of their computers are outside both
              the UK and Nigeria, including in the EU and the United States. They
              are bound by contracts that require them to protect it.
            </p>
          </Section>

          <Section n="06" heading="How long">
            <p>
              Order records are kept for as long as tax and accounting rules
              require, which in the UK is up to six years. Waitlist details and
              your &ldquo;Keep me posted&rdquo; choice are kept until you ask us
              to remove them.
            </p>
          </Section>

          <Section n="07" heading="Cookies and tracking">
            <p>
              This site sets no cookies for visitors and has no advertising
              trackers. It counts page views with a privacy-friendly tool that
              does not use cookies and does not identify you. Your browser
              remembers, for one visit only, that you have already seen the
              opening animation.
            </p>
          </Section>

          <Section n="08" heading="Your rights">
            <p>
              Wherever you are, you can ask us for a copy of what we hold about
              you, ask us to correct it or delete it, object to how we use it,
              or withdraw a consent you gave. Email {mail}. We will reply within
              one month, and it costs nothing.
            </p>
            <p>
              These rights come from UK data protection law (the UK GDPR and the
              Data Protection Act 2018) and, if you are in Nigeria, the Nigeria
              Data Protection Act 2023. If you are unhappy with how we handle a
              request you can complain to the UK Information Commissioner&apos;s
              Office at ico.org.uk, or to the Nigeria Data Protection Commission
              at ndpc.gov.ng.
            </p>
          </Section>
        </div>
      </div>
    </main>
  );
}
