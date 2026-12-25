import Image from "next/image";
import { ClassCard } from "@/app/_components/ClassCard";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Eyebrow } from "@/components/ui/Eyebrow";
import { ArrowIcon } from "@/components/ui/icons";
import { HOME_GALLERY_PHOTOS } from "@/lib/content/gallery";
import { HERO_IMAGE, TESTIMONIALS } from "@/lib/content/home";
import { GALLERY_IMAGE_SIZE, HERO_IMAGE_SIZE } from "@/lib/content/image-sizes";
import { listClassTypes } from "@/lib/dal/studio";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
	title: "Nama-Stay · Sit. Stay. Stretch.",
	description:
		"Downward Dog, but for actual dogs. A fictional yoga studio for dogs: small classes, soft mats and a very low bar for success.",
	path: "/",
	absoluteTitle: true,
});

/** The home page. Class cards come from the DAL, so a signed-in visitor sees their own demo session's classes. */
export default async function HomePage() {
	const classTypes = await listClassTypes();
	return (
		<>
			<section aria-labelledby="home-title" className="mx-auto w-full max-w-6xl px-5 pt-10 pb-12">
				<div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-14">
					<div>
						<h1 id="home-title">
							<span className="sr-only">Sit. Stay. Stretch. Yoga classes for dogs</span>
							<Image
								src="/brand/nama-stay-lockup.svg"
								alt="Nama-Stay"
								width={452}
								height={96}
								loading="eager"
								className="h-12 w-auto sm:h-16 lg:h-20"
							/>
						</h1>
						<p className="mt-5 font-display text-2xl text-brand italic sm:text-3xl">Sit. Stay. Stretch.</p>
						<p className="mt-5 max-w-lg text-lg">
							Downward Dog, but for actual dogs. Small classes, soft mats and a very low bar for success.
						</p>
						<div className="mt-8 flex flex-wrap gap-3">
							<ButtonLink href="/timetable" size="lg">
								View timetable <ArrowIcon className="size-4.5" />
							</ButtonLink>
							<ButtonLink href="/classes" variant="secondary" size="lg">
								See the classes
							</ButtonLink>
						</div>
					</div>
					{/* The hero is the page's LCP image, so it loads eagerly and first. */}
					<Image
						src={HERO_IMAGE.src}
						alt={HERO_IMAGE.alt}
						{...HERO_IMAGE_SIZE}
						loading="eager"
						fetchPriority="high"
						className="h-auto w-full rounded-lg border border-border object-cover motion-safe:animate-breathe"
					/>
				</div>
			</section>

			<section aria-labelledby="intro-title" className="bg-surface-sunken py-14">
				<div className="mx-auto w-full max-w-narrow px-5 text-center">
					<Eyebrow>The studio</Eyebrow>
					<h2 id="intro-title" className="mt-2 mb-5 text-2xl sm:text-3xl">
						A quiet room, a soft mat, a dog.
					</h2>
					<p className="text-lg">
						Nama-Stay is a yoga studio for dogs. We offer four classes, each led by a qualified instructor and attended by dogs
						who may or may not take part. Both outcomes are fine.
					</p>
				</div>
			</section>

			<section aria-labelledby="classes-title" className="py-14">
				<div className="mx-auto w-full max-w-6xl px-5">
					<div className="mb-8 flex flex-wrap items-end justify-between gap-3">
						<div>
							<Eyebrow>Classes</Eyebrow>
							<h2 id="classes-title" className="mt-2 text-2xl sm:text-3xl">
								Four ways to stretch
							</h2>
						</div>
						<ButtonLink href="/classes" variant="quiet">
							All class details <ArrowIcon className="size-4.5" />
						</ButtonLink>
					</div>
					<div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
						{classTypes.map((classType) => (
							<ClassCard key={classType.slug} classType={classType} />
						))}
					</div>
				</div>
			</section>

			<section aria-labelledby="gallery-title" className="pb-14">
				<div className="mx-auto w-full max-w-6xl px-5">
					<div className="mb-8 flex flex-wrap items-end justify-between gap-3">
						<div>
							<Eyebrow>Gallery</Eyebrow>
							<h2 id="gallery-title" className="mt-2 text-2xl sm:text-3xl">
								The studio, mostly still
							</h2>
						</div>
						<ButtonLink href="/gallery" variant="quiet">
							See the full gallery <ArrowIcon className="size-4.5" />
						</ButtonLink>
					</div>
					{/* Focusable so keyboard users can scroll it on phones, where it runs sideways. */}
					<ul
						aria-label="Studio gallery"
						tabIndex={0}
						className="-mx-1 flex snap-x snap-mandatory gap-4 overflow-x-auto px-1 pt-1 pb-4 md:grid md:grid-cols-5 md:overflow-visible"
					>
						{HOME_GALLERY_PHOTOS.map((photo) => (
							<li key={photo.name} className="w-7/10 shrink-0 snap-start md:w-auto">
								<Image
									src={photo.src}
									alt={photo.alt}
									{...GALLERY_IMAGE_SIZE}
									className="aspect-3/4 h-auto w-full rounded-lg border border-border object-cover"
								/>
							</li>
						))}
					</ul>
				</div>
			</section>

			<section aria-labelledby="testimonials-title" className="bg-surface-sunken py-14">
				<div className="mx-auto w-full max-w-6xl px-5">
					<h2 id="testimonials-title" className="sr-only">
						What owners say
					</h2>
					<div className="grid gap-5 sm:grid-cols-2">
						{TESTIMONIALS.map((testimonial) => (
							<figure key={testimonial.by} className="rounded-lg border border-border bg-surface-raised p-6">
								<blockquote className="font-display text-xl">{testimonial.quote}</blockquote>
								<figcaption className="mt-4 text-sm text-ink-muted">{testimonial.by}</figcaption>
							</figure>
						))}
					</div>
				</div>
			</section>

			<section aria-labelledby="cta-title" className="pt-14">
				<div className="mx-auto w-full max-w-6xl px-5">
					<div className="grid justify-items-center gap-5 rounded-xl bg-brand-soft px-6 py-14 text-center">
						<Eyebrow>Next class</Eyebrow>
						<h2 id="cta-title" className="text-2xl sm:text-3xl">
							Your dog is welcome on the mat.
						</h2>
						<p className="max-w-lg">
							Look at the week, pick a session, and bring a calm dog. Or bring a dog that is not calm. We have mats for both.
						</p>
						<ButtonLink href="/timetable" size="lg">
							View timetable
						</ButtonLink>
					</div>
				</div>
			</section>
		</>
	);
}
