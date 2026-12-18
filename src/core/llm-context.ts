import { Cache, Context, Effect, Layer } from "effect";
import { ChildProcessSpawner } from "effect/process";
import {
	buildManPageContext,
	extractManSections,
	getManPage,
	type ManPage,
} from "./manpage";
import { buildParsedCommand, parseTokens } from "./shells";
import type { ParsedToken } from "./shells/common";

export class Manuals extends Context.Service<
	Manuals,
	{
		readonly lookup: (command: string) => Effect.Effect<ManPage | null>;
	}
>()("scute/core/Manuals") {
	static readonly layer = Layer.effect(
		this,
		Effect.gen(function* () {
			const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

			const cache = yield* Cache.make({
				capacity: 100,
				lookup: (command: string) =>
					getManPage(command).pipe(
						Effect.provideService(
							ChildProcessSpawner.ChildProcessSpawner,
							spawner,
						),
						Effect.map((text) =>
							text ? extractManSections(command, text) : null,
						),
					),
			});

			return Manuals.of({ lookup: (command) => Cache.get(cache, command) });
		}),
	);
}

export const lookupManuals = Effect.fn("lookupManuals")(function* (
	tokens: ParsedToken[],
) {
	const manuals = yield* Manuals;

	const names = new Set(
		tokens.flatMap((token) => (token.type === "command" ? [token.value] : [])),
	);

	const pages = yield* Effect.forEach(names, manuals.lookup);

	return pages.flatMap((page) => (page ? [page] : []));
});

export const buildCommandContext = Effect.fn("buildCommandContext")(function* (
	commandLine: string,
	options?: { maxChars?: number; maxSnippets?: number },
) {
	const parsedCommand = buildParsedCommand(commandLine);
	const parsedTokens = parseTokens(parsedCommand.tokens);
	const manPages = yield* lookupManuals(parsedTokens);

	const context = manPages
		.flatMap((page) => {
			const text = buildManPageContext(page, parsedTokens, options);

			return text ? [text] : [];
		})
		.join("\n\n");

	return { parsedCommand, parsedTokens, manPages, context };
});
