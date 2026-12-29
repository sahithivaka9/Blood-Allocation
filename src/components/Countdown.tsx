"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export function Countdown({ until }: { until: string }) {
  const router = useRouter();
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => {
      const ms = new Date(until).getTime() - Date.now();
      setLeft(Math.max(0, ms));
      if (ms <= 0) {
        clearInterval(timer);
        router.refresh();
      }
    };
    const timer = setInterval(tick, 1000);
    tick();
    return () => clearInterval(timer);
  }, [until, router]);
  if (left === null) return null;
  const s = Math.floor(left / 1000);
  return <span className="countdown">{Math.floor(s / 3600)}h {Math.floor((s % 3600) / 60)}m {s % 60}s left</span>;
}
