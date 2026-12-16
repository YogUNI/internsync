"use client";

import { Switch as SwitchPrimitive } from "radix-ui";
import * as React from "react";

import { cn } from "@/lib/utils";

function Switch({
  className,
  ...props
}: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "group/switch relative inline-flex h-11 w-12 shrink-0 items-center justify-center rounded-pill disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className="absolute h-6 w-11 rounded-pill bg-line-strong transition-colors group-data-checked/switch:bg-action"
      />
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="relative block size-5 rounded-pill bg-white shadow-card transition-transform group-data-checked/switch:translate-x-6"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
