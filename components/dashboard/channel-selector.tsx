"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { t, type Lang } from "@/lib/i18n";

interface Props {
  clientId: string;
  /** Channel names from the sheet's "Channel Tracker@…" tabs */
  channels: string[];
  lang?: Lang;
}

/**
 * Overall / per-channel switch. Selection lives in the ?channel= URL param —
 * same mechanism as the brand selector and date range — so it survives
 * refreshes and date changes. "Overall" removes the param.
 */
export function ChannelSelector({ clientId, channels, lang = "en" }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const raw = (searchParams.get("channel") || "").toLowerCase();
  const current = channels.find((c) => c.toLowerCase() === raw) ?? null;

  if (channels.length === 0) return null;

  function select(channel: string | null) {
    const params = new URLSearchParams(searchParams.toString());
    if (channel) params.set("channel", channel);
    else params.delete("channel");
    const qs = params.toString();
    startTransition(() => {
      router.replace(qs ? `/${clientId}?${qs}` : `/${clientId}`, { scroll: false });
    });
  }

  const options: { key: string; label: string; value: string | null }[] = [
    { key: "__overall", label: t(lang, "allChannels"), value: null },
    ...channels.map((c) => ({ key: c, label: c, value: c })),
  ];

  return (
    <div className="flex items-center gap-[6px]" role="group" aria-label={t(lang, "channel")}>
      {options.map((o) => {
        const active = o.value === current;
        return (
          <button
            key={o.key}
            onClick={() => select(o.value)}
            aria-pressed={active}
            className={`text-[12px] py-[5px] px-3 rounded-[6px] border transition-all ${
              active
                ? "border-[var(--blue)] bg-[var(--blue-bg)] text-[var(--blue)] font-medium"
                : "border-[var(--border)] text-[var(--t3)] hover:text-[var(--t1)] hover:border-[var(--border-hover)]"
            } ${isPending ? "opacity-60" : ""}`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
