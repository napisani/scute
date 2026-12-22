import { buildParsedCommand } from "../src/core/shells/index.ts";
import { applyTokenDelete, applyTokenEdit } from "../src/pages/commandEdit.ts";

type Index = 0 | 1 | 2;

type Replacement = "" | "'two words'" | "x y";

let index: Index = 0;
let replacement: Replacement = "";
let toEnd = false;

export function select(token: Index, next: Replacement, deleteToEnd: boolean) {
	index = token;
	replacement = next;
	toEnd = deleteToEnd;
}

export function editsKeepUntouchedTokensAndAccountForTheReplacements(): boolean {
	const base = buildParsedCommand("echo old tail");
	const result = applyTokenEdit(base, index, replacement);

	const single = replacement ? [replacement] : [];
	const inserted = replacement === "x y" ? ["x", "y"] : single;

	const expected = [
		...base.tokens.slice(0, index),
		...inserted,
		...base.tokens.slice(index + 1),
	];

	return result.removedCount === 1 && result.startIndex === index &&
		result.insertedCount === inserted.length &&
		result.command.tokens.join("\n") === expected.join("\n");
}

export function deletingToEndKeepsOnlyThePrefix(): boolean {
	const base = buildParsedCommand("echo old tail");
	const result = applyTokenDelete(base, index, toEnd);

	const expected = toEnd
		? base.tokens.slice(0, index)
		: base.tokens.filter((_, i) => i !== index);

	return result.tokens.join("\n") === expected.join("\n");
}
