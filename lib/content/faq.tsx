import Link from "next/link";
import type { ReactNode } from "react";

/** One FAQ entry. `id` is stable for tests and anchors; the answer may hold a link. */
export type FaqItem = { id: string; question: string; answer: ReactNode };

// The design's answers that are true today. "Can I cancel a booking?" arrives with class-booking.
export const FAQ_ITEMS: readonly FaqItem[] = [
	{
		id: "poses",
		question: "Will my dog actually do the poses?",
		answer: "Some will. Most will not. Both are acceptable. A dog that lies down during Downward Dog has chosen a different pose, and we respect it.",
	},
	{
		id: "experience",
		question: "Does my dog need any experience?",
		answer: "No. Your dog needs to be able to be in a room. Everything after that is optional.",
	},
	{
		id: "bring",
		question: "What should we bring?",
		answer: "A water bowl if your dog prefers its own, and a blanket if it likes a familiar smell. Mats are provided. For Doga, bring your own mat or borrow one of ours.",
	},
	{
		id: "treats",
		question: "Are treats allowed?",
		answer: "Not during the poses. There is a small supply by the door for afterwards.",
	},
	{
		id: "nervous",
		question: "My dog is nervous around other dogs. Can we still come?",
		answer: "Yes. The Anxious Dog Calm Class is built for this. Mats are spaced well apart and your dog may leave the mat at any time. Write to us first and we will suggest a session.",
	},
	{
		id: "vaccinations",
		question: "Which vaccinations are needed?",
		answer: "Adult dogs need up-to-date vaccinations and flea and worm treatment. Puppies may join after their second vaccination.",
	},
	{
		id: "full-class",
		question: "What if a class is full?",
		answer: "Join the waitlist. If a spot opens we hold it for your dog for two hours and write to you in the demo inbox. Your dog need not do anything.",
	},
	{
		id: "real-studio",
		question: "Is Nama-Stay a real studio?",
		answer: (
			<>
				No. It is a fictional demo made for a portfolio. The classes, people and dogs are invented, and nothing you do here is real.{" "}
				<Link href="/demo-notice">Read the demo notice</Link>.
			</>
		),
	},
];

/** The card under the questions, pointing to the contact form. */
export const FAQ_CONTACT_CARD = {
	title: "Another question?",
	body: "Write to us and we will reply in the demo inbox.",
	action: "Contact the studio",
	href: "/contact",
} as const;
