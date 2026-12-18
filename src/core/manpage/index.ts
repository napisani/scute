import { Effect, Schema, Stream } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import type { ParsedToken } from "../shells/common";
import {
	type ManPageSections,
	type ParsedManPageOption,
	parseManOptions,
	splitIntoSections,
	stripFormatting,
} from "./parser";
import { buildContextWithBm25 } from "./retrieval-bm25";

export type ManPage = ManPageSections & {
	command: string;
	parsedOptions?: ParsedManPageOption[];
	fullText: string;
};

const ManualName = Schema.String.check(Schema.isPattern(/^[\w.+][\w.+:-]*$/));

export const getManPage = Effect.fn("getManPage")(
	function* (command: string) {
		if (!Schema.is(ManualName)(command)) {
			return null;
		}

		const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

		const child = yield* spawner.spawn(
			ChildProcess.make("man", [command], {
				env: { PAGER: "cat", MANPAGER: "cat" },
				extendEnv: true,
				stderr: "ignore",
				forceKillAfter: "500 millis",
			}),
		);

		const text = yield* Stream.mkString(Stream.decodeText(child.stdout));
		const status = yield* child.exitCode;

		return status === 0 && text ? text : null;
	},
	Effect.scoped,
	Effect.timeout("3 seconds"),
	Effect.orElseSucceed(() => null),
);

export function extractManSections(command: string, fullText: string): ManPage {
	const cleaned = stripFormatting(fullText);
	const sections = splitIntoSections(cleaned);
	let parsedOptions: ParsedManPageOption[] = [];

	if (sections.description) {
		parsedOptions = parseManOptions(sections.description);
	}

	if (!parsedOptions.length) {
		parsedOptions = parseManOptions(cleaned);
	}

	return {
		command,
		fullText,
		parsedOptions: parsedOptions.length > 0 ? parsedOptions : undefined,
		...sections,
	};
}

export type { ParsedManPageOption } from "./parser";

export { parseManOptions, stripFormatting } from "./parser";

export function buildManPageContext(
	man: ManPage,
	parsedTokens: ParsedToken[],
	options?: { maxChars?: number; maxSnippets?: number },
): string {
	return buildContextWithBm25(man, parsedTokens, options);
}

export function manPageToContextString(man: ManPage): string {
	return `Man page information for \`${man.command}\`:\n${stripFormatting(man.fullText)}`;
}
