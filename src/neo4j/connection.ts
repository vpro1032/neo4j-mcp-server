import neo4j, { Driver, Result } from 'neo4j-driver';
import { validateIdentifier } from '../utils/validation.js';

export interface Neo4jConfig {
  uri: string;
  user: string;
  password: string;
  database?: string;
}

export interface GraphSchema {
  nodeLabels: Array<{
    name: string;
    properties: string[];
    count: number;
  }>;
  relationshipTypes: Array<{
    type: string;
    properties: string[];
    count: number;
  }>;
  constraints: string[];
  indexes: string[];
}

export class Neo4jConnection {
  private driver: Driver | null = null;
  private config: Neo4jConfig;

  constructor(config: Neo4jConfig) {
    this.config = config;
  }

  async connect(): Promise<void> {
    try {
      this.driver = neo4j.driver(
        this.config.uri,
        neo4j.auth.basic(this.config.user, this.config.password),
        {
          maxConnectionLifetime: 3 * 60 * 60 * 1000, // 3 hours
          maxConnectionPoolSize: 50,
          connectionAcquisitionTimeout: 2 * 60 * 1000, // 2 minutes
        }
      );

      // Verify connectivity
      await this.driver.getServerInfo();
      console.error('[Neo4j] Connected successfully');
    } catch (error) {
      throw new Error(`Failed to connect to Neo4j: ${error}`);
    }
  }

  async close(): Promise<void> {
    if (this.driver) {
      await this.driver.close();
      this.driver = null;
      console.error('[Neo4j] Connection closed');
    }
  }

  async query(
    cypher: string,
    parameters: Record<string, any> = {},
    database?: string
  ): Promise<Result> {
    if (!this.driver) {
      throw new Error('Neo4j driver not initialized');
    }

    const session = this.driver.session({
      database: database || this.config.database || 'neo4j',
    });

    try {
      const result = await session.executeRead(tx => tx.run(cypher, parameters));
      return result;
    } finally {
      await session.close();
    }
  }

  async writeQuery(
    cypher: string,
    parameters: Record<string, any> = {},
    database?: string
  ): Promise<Result> {
    if (!this.driver) {
      throw new Error('Neo4j driver not initialized');
    }

    const session = this.driver.session({
      database: database || this.config.database || 'neo4j',
    });

    try {
      const result = await session.executeWrite(tx => tx.run(cypher, parameters));
      return result;
    } finally {
      await session.close();
    }
  }

  async getSchema(): Promise<GraphSchema> {
    const nodeLabelsQuery = `
      CALL db.labels() YIELD label
      CALL apoc.cypher.run('MATCH (n:' + label + ') RETURN count(n) as count', {}) YIELD value
      RETURN label, value.count as count
      ORDER BY label
    `;

    const relationshipTypesQuery = `
      CALL db.relationshipTypes() YIELD relationshipType
      CALL apoc.cypher.run('MATCH ()-[r:' + relationshipType + ']->() RETURN count(r) as count', {}) YIELD value
      RETURN relationshipType, value.count as count
      ORDER BY relationshipType
    `;

    const constraintsQuery = `
      CALL db.constraints() YIELD description
      RETURN description
    `;

    const indexesQuery = `
      CALL db.indexes() YIELD name, type, state, properties
      RETURN name, type, state, properties
    `;

    try {
      // Get node labels with counts
      const nodeLabelsResult = await this.query(nodeLabelsQuery);
      const nodeLabels = nodeLabelsResult.records.map((record) => ({
        name: record.get('label'),
        properties: [] as string[], // Will be populated separately
        count: record.get('count').toNumber(),
      }));

      // Get properties for each label
      for (const label of nodeLabels) {
        // Validate label name before using in dynamic query
        try {
          validateIdentifier(label.name, 'label');
        } catch (error) {
          console.warn(`[Neo4j] Skipping invalid label: ${error}`);
          continue;
        }

        const propsQuery = `
          MATCH (n:${label.name})
          WITH keys(n) as keys
          UNWIND keys as key
          RETURN DISTINCT key
          ORDER BY key
        `;
        try {
          const propsResult = await this.query(propsQuery);
          label.properties = propsResult.records.map((r) => r.get('key'));
        } catch {
          // If query fails, continue without properties
        }
      }

      // Get relationship types with counts
      const relTypesResult = await this.query(relationshipTypesQuery);
      const relationshipTypes = relTypesResult.records.map((record) => ({
        type: record.get('relationshipType'),
        properties: [] as string[], // Will be populated separately
        count: record.get('count').toNumber(),
      }));

      // Get properties for each relationship type
      for (const relType of relationshipTypes) {
        // Validate relationship type before using in dynamic query
        try {
          validateIdentifier(relType.type, 'relationship type');
        } catch (error) {
          console.warn(`[Neo4j] Skipping invalid relationship type: ${error}`);
          continue;
        }

        const propsQuery = `
          MATCH ()-[r:${relType.type}]-()
          WITH keys(r) as keys
          UNWIND keys as key
          RETURN DISTINCT key
          ORDER BY key
        `;
        try {
          const propsResult = await this.query(propsQuery);
          relType.properties = propsResult.records.map((r) => r.get('key'));
        } catch {
          // If query fails, continue without properties
        }
      }

      // Get constraints
      let constraints: string[] = [];
      try {
        const constraintsResult = await this.query(constraintsQuery);
        constraints = constraintsResult.records.map((r) => r.get('description'));
      } catch {
        // If APOC is not available, try alternative query
        try {
          const altConstraintsQuery = `SHOW CONSTRAINTS`;
          const altResult = await this.query(altConstraintsQuery);
          constraints = altResult.records.map((r) => JSON.stringify(r.toObject()));
        } catch {
          // No constraints available
        }
      }

      // Get indexes
      let indexes: string[] = [];
      try {
        const indexesResult = await this.query(indexesQuery);
        indexes = indexesResult.records.map((r) => JSON.stringify(r.toObject()));
      } catch {
        // If APOC is not available, try alternative query
        try {
          const altIndexesQuery = `SHOW INDEXES`;
          const altResult = await this.query(altIndexesQuery);
          indexes = altResult.records.map((r) => JSON.stringify(r.toObject()));
        } catch {
          // No indexes available
        }
      }

      return {
        nodeLabels,
        relationshipTypes,
        constraints,
        indexes,
      };
    } catch (error) {
      // Fallback to simpler schema discovery if APOC is not available
      return this.getSimpleSchema();
    }
  }

  private async getSimpleSchema(): Promise<GraphSchema> {
    const nodeLabelsQuery = `CALL db.labels() YIELD label RETURN label ORDER BY label`;
    const relTypesQuery = `CALL db.relationshipTypes() YIELD relationshipType RETURN relationshipType ORDER BY relationshipType`;

    const nodeLabelsResult = await this.query(nodeLabelsQuery);
    const relTypesResult = await this.query(relTypesQuery);

    const nodeLabels = nodeLabelsResult.records.map((record) => ({
      name: record.get('label'),
      properties: [],
      count: 0,
    }));

    const relationshipTypes = relTypesResult.records.map((record) => ({
      type: record.get('relationshipType'),
      properties: [],
      count: 0,
    }));

    return {
      nodeLabels,
      relationshipTypes,
      constraints: [],
      indexes: [],
    };
  }

  async healthCheck(): Promise<boolean> {
    try {
      if (!this.driver) {
        return false;
      }
      await this.driver.getServerInfo();
      return true;
    } catch {
      return false;
    }
  }
}

