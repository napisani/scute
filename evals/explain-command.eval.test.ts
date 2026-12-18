import { expect, it } from "bun:test";
import { Clock, Console, Effect } from "effect";
import { explain } from "../src/core/llm";
import { runOllamaEval } from "../tests/utils/provider-env";

const cases = [
	{ name: "simple", command: "ls -la /tmp" },
	{ name: "pipeline", command: "cat access.log | grep 404" },
	{ name: "env", command: "FOO=bar env | grep FOO" },
];

for (const { name, command } of cases) {
	it(
		`explains ${name}`,
		() =>
			runOllamaEval(
				Effect.gen(function* () {
					const started = yield* Clock.currentTimeMillis;
					const response = yield* explain(command);
					const finished = yield* Clock.currentTimeMillis;
					const text = response?.trim() ?? "";
					const first = command.split(/\s+/)[0] ?? "";

					expect(text.length).toBeGreaterThan(10);
					expect(text.length).toBeLessThanOrEqual(3000);
					expect(text.split(/\r?\n/).length).toBeLessThanOrEqual(100);
					expect(text.toLowerCase()).toContain(first.toLowerCase());
					yield* Console.log(
						`[explain-baseline] case=${name} length=${text.length} durationMs=${finished - started}`,
					);
				}),
			),
		120_000,
	);
}
