import { type ComponentProps, useState } from "react";
import { cn } from "@/lib/utils";

type ImageProps = ComponentProps<"img"> & {
  src: string;
  alt: string;
  className?: string;
};

const Image = ({ className, src, alt, ...props }: ImageProps) => {
  const [loaded, setLoaded] = useState<boolean>(false);

  return (
    <div className={cn("bg-faded shrink-0 overflow-hidden", !loaded && "animate-pulse", className)}>
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        onLoad={() => setLoaded(true)}
        className={cn(
          "size-full object-cover opacity-0 transition-opacity",
          loaded && "opacity-100"
        )}
        {...props}
      />
    </div>
  );
};

export default Image;
