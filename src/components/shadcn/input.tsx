import * as React from "react"
import { cn } from "cn"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        // 16px on phones so iOS does not zoom the page on focus
        "h-11 w-full min-w-0 rounded-[12px] border border-input bg-white px-3.5 py-1 text-base text-ink transition-colors outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-ink placeholder:text-muted focus-visible:border-sky-deep disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-n-50 disabled:opacity-60 aria-invalid:border-bad md:text-[15px]",
        className
      )}
      {...props}
    />
  )
}

export { Input }
