import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

type CreateDemoCardProps = { action: () => void; pending: boolean; error?: string };

/** Takes the place of the design's two "Try as..." cards: one create button for a private demo account. */
export function CreateDemoCard({ action, pending, error }: CreateDemoCardProps) {
	return (
		<Card emphasis>
			<p className="text-xs font-semibold tracking-eyebrow text-accent uppercase">No registration</p>
			<h2 className="mt-2 text-2xl">Get your own demo account</h2>
			<p className="mt-3 text-ink-muted">
				You get a dog owner login and a studio admin login that only you can use. Nobody else sees what you do, and everything is
				deleted after 24 hours.
			</p>
			{error ? <AlertBanner tone="warning" title={error} className="mt-5" /> : null}
			<form action={action} className="mt-6">
				<Button type="submit" size="lg" pending={pending} className="w-full sm:w-auto">
					{pending ? "Creating your demo account…" : "Create a 24-hour demo account"}
				</Button>
			</form>
		</Card>
	);
}
