export declare const PI_RUNTIME_PACKAGES: readonly string[];

export declare const REQUIRED_PI_OAUTH_MODULES: readonly string[];

export declare function stageRuntimePackageTree(
  targetNodeModulesDir: string,
  rootPackages: readonly string[],
  baseSearchDirs: readonly string[],
): void;

export declare function verifyStagedPiOAuthModules(nodeModulesDir: string): void;
