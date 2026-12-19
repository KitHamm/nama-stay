"use client";

import Form from "next/form";
import { useRouter, useSearchParams } from "next/navigation";
import { useOptimistic, useTransition, type ChangeEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { resolveClassFilter, TIMETABLE_PATH, timetableHref } from "@/lib/studio/timetable";

type ClassOption = { slug: string; name: string };

/**
 * The timetable's class filter. Without JavaScript it is a plain GET form and "Show" submits it. With JavaScript,
 * changing the select pushes the new URL without scrolling; this component lives in the timetable layout, outside the
 * loading boundary, so it stays mounted and keeps focus while the week reloads.
 */
export function ClassFilter({ options }: { options: readonly ClassOption[] }) {
	const router = useRouter();
	const searchParams = useSearchParams();
	// The route renders per request, so the server render already has the real params (no Suspense boundary needed).
	const selected =
		resolveClassFilter(
			searchParams.getAll("class"),
			options.map((option) => option.slug),
		) ?? "";
	// Shows the new choice at once; it settles on the URL's value when the navigation finishes.
	const [shown, setShown] = useOptimistic(selected);
	const [, startTransition] = useTransition();

	function handleChange(event: ChangeEvent<HTMLSelectElement>) {
		const slug = event.target.value;
		startTransition(() => {
			setShown(slug);
			router.push(timetableHref(slug || null), { scroll: false });
		});
	}

	return (
		<Form action={TIMETABLE_PATH} scroll={false} className="flex flex-wrap items-end gap-3">
			<Select id="class-filter" name="class" label="Class" value={shown} onChange={handleChange} className="w-full sm:w-64">
				<option value="">All classes</option>
				{options.map((option) => (
					<option key={option.slug} value={option.slug}>
						{option.name}
					</option>
				))}
			</Select>
			<Button type="submit" variant="secondary">
				Show
			</Button>
		</Form>
	);
}
