// Images are shipped pre-sized as webp and the optimizer is off (standards §4), so these match the files in
// public/images and give every <Image> its real width and height (no layout shift).
export const CLASS_IMAGE_SIZE = { width: 1200, height: 750 } as const;
export const INSTRUCTOR_IMAGE_SIZE = { width: 800, height: 1000 } as const;
export const HERO_IMAGE_SIZE = { width: 1200, height: 960 } as const;
export const GALLERY_IMAGE_SIZE = { width: 600, height: 800 } as const;
