"use client"

import * as React from "react"
import * as SliderPrimitive from "@radix-ui/react-slider"

import { cn } from "@/lib/utils"
import { useWheelStep } from "@/components/editor/controls/useWheelStep"

function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  step = 1,
  onWheelStart,
  ...props
}: React.ComponentProps<typeof SliderPrimitive.Root> & {
  /** Called when a burst of wheel turns begins (it ends with onValueCommit), so a burst is one undo step. */
  onWheelStart?: () => void
}) {
  const _values = React.useMemo(
    () =>
      Array.isArray(value)
        ? value
        : Array.isArray(defaultValue)
          ? defaultValue
          : [min, max],
    [value, defaultValue, min, max]
  )

  // hover + mouse wheel moves the (first) thumb: up = more, Shift ×10, Alt ÷10
  const root = React.useRef<HTMLSpanElement>(null)
  const wheelValue = React.useRef<number | null>(null)
  useWheelStep(root, {
    enabled: !props.disabled && _values.length === 1 && Boolean(props.onValueChange),
    onStart: () => { wheelValue.current = _values[0]; onWheelStart?.() },
    onStep: (dir, f) => {
      const from = wheelValue.current ?? _values[0]
      const raw = from + dir * step * f
      const snapped = f < 1 ? raw : Math.round((raw - min) / step) * step + min
      const v = Math.min(max, Math.max(min, Math.round(snapped * 1000) / 1000))
      if (v === from) return
      wheelValue.current = v
      props.onValueChange?.([v])
    },
    onEnd: () => {
      const v = wheelValue.current
      wheelValue.current = null
      if (v !== null) props.onValueCommit?.([v])
    },
  })

  return (
    <SliderPrimitive.Root
      ref={root}
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      step={step}
      className={cn(
        "relative flex w-full touch-none items-center select-none data-[disabled]:opacity-50 data-[orientation=vertical]:h-full data-[orientation=vertical]:min-h-44 data-[orientation=vertical]:w-auto data-[orientation=vertical]:flex-col",
        className
      )}
      {...props}
    >
      <SliderPrimitive.Track
        data-slot="slider-track"
        className={cn(
          "bg-muted relative grow overflow-hidden rounded-full data-[orientation=horizontal]:h-1.5 data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-1.5"
        )}
      >
        <SliderPrimitive.Range
          data-slot="slider-range"
          className={cn(
            "bg-primary absolute data-[orientation=horizontal]:h-full data-[orientation=vertical]:w-full"
          )}
        />
      </SliderPrimitive.Track>
      {Array.from({ length: _values.length }, (_, index) => (
        <SliderPrimitive.Thumb
          data-slot="slider-thumb"
          key={index}
          className="border-primary bg-background ring-ring/50 block size-4 shrink-0 rounded-full border shadow-sm transition-[color,box-shadow] hover:ring-4 focus-visible:ring-4 focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50"
        />
      ))}
    </SliderPrimitive.Root>
  )
}

export { Slider }
