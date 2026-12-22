import { describe, expect, it } from "bun:test";
import { BunServices } from "@effect/platform-bun";
import { Effect, FileSystem, Path, Redacted, Schema } from "effect";
import {
	getPromptConfig,
	getShellHistoryFilePath,
	getShellKeybindings,
	parseConfig,
	readConfigFile,
} from "../src/config";
import { ConfigSchema } from "../src/config/schema";
import { testHome, testSettings } from "./utils/settings";

const apiKeys = [
	{
		name: "openai",
		env: { OPENAI_API_KEY: "fixture-openai" },
		key: "fixture-openai",
	},
	{
		name: "anthropic",
		env: { ANTHROPIC_API_KEY: "fixture-anthropic" },
		key: "fixture-anthropic",
	},
	{
		name: "gemini",
		env: { GEMINI_API_KEY: "fixture-gemini" },
		key: "fixture-gemini",
	},
];

describe("config overlay", () => {
	it("uses defaults only for an absent optional configuration", () =>
		Effect.runPromise(
			Effect.gen(function* () {
				const home = yield* testHome;
				const fs = yield* FileSystem.FileSystem;
				const path = yield* Path.Path;
				const config = path.join(home, "config.yaml");

				expect((yield* readConfigFile(config, false)).viewMode).toBe(
					"horizontal",
				);
				yield* fs.symlink(path.join(home, "not-present.yaml"), config);
				const error = yield* Effect.flip(readConfigFile(config, false));

				expect(error.message).toContain("could not read file");
			}).pipe(Effect.scoped, Effect.provide(BunServices.layer)),
		));

	for (const { name, env, key } of apiKeys) {
		it(`loads ${name} credentials as redacted values`, () => {
			const { config } = testSettings({}, env);
			const provider = config.providers.find((item) => item.name === name);

			expect(provider?.apiKey && Redacted.value(provider.apiKey)).toBe(key);
			expect(provider?.baseUrl).toBeUndefined();
			expect(JSON.stringify(provider)).not.toContain(key);
		});
	}

	it("loads the Ollama endpoint without adding a key", () => {
		const provider = testSettings(
			{},
			{ OLLAMA_BASE_URL: "http://127.0.0.1:11434" },
		).config.providers[0];

		expect(provider).toEqual({
			name: "ollama",
			baseUrl: "http://127.0.0.1:11434",
		});
	});

	it("overlays only the credential field of an existing provider", () => {
		const settings = testSettings(
			{
				providers: [
					{
						name: "openai",
						apiKey: "fixture-yaml",
						baseUrl: "https://example.test",
					},
				],
			},
			{ OPENAI_API_KEY: "fixture-env" },
		);

		const provider = settings.config.providers[0];

		expect(settings.config.providers).toHaveLength(1);
		expect(provider?.apiKey && Redacted.value(provider.apiKey)).toBe(
			"fixture-env",
		);
		expect(provider?.baseUrl).toBe("https://example.test");
	});

	it("ignores blank credential overrides and prefers a present Google key", () => {
		const config: typeof ConfigSchema.Encoded = {
			providers: [
				{
					name: "openai",
					apiKey: "fixture-configured",
					baseUrl: "https://example.test",
				},
				{
					name: "gemini",
					apiKey: "fixture-local",
					baseUrl: "https://gemini.example.test",
				},
			],
		};

		for (
			const [google, expected] of [[" \t", "fixture-gemini"], [
				"fixture-google",
				"fixture-google",
			]]
		) {
			const providers = testSettings(config, {
				OPENAI_API_KEY: " \t",
				GOOGLE_API_KEY: google,
				GEMINI_API_KEY: "fixture-gemini",
			}).config.providers;

			expect(
				providers.map((
					provider,
				) => [
					provider.apiKey && Redacted.value(provider.apiKey),
					provider.baseUrl,
				]),
			).toEqual([
				["fixture-configured", "https://example.test"],
				[expected, "https://gemini.example.test"],
			]);
		}
	});

	it("preserves an Ollama entry without a base URL and updates it when supplied", () => {
		const config: typeof ConfigSchema.Encoded = {
			providers: [{ name: "ollama" }],
		};

		expect(testSettings(config).config.providers).toEqual([{ name: "ollama" }]);
		expect(
			testSettings(config, { OLLAMA_BASE_URL: "http://localhost:8123" }).config
				.providers,
		).toEqual([{ name: "ollama", baseUrl: "http://localhost:8123" }]);
	});

	it("applies overrides in prompt → YAML default → env default order", () => {
		const settings = testSettings(
			{
				promptDefaults: { model: "yaml" },
				prompts: { explain: { model: "prompt" } },
			},
			{
				SCUTE_DEFAULT_PROVIDER: "gemini",
				SCUTE_DEFAULT_MODEL: "env",
			},
		);

		expect(getPromptConfig(settings, "explain")).toMatchObject({
			model: "prompt",
			provider: "gemini",
		});
		expect(getPromptConfig(settings, "suggest").model).toBe("yaml");
		expect(
			getPromptConfig(
				testSettings({}, { SCUTE_DEFAULT_MODEL: "env" }),
				"suggest",
			).model,
		).toBe("env");
	});

	it("distinguishes omitted, null and disabled bindings across decode and encode", () => {
		const decode = Schema.decodeUnknownSync(ConfigSchema);

		const config = decode({
			shellKeybindings: { build: [] },
			theme: { ignored: true },
		});

		expect(getShellKeybindings(config).build).toEqual([]);
		expect(getShellKeybindings(decode({})).build).toEqual(["Ctrl+E"]);
		expect(config.theme).not.toHaveProperty("ignored");
		expect(Schema.encodeSync(ConfigSchema)(config).shellKeybindings).toEqual({
			build: [],
		});
		expect(() => decode({ shellKeybindings: { build: null } })).toThrow();
		expect(() => decode({ shellKeybindings: { build: "" } })).toThrow();
	});

	it("does not quote invalid YAML or supplied values in diagnostics", () =>
		Effect.runPromise(
			Effect.gen(function* () {
				const result = yield* Effect.flip(
					parseConfig("secret: fixture-private\nviewMode: [", "fixture.yaml"),
				);

				expect(result.message).toBe(
					"Error loading config from fixture.yaml: invalid configuration",
				);
			}),
		));

	it("prefers the shell integration environment over SHELL", () => {
		const settings = testSettings(
			{},
			{ SCUTE_SHELL: "bash", SHELL: "/bin/zsh", HOME: "/fixture" },
		);

		expect(settings.shell).toBe("bash");
		expect(getShellHistoryFilePath(settings)).toBe("/fixture/.bash_history");
	});
});
