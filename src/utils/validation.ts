/**
 * Validation utilities for Neo4j identifiers and Cypher queries
 */

// Neo4j identifier rules: must start with letter or underscore,
// followed by letters, digits, or underscores
const VALID_IDENTIFIER_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
const MAX_IDENTIFIER_LENGTH = 200;

/**
 * Validates a Neo4j identifier (label, property, relationship type, constraint name, index name)
 * @param identifier The identifier to validate
 * @param type The type of identifier (for error messages)
 * @throws Error if identifier is invalid
 */
export function validateIdentifier(identifier: string, type: string = 'identifier'): void {
  if (!identifier || typeof identifier !== 'string') {
    throw new Error(`Invalid ${type}: must be a non-empty string`);
  }

  if (identifier.length > MAX_IDENTIFIER_LENGTH) {
    throw new Error(`Invalid ${type}: exceeds maximum length of ${MAX_IDENTIFIER_LENGTH} characters`);
  }

  if (!VALID_IDENTIFIER_REGEX.test(identifier)) {
    throw new Error(
      `Invalid ${type}: "${identifier}". Must start with a letter or underscore, ` +
      `followed by letters, digits, or underscores (matching [a-zA-Z_][a-zA-Z0-9_]*)`
    );
  }

  // Additional security: prevent suspicious patterns
  const upperIdentifier = identifier.toUpperCase();
  const suspiciousPatterns = [
    'DROP', 'DELETE', 'DETACH', 'REMOVE', 'CREATE', 'MERGE',
    'MATCH', 'RETURN', 'WHERE', 'SET', 'WITH', 'UNWIND',
    'CALL', 'SHOW', 'USE', 'SYSTEM', '--', '/*', '*/'
  ];

  for (const pattern of suspiciousPatterns) {
    if (upperIdentifier.includes(pattern)) {
      throw new Error(
        `Invalid ${type}: "${identifier}" contains suspicious pattern "${pattern}"`
      );
    }
  }
}

/**
 * Validates multiple identifiers at once
 * @param identifiers Array of identifiers to validate
 * @param type The type of identifiers (for error messages)
 */
export function validateIdentifiers(identifiers: string[], type: string = 'identifier'): void {
  for (const identifier of identifiers) {
    validateIdentifier(identifier, type);
  }
}

/**
 * Validates a Cypher query for security concerns
 * @param cypher The Cypher query to validate
 * @param tier The license tier (affects allowed operations)
 */
export function validateQuery(cypher: string, tier: 'community' | 'professional' | 'enterprise'): void {
  if (!cypher || typeof cypher !== 'string') {
    throw new Error('Query must be a non-empty string');
  }

  const upperCypher = cypher.toUpperCase().trim();

  // Tier-based operation restrictions
  const restrictedOps: Record<string, string[]> = {
    community: [
      'DELETE',
      'DETACH DELETE',
      'DROP',
      'REMOVE',
      'CREATE CONSTRAINT',
      'DROP CONSTRAINT',
      'CREATE INDEX',
      'DROP INDEX',
      'SET',
      'CREATE',
      'MERGE'
    ],
    professional: [
      'DROP DATABASE',
      'CREATE DATABASE',
      'DETACH DELETE',
      'DROP CONSTRAINT',
      'DROP INDEX'
    ],
    enterprise: [] // No restrictions
  };

  const blocked = restrictedOps[tier] || restrictedOps.community;

  for (const op of blocked) {
    if (upperCypher.includes(op)) {
      throw new Error(
        `Operation "${op}" is not allowed in ${tier} tier. ` +
        `Please upgrade your license to access this feature.`
      );
    }
  }

  // Enforce LIMIT clause on MATCH queries (prevent accidental full scans)
  if (upperCypher.includes('MATCH') && !upperCypher.includes('LIMIT')) {
    throw new Error(
      'MATCH queries must include a LIMIT clause to prevent accidental full database scans. ' +
      'Add "LIMIT <number>" to your query.'
    );
  }

  // Prevent database switching in non-enterprise tiers
  if (upperCypher.includes('USE ') && tier !== 'enterprise') {
    throw new Error('Database switching (USE) requires an enterprise license');
  }

  // Prevent system database access in non-enterprise tiers
  if (upperCypher.includes('SYSTEM') && tier !== 'enterprise') {
    throw new Error('System database access requires an enterprise license');
  }

  // Prevent multiple statements (basic SQL injection prevention)
  if (cypher.split(';').length > 2) {
    throw new Error('Multiple statements in a single query are not allowed');
  }

  // Check for comment-based injection attempts
  if (cypher.includes('--') || cypher.includes('/*') || cypher.includes('*/')) {
    throw new Error('Comments are not allowed in queries for security reasons');
  }
}

/**
 * Sanitizes a string for safe inclusion in error messages
 * @param str The string to sanitize
 * @param maxLength Maximum length before truncation
 */
export function sanitizeForLog(str: string, maxLength: number = 100): string {
  if (!str) return '';
  const sanitized = str.replace(/[\r\n\t]/g, ' ').substring(0, maxLength);
  return sanitized.length < str.length ? sanitized + '...' : sanitized;
}
