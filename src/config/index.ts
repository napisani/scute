import { homedir } from "node:os";
import { parse as parseDotenv } from "dotenv";
import {
	Context,
	Effect,
	FileSystem,
	Path,
	Predicate,
	Redacted,
	Schema,
} from "effect";
import yaml from "js-yaml";
import { DEFAULT_MODEL, DEFAULT_PROVIDER } from "../core/constants";
import { Environment } from "../core/environment";
import { supportedShells } from "../core/shells/common";
import {
	type Config,
	ConfigSchema,
	defaultShellBuildKeys,
	type PromptName,
	type ProviderConfig,
	ProviderName,
} from "./schema";

class ConfigLoadError extends Schema.TaggedError<ConfigLoadError>()(
	"ConfigLoadError",
	{
		message: Schema.String,
	},
) {}

export function resolveSettings(
	config: Config,
	environment: Environment,
	home: string,
) {
	const providers = [...config.providers];
	const overrides: ProviderConfig[] = [];

	if (
		environment.OPENAI_API_KEY &&
		Redacted.value(environment.OPENAI_API_KEY)
	) {
		overrides.push({ name: "openai", apiKey: environment.OPENAI_API_KEY });
	}

	if (
		environment.ANTHROPIC_API_KEY &&
		Redacted.value(environment.ANTHROPIC_API_KEY)
	) {
		overrides.push({
			name: "anthropic",
			apiKey: environment.ANTHROPIC_API_KEY,
		});
	}

	const googleKey =
		presentKey(environment.GOOGLE_API_KEY) ??
		presentKey(environment.GEMINI_API_KEY);

	if (googleKey) {
		overrides.push({ name: "gemini", apiKey: googleKey });
	}

	if (environment.OLLAMA_BASE_URL) {
		overrides.push({ name: "ollama", baseUrl: environment.OLLAMA_BASE_URL });
	}

	for (const override of overrides) {
		const index = providers.findIndex(
			(provider) => provider.name === override.name,
		);

		if (index < 0) {
			providers.push(override);
		} else {
			providers[index] = { ...providers[index], ...override };
		}
	}

	const name = (environment.SCUTE_SHELL ?? environment.SHELL)
		?.split("/")
		.at(-1);

	const shell = supportedShells.find((candidate) => candidate === name);
	const debugFlag = environment.SCUTE_DEBUG?.toLowerCase();

	const promptDefaults = {
		...config.promptDefaults,
		provider:
			config.promptDefaults.provider ??
			(Schema.is(ProviderName)(environment.SCUTE_DEFAULT_PROVIDER)
				? environment.SCUTE_DEFAULT_PROVIDER
				: DEFAULT_PROVIDER),
		model:
			config.promptDefaults.model ??
			environment.SCUTE_DEFAULT_MODEL ??
			DEFAULT_MODEL,
	};

	return {
		config: { ...config, providers, promptDefaults },
		environment,
		home,
		shell,
		debug: debugFlag === "1" || debugFlag === "true",
	};
}

function presentKey(value: Redacted.Redacted<string> | undefined) {
	return value && Redacted.value(value) ? value : undefined;
}

export class Settings extends Context.Service<
	Settings,
	ReturnType<typeof resolveSettings>
>()("scute/config/Settings") {}

export const parseConfig = Effect.fn("parseConfig")(function* (
	contents: string,
	file: string,
) {
	const invalid = new ConfigLoadError({
		message: `Error loading config from ${file}: invalid configuration`,
	});

	const data = yield* Effect.try({
		try: () => yaml.load(contents),
		catch: () => invalid,
	});

	return yield* Schema.decodeUnknownEffect(ConfigSchema)(data).pipe(
		Effect.mapError(() => invalid),
	);
});

export const loadSettings = Effect.fn("loadSettings")(function* (
	explicitPath?: string,
) {
	const fs = yield* FileSystem.FileSystem;
	const path = yield* Path.Path;

	const host = yield* Effect.sync(() => ({
		env: process.env,
		home: homedir(),
	}));

	const dotEnv = yield* fs.readFileString(".env").pipe(
		Effect.map(parseDotenv),
		Effect.orElseSucceed(() => ({})),
	);

	const env = yield* Schema.decodeUnknownEffect(Environment)({
		...dotEnv,
		...host.env,
	}).pipe(
		Effect.mapError(
			() => new ConfigLoadError({ message: "Invalid Scute environment" }),
		),
	);

	const file = explicitPath
		? path.resolve(explicitPath)
		: path.join(host.home, ".config", "scute", "config.yaml");

	const config = yield* readConfigFile(file, Boolean(explicitPath));

	return resolveSettings(config, env, host.home);
});

export const readConfigFile = Effect.fn("readConfigFile")(function* (
	file: string,
	required: boolean,
) {
	const fs = yield* FileSystem.FileSystem;

	// A dangling config link differs from an absent default config.
	const exists = yield* fs.lstat(file).pipe(
		Effect.as(true),
		Effect.catch((error) =>
			Predicate.isTagged(error.reason, "NotFound")
				? Effect.succeed(false)
				: Effect.fail(error),
		),
	);

	if (!required && !exists) {
		return yield* Schema.decodeUnknownEffect(ConfigSchema)({});
	}

	const contents = yield* fs.readFileString(file).pipe(
		Effect.mapError(
			() =>
				new ConfigLoadError({
					message: exists
						? `Error loading config from ${file}: could not read file`
						: `Config file not found: ${file}`,
				}),
		),
	);

	return yield* parseConfig(contents, file);
});

export function getPromptConfig(
	settings: Settings["Service"],
	name: PromptName,
) {
	return {
		...settings.config.promptDefaults,
		...settings.config.prompts[name],
	};
}

export function getShellKeybindings(config: Config) {
	const value = config.shellKeybindings.build;

	return {
		build: Predicate.isString(value)
			? [value]
			: (value ?? defaultShellBuildKeys),
	};
}

export function getShellHistoryFilePath(settings: Settings["Service"]) {
	if (!settings.shell) {
		return undefined;
	}

	return (
		settings.environment.HISTFILE ||
		(settings.environment.HOME
			? `${settings.environment.HOME}/.${settings.shell}_history`
			: undefined)
	);
}
