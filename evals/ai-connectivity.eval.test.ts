import { expect, it } from "bun:test";
import { Effect } from "effect";
import { explain } from "../src/core/llm";
import { runOllamaEval } from "../tests/utils/provider-env";

it(
	"connects to Ollama",
	() =>
		runOllamaEval(
			Effect.gen(function* () {
				expect(yield* explain("ls -la")).toBeTruthy();
			}),
		),
	30_000,
);
