import type { ComponentProps } from "react";
import type { CurrentUserResponse } from "@/api/generated/model";
import Image from "@/components/ui/Image";
import { cn, extractImageUrl } from "@/lib/utils";

type AvatarProps = ComponentProps<"button"> & {
  user: CurrentUserResponse;
};

const Avatar = ({ user, className, ...props }: AvatarProps) => {
  const profilePictureUrl = extractImageUrl(user.images, "sm");

  return (
    <button
      type="button"
      className={cn(
        "inline-flex size-8 shrink-0 cursor-pointer items-center overflow-hidden rounded-full transition-transform hover:scale-110 active:scale-100",
        className
      )}
      {...props}
    >
      <Image
        src={profilePictureUrl}
        className="aspect-square size-full object-cover"
        alt="Profile picture"
      />
    </button>
  );
};

export default Avatar;
