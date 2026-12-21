"use client";

import { ReactNode } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import SmoothScroll from "@/components/SmoothScroll";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import Loader from "@/components/Loader";
import PageTransition from "@/components/PageTransition";
import MotionProvider from "@/components/MotionProvider";
import Grain from "@/components/Grain";
import { isBarePath, isSlimPath } from "@/lib/chrome";

const Cursor = dynamic(() => import("@/components/Cursor"), { ssr: false });
const ShopTab = dynamic(() => import("@/components/commerce/ShopTab"), { ssr: false });

export default function SiteChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";

  if (isBarePath(pathname)) {
    // .native-cursor undoes the global `cursor: none` from globals.css.
    return <div className="native-cursor">{children}</div>;
  }

  return (
    <>
      <MotionProvider>
        <Loader />
        <SmoothScroll>
          <Cursor />
          <Nav />
          <PageTransition>{children}</PageTransition>
          {isSlimPath(pathname) ? (
            <footer className="border-t border-line bg-bg">
              <div className="mx-auto flex max-w-[85rem] flex-col gap-3 px-6 py-6 font-mono text-xs uppercase tracking-widest text-muted sm:flex-row sm:items-center sm:justify-between md:px-10">
                <span>© 2026 Iphe · Built by Greyform</span>
                <span className="flex items-center gap-6">
                  <a href="mailto:contact@ipheclan.com" data-cursor="hover" className="text-fg transition-colors hover:text-accent">
                    contact@ipheclan.com
                  </a>
                  <a href="/privacy" data-cursor="hover" className="transition-colors hover:text-fg">
                    Privacy
                  </a>
                </span>
              </div>
            </footer>
          ) : (
            <Footer />
          )}
        </SmoothScroll>
        {/* Not while paying, not on a ticket, and not in the shop itself. */}
        {isSlimPath(pathname) || pathname.startsWith("/shop") ? null : <ShopTab />}
      </MotionProvider>
      <Grain />
    </>
  );
}
