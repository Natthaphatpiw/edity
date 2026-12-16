import * as React from "react"
import { cn } from "cn"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        // 16px on phones so iOS does not zoom the page on focus
        "h-12 w-full min-w-0 rounded-xl px-4 py-1 bg-raise text-base text-ink shadow-[inset_0_0_0_1px_var(--line)] transition-[background-color,box-shadow] outline-none hover:bg-raise-hover focus:bg-white focus:shadow-[inset_0_0_0_2px_var(--ink)] file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-ink placeholder:text-muted disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:shadow-[inset_0_0_0_2px_var(--bad)]",
        className
      )}
      {...props}
    />
  )
}

export { Input }
