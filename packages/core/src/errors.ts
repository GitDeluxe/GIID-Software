/**
 * Typed error hierarchy for `@giid/lain-mnemo`.
 *
 * Every public-API failure mode is represented by a `MnemoErrorCode`. Consumers
 * should branch on `err.code` rather than parse `err.message`.
 *
 * @packageDocumentation
 */

/**
 * Stable, machine-readable identifiers for every error the SDK can raise.
 *
 * Adding a new code is a **MINOR** version bump (additive). Removing or
 * renaming one is a **MAJOR** version bump.
 */
export type MnemoErrorCode =
  /** The file does not exist, is not readable, or is not a SQLite database. */
  | 'INVALID_FILE'
  /** The file is a valid SQLite database but missing the `mnemo_meta` table. */
  | 'NOT_A_MNEMO_FILE'
  /** `mnemo_meta.lain_family` does not match this package's identifier. */
  | 'LAIN_FAMILY_MISMATCH'
  /** The file's `schema_version` is incompatible with this SDK. */
  | 'SCHEMA_MISMATCH'
  /** An embedding adapter is required but none was configured (or unreachable). */
  | 'EMBEDDINGS_UNAVAILABLE'
  /** Attempted to store an embedding whose dimension differs from `embedding_dim`. */
  | 'EMBEDDING_DIM_MISMATCH'
  /** Two facts conflict and no resolution strategy was provided. */
  | 'CONTRADICTION_UNRESOLVED'
  /** A required argument was missing, malformed, or out of range. */
  | 'INVALID_ARGUMENT'
  /** A SQL statement failed for a reason not covered by the codes above. */
  | 'SQL_ERROR'
  /** The runtime detected at startup is not supported by this build. */
  | 'UNSUPPORTED_RUNTIME'
  /** An internal invariant was violated — please file an issue. */
  | 'INTERNAL_ERROR';

/**
 * The single error class thrown by `@giid/lain-mnemo` and its clients.
 *
 * @example
 * ```ts
 * try {
 *   await MnemoDatabase.open('./greg.mnemo');
 * } catch (err) {
 *   if (err instanceof MnemoError && err.code === 'LAIN_FAMILY_MISMATCH') {
 *     console.error('That file belongs to a different Lain module.');
 *   } else {
 *     throw err;
 *   }
 * }
 * ```
 */
export class MnemoError extends Error {
  public override readonly name = 'MnemoError' as const;

  constructor(
    public readonly code: MnemoErrorCode,
    message: string,
    public override readonly cause?: unknown,
  ) {
    super(message);
    // Maintain proper prototype chain for `instanceof` across realms.
    Object.setPrototypeOf(this, new.target.prototype);
  }

  /**
   * Format the error as `MnemoError[CODE]: message`, useful for logs and
   * structured telemetry.
   */
  public override toString(): string {
    return `MnemoError[${this.code}]: ${this.message}`;
  }
}

/**
 * Type-guard helper — narrows `unknown` to `MnemoError` and optionally checks
 * the code.
 */
export function isMnemoError<C extends MnemoErrorCode = MnemoErrorCode>(
  value: unknown,
  code?: C,
): value is MnemoError & { code: C } {
  if (!(value instanceof MnemoError)) return false;
  return code === undefined ? true : value.code === code;
}
