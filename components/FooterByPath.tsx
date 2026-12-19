"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { requiredRole } from "@/lib/auth/landing";

/** The compact footer on admin pages, the full one everywhere else. Both are rendered on the server and passed in. */
export function FooterByPath({ full, compact }: { full: ReactNode; compact: ReactNode }) {
	const pathname = usePathname();
	return requiredRole(pathname ?? "/") === "ADMIN" ? compact : full;
}
