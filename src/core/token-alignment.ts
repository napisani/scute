import type { TokenDescriptions } from "./provider";

export type TokenDescriptionsResult = {
	descriptions: string[];
	receivedLength: number;
	repaired: boolean;
	missingIndices: number[];
	extraIndices: number[];
	duplicateIndices: number[];
};

export function alignDescriptions(
	entries: (typeof TokenDescriptions.Type)["descriptions"],
	expectedLength: number,
): TokenDescriptionsResult {
	const descriptions = new Array<string>(expectedLength).fill("");
	const missing = new Set<number>();

	for (let i = 0; i < expectedLength; i++) {
		missing.add(i);
	}

	const extraIndices: number[] = [];
	const duplicateIndices: number[] = [];
	const seen = new Set<number>();
	let repaired = false;

	entries.forEach((entry) => {
		const index = entry.index;

		if (!Number.isInteger(index) || index < 0 || index >= expectedLength) {
			repaired = true;
			extraIndices.push(index);

			return;
		}

		if (seen.has(index)) {
			repaired = true;
			duplicateIndices.push(index);

			return;
		}

		seen.add(index);
		const sanitized = sanitizeDescription(entry.description);
		descriptions[index] = sanitized;
		missing.delete(index);
	});

	if (missing.size > 0) {
		repaired = true;
	}

	return {
		descriptions,
		receivedLength: entries.length,
		repaired,
		missingIndices: Array.from(missing).sort((a, b) => a - b),
		extraIndices: extraIndices
			.filter((value) => Number.isFinite(value))
			.sort((a, b) => a - b),
		duplicateIndices: duplicateIndices.sort((a, b) => a - b),
	};
}

function sanitizeDescription(description: string): string {
	let normalized = description.replace(/\s+/g, " ").trim();
	const MAX_LENGTH = 160;

	if (normalized.length > MAX_LENGTH) {
		normalized = normalized.slice(0, MAX_LENGTH).trimEnd();
	}

	return normalized;
}
