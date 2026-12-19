import { departmentPhotoSrc } from "@/lib/photos";

export function DepartmentPhotoCarousel({
  photos,
  alt,
  imgClassName,
  focusable = false,
}: {
  photos: string[];
  alt: string;
  imgClassName?: string;
  focusable?: boolean;
}) {
  const scrollable = photos.length > 1;
  return (
    <div
      tabIndex={focusable && scrollable ? 0 : undefined}
      role={focusable && scrollable ? "region" : undefined}
      aria-label={focusable && scrollable ? `${alt} — swipe or use arrow keys` : undefined}
      className="flex h-full w-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {photos.map((path, index) => {
        const src = departmentPhotoSrc(path);
        if (!src) return null;
        return (
          <img
            key={`${path}-${index}`}
            src={src}
            alt={scrollable ? `${alt} photo ${index + 1} of ${photos.length}` : alt}
            loading="lazy"
            decoding="async"
            className={`h-full w-full shrink-0 snap-center object-cover ${imgClassName ?? ""}`}
          />
        );
      })}
    </div>
  );
}
