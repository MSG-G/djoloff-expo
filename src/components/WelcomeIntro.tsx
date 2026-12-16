import { useEffect, type CSSProperties } from "react";
import { Logo } from "./Logo";

const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

export function WelcomeIntro({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onDone, 4200);
    return () => window.clearTimeout(t);
  }, [onDone]);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <div className="animate-rise" style={d(100)}>
        <Logo size="lg" />
      </div>
      <p
        className="animate-rise mt-10 text-sm uppercase tracking-[0.45em] text-muted-foreground"
        style={d(500)}
      >
        Bienvenue à
      </p>
      <h1
        className="mt-3 font-display text-[clamp(2.25rem,11vw,4rem)] font-semibold leading-none sm:text-8xl"
        aria-label="Djoloff Expo"
      >
        {"Djoloff Expo".split("").map((ch, i) => (
          <span key={i} aria-hidden className="animate-letter text-brass" style={d(800 + i * 85)}>
            {ch === " " ? "\u00A0" : ch}
          </span>
        ))}
      </h1>
      <span
        className="animate-draw mt-6 block h-1 w-48 rounded-full bg-[var(--sun)]"
        style={d(1900)}
      />
      <p className="animate-rise mt-6 max-w-sm text-base text-muted-foreground" style={d(2200)}>
        L’art de recevoir, signé Djoloff Relax Ameublement.
      </p>
      <button
        type="button"
        onClick={onDone}
        className="btn-brass animate-rise mt-12 text-sm"
        style={d(600)}
      >
        Commencer
      </button>
    </div>
  );
}
