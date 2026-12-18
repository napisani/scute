import { rebuildParsedCommandFromTokens, tokenizeInput } from "../core/shells";
import type { ParsedCommand } from "../core/shells/common";

export interface ApplyTokenEditResult {
	command: ParsedCommand;
	startIndex: number;
	removedCount: number;
	insertedCount: number;
}

export function applyTokenEdit(
	prev: ParsedCommand,
	tokenIndex: number,
	newValue: string,
): ApplyTokenEditResult {
	const editedTokens = tokenizeInput(newValue);

	const splicedTokens = [
		...prev.tokens.slice(0, tokenIndex),
		...editedTokens,
		...prev.tokens.slice(tokenIndex + 1),
	];

	return {
		command: rebuildParsedCommandFromTokens(splicedTokens),
		startIndex: tokenIndex,
		removedCount: 1,
		insertedCount: editedTokens.length,
	};
}

export function applyTokenDelete(
	prev: ParsedCommand,
	tokenIndex: number,
	deleteToEnd: boolean,
): ParsedCommand {
	const boundedIndex = Math.max(
		0,
		Math.min(prev.tokens.length - 1, tokenIndex),
	);

	const splicedTokens = deleteToEnd
		? [...prev.tokens.slice(0, boundedIndex)]
		: [
				...prev.tokens.slice(0, boundedIndex),
				...prev.tokens.slice(boundedIndex + 1),
			];

	return rebuildParsedCommandFromTokens(splicedTokens);
}
