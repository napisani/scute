import { Effect } from "effect";
import { Settings } from "../config";
import { sanitizeCommandOutput } from "./command-output";
import { buildCommandContext } from "./llm-context";
import { buildManPageContext, type ManPage } from "./manpage";
import {
	getDescribeTokensPrompt,
	getExplainSystemPrompt,
	getGenerateSystemPrompt,
	getSuggestSystemPrompt,
} from "./prompts";
import {
	requestDescriptions,
	requestText,
	type TokenDescriptions,
} from "./provider";
import type { ParsedToken } from "./shells/common";

export type TokenDescriptionsResult = {
	descriptions: string[];
	receivedLength: number;
	repaired: boolean;
	missingIndices: number[];
	extraIndices: number[];
	duplicateIndices: number[];
};

function indexedTokens(tokens: ParsedToken[]) {
	return tokens.map((token, index) => ({
		index,
		type: token.type,
		value: token.value,
	}));
}

export const suggest = Effect.fn("suggest")(function* (commandLine: string) {
	const { parsedTokens, context } = yield* buildCommandContext(commandLine, {
		maxChars: 1_200,
		maxSnippets: 5,
	});

	const user = JSON.stringify(
		{ input: commandLine, tokens: indexedTokens(parsedTokens), context },
		null,
		2,
	);

	const response = yield* requestText(
		"suggest",
		user,
		getSuggestSystemPrompt((yield* Settings).shell),
	);

	return sanitizeCommandOutput(response);
});

export const explain = Effect.fn("explain")(function* (commandLine: string) {
	if (!commandLine.trim()) {
		return "No command to explain.";
	}

	const { parsedTokens, context } = yield* buildCommandContext(commandLine, {
		maxChars: 1_500,
		maxSnippets: 6,
	});

	const user = JSON.stringify(
		{ command: commandLine, tokens: indexedTokens(parsedTokens), context },
		null,
		2,
	);

	const response = yield* requestText(
		"explain",
		user,
		getExplainSystemPrompt((yield* Settings).shell),
	);

	const explanation = normalizeSingleSentence(response);

	return explanation || response.trim() || null;
});

export const generateCommand = Effect.fn("generateCommand")(function* (
	prompt: string,
) {
	const trimmed = prompt.trim();

	if (!trimmed) {
		return null;
	}

	const response = yield* requestText(
		"generate",
		trimmed,
		getGenerateSystemPrompt((yield* Settings).shell),
	);

	return sanitizeCommandOutput(response);
});

export const fetchTokenDescriptionsFromLlm = Effect.fn(
	"fetchTokenDescriptionsFromLlm",
)(function* (parsedTokens: ParsedToken[], manPages: ManPage[]) {
	const system = getDescribeTokensPrompt({
		shell: (yield* Settings).shell,
		responseStructure:
			'{"descriptions": [{"index": number, "description": string}]}',
	});

	const context = manPages
		.map((page) => buildManPageContext(page, parsedTokens))
		.join("\n\n");

	const user = JSON.stringify(
		{
			expectedTokenCount: parsedTokens.length,
			parsedTokens: indexedTokens(parsedTokens),
			context,
		},
		null,
		2,
	);

	const response = yield* requestDescriptions(user, system);

	return alignDescriptions(response.descriptions, parsedTokens.length);
});

function alignDescriptions(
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

function extractFirstLine(text: string): string {
	return (
		text
			.split(/\r?\n/)
			.map((line) => line.trim())
			.find((line) => line.length > 0) ?? ""
	);
}

function normalizeSingleSentence(text: string): string {
	const sentence = extractFirstLine(text);

	return sentence.replace(/\s+/g, " ").trim();
}
