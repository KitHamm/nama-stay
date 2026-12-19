import { AlertBanner } from "@/components/ui/AlertBanner";
import { DOG_CAP_NOTE } from "@/lib/dogs/dog-rules";

/** The note that replaces "Add a dog" at the cap. The list page and /dogs/new both use it. */
export function DogCapNote() {
	return <AlertBanner tone="info" live={false} title={DOG_CAP_NOTE} className="max-w-2xl" />;
}
