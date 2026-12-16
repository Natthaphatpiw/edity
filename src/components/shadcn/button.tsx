import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

// Edity's own button shapes (see components/ui/Button.tsx), under shadcn's variant names
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-[background-color,color,transform,box-shadow] duration-150 outline-none select-none active:not-aria-[haspopup]:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-ink text-white hover:bg-n-800 disabled:bg-n-200 disabled:text-n-500 disabled:opacity-100",
        outline: "bg-raise font-medium text-ink shadow-raise hover:bg-raise-hover aria-expanded:bg-raise-hover",
        secondary: "bg-raise font-medium text-ink shadow-raise hover:bg-raise-hover",
        ghost: "font-medium text-n-700 hover:bg-ink/5 hover:text-ink aria-expanded:bg-ink/5 aria-expanded:text-ink",
        destructive: "bg-bad-tint font-medium text-bad hover:bg-[#fbdde3]",
        link: "rounded-none text-ink underline-offset-4 hover:underline",
      },
      size: {
        default: "h-12 px-5.5 text-base",
        xs: "h-7 gap-1 px-2.5 text-xs [&_svg:not([class*='size-'])]:size-3.5",
        sm: "h-10 gap-1.5 px-4 text-sm pointer-coarse:h-11",
        lg: "h-13.5 px-7 text-base",
        icon: "size-11",
        "icon-xs": "size-7 [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "size-10 pointer-coarse:size-11",
        "icon-lg": "size-13",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
