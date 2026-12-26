const REQUIRED_COMMANDS = ["systemctl", "unzip"] as const;

type Environment = Readonly<Record<string, string | undefined>>;

export function hasCommand(
  command: string,
  environment: Environment = process.env,
): boolean {
  return Bun.which(command, { PATH: environment.PATH ?? "" }) !== null;
}

/** Omarchy 4 and later draw their bar with omarchy-shell. */
export function isOmarchySession(
  environment: Environment = process.env,
): boolean {
  return (
    !environment.XDG_CURRENT_DESKTOP?.includes("KDE") &&
    hasCommand("omarchy-shell", environment)
  );
}

export interface EnvironmentCheck {
  readonly name: string;
  readonly passed: boolean;
  readonly detail: string;
}

export function checkEnvironment(
  environment: Environment = process.env,
): readonly EnvironmentCheck[] {
  const omarchy = isOmarchySession(environment);
  const commands = omarchy
    ? REQUIRED_COMMANDS
    : (["kpackagetool6", ...REQUIRED_COMMANDS] as const);
  const checks: EnvironmentCheck[] = commands.map((command) => {
    const available = hasCommand(command, environment);
    return {
      name: command,
      passed: available,
      detail: available ? "available" : "not found",
    };
  });
  checks.push({
    name: "Linux",
    passed: process.platform === "linux",
    detail: process.platform,
  });
  checks.push({
    name: "Plasma or Omarchy session",
    passed:
      omarchy || Boolean(environment.XDG_CURRENT_DESKTOP?.includes("KDE")),
    detail: environment.XDG_CURRENT_DESKTOP ?? "not detected",
  });
  return checks;
}

export function assertSupportedEnvironment(): void {
  const failures = checkEnvironment().filter((check) => !check.passed);
  if (failures.length > 0) {
    throw new Error(
      `Unsupported installation environment: ${failures.map((check) => check.name).join(", ")}.`,
    );
  }
}

if (import.meta.main) {
  const checks = checkEnvironment();
  for (const check of checks) {
    console.info(
      `${check.passed ? "PASS" : "FAIL"} ${check.name}: ${check.detail}`,
    );
  }
  if (checks.some((check) => !check.passed)) process.exitCode = 1;
}
