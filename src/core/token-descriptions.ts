import { createHash } from "node:crypto";
import { Effect, Result } from "effect";
import { openDescriptionCache } from "./cache";
import {
	fetchTokenDescriptionsFromLlm,
	type TokenDescriptionsResult,
} from "./llm";
import { lookupManuals } from "./llm-context";
import { logDebug } from "./logger";
import { parseTokens } from "./shells";
import type { ParsedCommand, ParsedToken, TokenType } from "./shells/common";

function staticDescriptionForTokenType(type: TokenType): string | null {
	switch (type) {
		case "pipe":
			return "Pipe output to the next command";
		case "controlOperator":
			return "Control command execution flow";
		case "redirect":
			return "Redirect input or output";
		case "assignment":
			return "Set an environment variable";
		case "unknown":
			return "Unknown token";
		case "command":
		case "option":
		case "argument":
			return null;
	}
}

export type TokenDescriptionsDiagnostics = {
	tokenCount: number;
	staticCount: number;
	llmAttempted: boolean;
	llmReceivedLength: number | null;
	llmRepaired: boolean;
	missingIndices: number[];
	extraIndices: number[];
	duplicateIndices: number[];
};

export function getStaticTokenDescription(
	token: ParsedToken,
	index: number,
	allTokens: ParsedToken[],
): string | null {
	const baseDescription = staticDescriptionForTokenType(token.type);

	if (baseDescription) {
		return baseDescription;
	}

	if (token.type === "argument") {
		const previousToken = allTokens[index - 1] ?? null;

		if (previousToken?.type === "redirect") {
			return describeRedirectTarget(previousToken.value, token.value);
		}

		if (isLikelyFilePath(token.value)) {
			return describeFilePath(token.value);
		}

		if (isGlobPattern(token.value)) {
			return `Pattern argument (${token.value}) used for matching`;
		}

		if (isNumericValue(token.value)) {
			return `Numeric argument (${token.value})`;
		}
	}

	if (token.type === "option") {
		if (token.value === "-h" || token.value === "--help") {
			return "Display help information";
		}

		if (token.value === "-v" || token.value === "--version") {
			return "Show version information";
		}
	}

	return null;
}

export const describeTokens = Effect.fn("describeTokens")(function* (
	parsedCommand: ParsedCommand,
) {
	const parsedTokens = parseTokens(parsedCommand.tokens);
	const manuals = yield* lookupManuals(parsedTokens);

	const sourceHash = hashSource(
		manuals.flatMap((page) => [page.name, page.synopsis, page.description]),
	);

	const cache = yield* openDescriptionCache().pipe(
		Effect.catch(() =>
			Effect.as(logDebug("descriptions: cache unavailable"), null),
		),
	);

	const cached = cache
		? yield* cache
				.read(parsedCommand, sourceHash)
				.pipe(Effect.orElseSucceed(() => null))
		: null;

	if (cached) {
		return {
			descriptions: cached,
			diagnostics: null,
			providerError: null,
			retryable: false,
		};
	}

	const descriptions = new Array<string>(parsedCommand.tokens.length).fill("");
	applyStaticDescriptions(descriptions, parsedTokens);

	const staticCount = descriptions.filter(Boolean).length;
	const llmAttempted = staticCount < descriptions.length;

	const request = llmAttempted
		? yield* Effect.result(fetchTokenDescriptionsFromLlm(parsedTokens, manuals))
		: null;

	const result = request && Result.isSuccess(request) ? request.success : null;

	const providerError =
		request && Result.isFailure(request) ? request.failure.message : null;

	const retryable =
		providerError !== null ||
		Boolean(result?.missingIndices.some((index) => !descriptions[index]));

	if (result) {
		mergeDescriptions(descriptions, result.descriptions, parsedTokens);
	}

	for (const [index, description] of descriptions.entries()) {
		if (!description) {
			descriptions[index] = "(no description available)";
		}
	}

	if (cache && !retryable) {
		yield* cache
			.write(parsedCommand, sourceHash, descriptions)
			.pipe(Effect.catch(() => logDebug("descriptions: cache write failed")));
	}

	return {
		descriptions,
		diagnostics: buildDiagnostics(
			descriptions.length,
			staticCount,
			llmAttempted,
			result,
		),
		providerError,
		retryable,
	};
}, Effect.scoped);

function buildDiagnostics(
	tokenCount: number,
	staticCount: number,
	llmAttempted: boolean,
	result: TokenDescriptionsResult | null,
): TokenDescriptionsDiagnostics {
	return {
		tokenCount,
		staticCount,
		llmAttempted,
		llmReceivedLength: result?.receivedLength ?? null,
		llmRepaired: result?.repaired ?? false,
		missingIndices: result?.missingIndices ?? [],
		extraIndices: result?.extraIndices ?? [],
		duplicateIndices: result?.duplicateIndices ?? [],
	};
}

function hashSource(parts: Array<string | undefined | null>): string {
	const hash = createHash("sha256");

	for (const part of parts) {
		if (part) {
			hash.update(part);
		}

		hash.update("\n");
	}

	return hash.digest("hex");
}

function applyStaticDescriptions(
	rawDescriptions: string[],
	parsedTokens: ParsedToken[],
): void {
	parsedTokens.forEach((token, index) => {
		const staticDescription = getStaticTokenDescription(
			token,
			index,
			parsedTokens,
		);

		if (staticDescription) {
			rawDescriptions[index] = staticDescription;
		}
	});
}

function mergeDescriptions(
	rawDescriptions: string[],
	llmDescriptions: string[],
	parsedTokens: ParsedToken[],
): void {
	parsedTokens.forEach((token, index) => {
		const staticDescription = getStaticTokenDescription(
			token,
			index,
			parsedTokens,
		);

		if (!staticDescription) {
			rawDescriptions[index] =
				llmDescriptions[index] ?? rawDescriptions[index] ?? "";
		}
	});
}

function isLikelyFilePath(value: string): boolean {
	return (
		value.startsWith("/") ||
		value.startsWith("./") ||
		value.startsWith("../") ||
		value.startsWith("~/") ||
		/[\\/]/.test(value) ||
		/[^\s]+\.[A-Za-z0-9]{1,5}$/.test(value)
	);
}

function describeFilePath(value: string): string {
	if (value.startsWith("/")) {
		return `Absolute path argument (${value})`;
	}

	if (value.startsWith("./") || value.startsWith("../")) {
		return `Relative path argument (${value})`;
	}

	if (value.startsWith("~/")) {
		return `Home-relative path argument (${value})`;
	}

	return `File argument (${value})`;
}

function describeRedirectTarget(redirect: string, value: string): string {
	if (/^\d*>>?/.test(redirect) || redirect.includes(">")) {
		return `Output target for redirect (${value})`;
	}

	if (redirect.includes("<<")) {
		return `Here-document delimiter (${value})`;
	}

	if (redirect.includes("<")) {
		return `Input source for redirect (${value})`;
	}

	return `Redirect target (${value})`;
}

function isGlobPattern(value: string): boolean {
	return /[*?[]/.test(value);
}

function isNumericValue(value: string): boolean {
	return /^-?\d+(\.\d+)?$/.test(value);
}
