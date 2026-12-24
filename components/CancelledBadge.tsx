import { Badge } from "@/components/ui/Badge";

/** Marks a session the studio cancelled, wherever it is shown. Always the word, never colour alone. */
export function CancelledBadge() {
	return <Badge tone="warning">Cancelled</Badge>;
}
