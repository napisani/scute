import { expect, it } from "bun:test";
import { Clock, Console, Effect } from "effect";
import { suggest } from "../src/core/llm";
import { runOllamaEval } from "../tests/utils/provider-env";

const cases = [
	{ name: "list-directory", input: "ls -" },
	{ name: "grep-comment", input: "grep TODO # find TODO comments" },
	{ name: "git-checkout", input: "git che" },
];

for (const { name, input } of cases) {
	it(
		`suggests ${name}`,
		() =>
			runOllamaEval(
				Effect.gen(function* () {
					const started = yield* Clock.currentTimeMillis;
					const response = yield* suggest(input);
					const finished = yield* Clock.currentTimeMillis;
					const output = response?.trim() ?? "";
					const prefix = input.trim().split("#")[0]?.trimEnd() ?? "";

					expect(output.length).toBeGreaterThan(prefix.length);
					expect(output.length).toBeLessThanOrEqual(4096);
					expect(output.toLowerCase()).toContain(prefix.toLowerCase());
					yield* Console.log(
						`[suggest-baseline] case=${name} length=${output.length} durationMs=${finished - started}`,
					);
				}),
			),
		120_000,
	);
}
