"use client";

import * as React from "react";
import { useTheme } from "next-themes";
import LightRays from "@/components/LightRays";
import { LoginForm } from "@/components/login-form";

export default function Home() {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  return (
    <main className="relative flex min-h-dvh w-full overflow-hidden bg-background">
      <div className="pointer-events-none fixed inset-0 z-0">
        {mounted && resolvedTheme === "light" ? (
          <div
            className="h-full w-full bg-cover bg-center bg-no-repeat"
            style={{
              backgroundImage: "url('/light-bg-spotlight.png')",
            }}
          />
        ) : (
          <LightRays
            raysOrigin="top-left"
            raysColor="#FFD39A"
            raysSpeed={1}
            lightSpread={1}
            rayLength={3}
            glow={0.9}
            haze={0.45}
            followMouse={false}
            mouseInfluence={0.1}
            rayDensity={1.3}
            tilt={-32}
            raySharpness={0.35}
            atmosphere={0}
            intensity={0.7}
            fadeDistance={1}
            saturation={1}
            noiseAmount={0}
            distortion={0}
            pulsating={false}
            cursorShadow={false}
            clickPulse={false}
            intro
            lightMode={false}
            style={{}}
          />
        )}
      </div>

      {/* Top-left brand */}
      <header className="fixed left-6 top-0 z-20 flex items-center gap-6 sm:left-8">
        <div className="inline-flex min-h-11 shrink-0 items-center pr-3 sm:-ml-2 sm:min-h-[52px]">
          <span className="text-2xl font-bold tracking-tight text-foreground drop-shadow-[0_2px_8px_rgba(99,102,241,0.12)] dark:drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
            Arkah Lighting
          </span>
        </div>
        <span className="h-6 w-px shrink-0 bg-white/30" aria-hidden="true" />
        <span className="text-sm font-medium text-foreground sm:text-base">
          Let there be Light
        </span>
      </header>

      {/* Left 60% showcase area on desktop */}
      <div className="relative z-10 hidden flex-col items-start justify-center pl-10 pr-12 sm:pl-14 lg:flex lg:w-[58%]">
        <div className="max-w-lg space-y-5">
          <div className="inline-flex flex-col">
            <h2 className="text-5xl font-extrabold leading-[1.08] tracking-tight text-foreground dark:drop-shadow-[0_2px_16px_rgba(0,0,0,0.85)] xl:text-6xl">
              A Brighter Way
              <br />
              to Work.
            </h2>
            <svg
              viewBox="0 0 260 16"
              fill="none"
              className="mt-1.5 h-3.5 w-56 text-amber-600/90 dark:hidden"
              aria-hidden="true"
            >
              <path
                d="M3 12C68 3 175 2 257 9"
                stroke="currentColor"
                strokeWidth="5"
                strokeLinecap="round"
              />
            </svg>
            <svg
              viewBox="0 0 260 16"
              fill="none"
              className="mt-1.5 hidden h-3.5 w-56 opacity-85 dark:block"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="metallic-quote-dark" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#785828" />
                  <stop offset="32%" stopColor="#C69D53" />
                  <stop offset="50%" stopColor="#E4CA8D" />
                  <stop offset="70%" stopColor="#B58B42" />
                  <stop offset="100%" stopColor="#6B4E23" />
                </linearGradient>
              </defs>
              <path
                d="M3 12C68 3 175 2 257 9"
                stroke="url(#metallic-quote-dark)"
                strokeWidth="5"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <p className="text-lg font-medium tracking-tight text-foreground/80 dark:text-foreground/75">
            Connecting people, processes and possibilities.
          </p>
        </div>
      </div>

      {/* Right 42% sign-in area */}
      <section className="relative z-10 flex min-h-dvh w-full items-center justify-center px-6 py-16 lg:w-[42%] lg:px-10">
        <LoginForm />
      </section>
    </main>
  );
}
