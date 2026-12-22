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
import { requestDescriptions, requestText } from "./provider";
import { alignDescriptions } from "./token-alignment";

export type { TokenDescriptionsResult } from "./token-alignment";

import type { ParsedToken } from "./shells/common";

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
