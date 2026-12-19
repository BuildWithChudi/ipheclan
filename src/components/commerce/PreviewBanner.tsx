/** Shown to a signed-in admin looking at something the public cannot see. */
export default function PreviewBanner({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-[45] border-t border-line bg-bg/95 px-6 py-3 text-center font-mono text-xs uppercase tracking-widest text-fg backdrop-blur">
      {children}
    </div>
  );
}
