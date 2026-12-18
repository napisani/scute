import { expect, it } from "bun:test";
import { Clock, Console, Effect } from "effect";
import { buildParsedCommand } from "../src/core/shells";
import { describeTokens } from "../src/core/token-descriptions";
import { runOllamaEval } from "../tests/utils/provider-env";

const cases = [
	{ name: "simple", command: "ls -la /tmp" },
	{ name: "pipes-redirects", command: "cat file | grep foo > out.txt" },
	{ name: "env-vars", command: "FOO=bar BAR=baz env | grep FOO" },
	{ name: "no-man", command: "nonexistentcmd --flag value" },
];

for (const { name, command } of cases) {
	it(
		`describes ${name}`,
		() =>
			runOllamaEval(
				Effect.gen(function* () {
					const parsed = buildParsedCommand(command);
					const started = yield* Clock.currentTimeMillis;
					const { descriptions, diagnostics } = yield* describeTokens(parsed);
					const finished = yield* Clock.currentTimeMillis;

					const placeholders = descriptions.filter(
						(value) => value === "(no description available)",
					).length;

					expect(descriptions).toHaveLength(parsed.tokens.length);
					expect(placeholders).toBeLessThanOrEqual(
						Math.ceil(parsed.tokens.length * 0.2),
					);
					expect(diagnostics?.llmAttempted).toBe(true);
					yield* Console.log(
						`[descriptions-baseline] case=${name} tokens=${parsed.tokens.length} placeholders=${placeholders} durationMs=${finished - started} diagnostics=${JSON.stringify(diagnostics)}`,
					);
				}),
			),
		120_000,
	);
}
