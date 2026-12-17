import { cn } from "@/lib/utils";

/** Placeholder de carregamento com brilho (shimmer) deslizando. */
function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "animate-shimmer rounded-md bg-[linear-gradient(90deg,#E9E9EE_25%,#F6F6F9_50%,#E9E9EE_75%)] bg-[length:200%_100%]",
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
