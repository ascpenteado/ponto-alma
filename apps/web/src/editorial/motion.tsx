"use client";

import { gsap } from "gsap";
import { useEffect, useRef, type ReactNode } from "react";

type EditorialMotionProps = {
  children: ReactNode;
};

export function EditorialMotion({ children }: EditorialMotionProps) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const rootElement = root.current;
    if (!rootElement) return;

    const targets = Array.from(
      rootElement.querySelectorAll<HTMLElement>("[data-editorial-motion]"),
    );
    if (targets.length === 0) return;

    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let animation: gsap.core.Tween | undefined;

    if (!preference.matches) {
      animation = gsap.fromTo(
        targets,
        { autoAlpha: 0.92, y: 16 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.5,
          stagger: 0.1,
          ease: "power2.out",
          onComplete: () => gsap.set(targets, { clearProps: "opacity,visibility,transform" }),
        },
      );
    }

    const handlePreferenceChange = (event: MediaQueryListEvent) => {
      if (!event.matches) return;

      animation?.progress(1).kill();
      animation = undefined;
      gsap.set(targets, { clearProps: "opacity,visibility,transform" });
    };

    preference.addEventListener("change", handlePreferenceChange);

    return () => {
      preference.removeEventListener("change", handlePreferenceChange);
      animation?.kill();
      gsap.set(targets, { clearProps: "opacity,visibility,transform" });
    };
  }, []);

  return <div ref={root}>{children}</div>;
}
