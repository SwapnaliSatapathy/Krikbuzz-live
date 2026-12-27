import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

/**
 * Split navy / white shell shared by the login and signup screens.
 * Left: full-height navy brand panel with decorative delivery beads and arcs.
 * Right: white form panel with heading, form slot and footer slot.
 */
export default function AuthShell({ heading, children, footer }) {
  return (
    <div className="min-h-screen bg-white lg:grid lg:min-h-screen lg:grid-cols-[minmax(320px,39%)_1fr]">
      {/* Navy brand panel */}
      <aside className="surface-navy relative flex flex-col overflow-hidden bg-navy px-6 pb-8 pt-6 text-white sm:px-10 lg:min-h-screen lg:px-12 lg:pb-10 lg:pt-12">
        <div className="stadium-arcs" aria-hidden="true">
          <span className="stadium-arc stadium-arc--a" />
          <span className="stadium-arc stadium-arc--b" />
          <span className="stadium-arc stadium-arc--c" />
        </div>

        <Link
          to="/home"
          aria-label="Krikbuzz Live — home"
          className="relative flex w-fit items-baseline gap-2 rounded-md font-display text-[2rem] font-bold leading-none tracking-tight sm:text-[2.35rem] lg:text-[2.6rem]"
        >
          <span className="text-white">Krikbuzz</span>
          <span className="text-flood">Live</span>
        </Link>

        <div className="relative mt-8 lg:mt-0 lg:flex lg:flex-1 lg:flex-col lg:justify-center lg:pb-16">
          <h2 className="font-display text-[2.5rem] font-bold leading-[1.02] tracking-tight text-white sm:text-[3rem] lg:text-[3.4rem]">
            Call the next
            <br />
            over.
          </h2>

          {/* Decorative deliveries: 1, 0, 4 (blue), W (red square), 2 in-flight */}
          <div
            aria-hidden="true"
            className="mt-6 flex max-w-[300px] flex-wrap items-center gap-2.5 sm:gap-3 lg:mt-8"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-bead font-display text-xl font-bold leading-none text-muted shadow-[0_10px_20px_-12px_rgba(0,0,0,0.7)] sm:h-14 sm:w-14 sm:text-2xl">
              1
            </span>
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-bead font-display text-xl font-bold leading-none text-muted shadow-[0_10px_20px_-12px_rgba(0,0,0,0.7)] sm:h-14 sm:w-14 sm:text-2xl">
              0
            </span>
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-four font-display text-xl font-bold leading-none text-white shadow-[0_10px_24px_-10px_rgba(29,95,209,0.9)] sm:h-14 sm:w-14 sm:text-2xl">
              4
            </span>
            <span className="mt-2 flex h-12 w-12 items-center justify-center rounded-[1rem] bg-ball font-display text-xl font-bold leading-none text-white shadow-[0_10px_24px_-10px_rgba(200,16,46,0.9)] sm:h-14 sm:w-14 sm:text-2xl">
              W
            </span>
            <span className="mt-2 h-12 w-12 rounded-full border-[1.5px] border-dashed border-white/35 sm:h-14 sm:w-14" />
            <span className="mt-2 h-12 w-12 rounded-full border-[1.5px] border-dashed border-white/35 sm:h-14 sm:w-14" />
          </div>
        </div>

        <div className="relative mt-6 lg:mt-0">
          <span className="inline-flex items-center rounded-lg border-[1.5px] border-flood/80 px-3.5 py-1.5 text-sm font-bold leading-none text-flood">
            Simulated match
          </span>
        </div>
      </aside>

      {/* White form panel */}
      <main className="flex flex-col px-5 py-8 sm:px-10 sm:py-12 lg:min-h-screen lg:justify-center lg:px-16 lg:py-14">
        <div className="mx-auto w-full max-w-[440px]">
          <Link
            to="/home"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-semibold text-muted transition-colors hover:text-navy"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to home
          </Link>

          <h1 className="mt-4 font-display text-[2.75rem] font-bold leading-none tracking-tight text-navy sm:text-[3.25rem]">
            {heading}
          </h1>

          <div className="mt-7 sm:mt-8">{children}</div>

          {footer && <div className="mt-7">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
