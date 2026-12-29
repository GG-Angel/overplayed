import NextImage from "next/image";
import { type ComponentProps, useState } from "react";
import { cn } from "@/lib/utils";

const Image = ({ className, src, alt, ...props }: ComponentProps<typeof NextImage>) => {
  const [loaded, setLoaded] = useState<boolean>(false);

  return (
    <div
      className={cn(
        "bg-faded relative shrink-0 overflow-hidden",
        !loaded && "animate-pulse",
        className
      )}
    >
      <NextImage
        src={src}
        alt={alt}
        fill
        unoptimized
        onLoad={() => setLoaded(true)}
        className={cn("object-cover opacity-0 transition-opacity", loaded && "opacity-100")}
        {...props}
      />
    </div>
  );
};

export default Image;
