import { PhotoGallery } from "@/app/gallery/_components/PhotoGallery";
import { PageHeader } from "@/components/ui/PageHeader";
import { GALLERY_PHOTOS } from "@/lib/content/gallery";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
	title: "Gallery",
	description: "Photographs from ordinary classes at Nama-Stay, a fictional yoga studio for dogs. Nobody was asked to pose.",
	path: "/gallery",
});

export default function GalleryPage() {
	return (
		<>
			<PageHeader
				eyebrow="Gallery"
				title="The studio, mostly still"
				lead="Photographs from ordinary classes. Nobody was asked to pose. Several did."
			/>
			<div className="mx-auto w-full max-w-6xl px-5 pb-16">
				<PhotoGallery photos={GALLERY_PHOTOS} />
			</div>
		</>
	);
}
