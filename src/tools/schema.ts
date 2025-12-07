import {
  TextContent,
  CallToolResult,
} from '@modelcontextprotocol/sdk/types.js';
import { Neo4jConnection } from '../neo4j/connection.js';
import { validateIdentifier } from '../utils/validation.js';

export function getSchemaTools() {
  return [
    {
      name: 'neo4j.get_schema',
      description: 'Get the schema of the Neo4j database (node labels, relationship types, constraints, indexes)',
      inputSchema: {
        type: 'object',
        properties: {},
      },
    },
    {
      name: 'neo4j.create_constraint',
      description: 'Create a constraint on a node label',
      inputSchema: {
        type: 'object',
        properties: {
          label: {
            type: 'string',
            description: 'Node label',
          },
          property: {
            type: 'string',
            description: 'Property name',
          },
          type: {
            type: 'string',
            enum: ['UNIQUE', 'EXISTS', 'NODE_KEY'],
            description: 'Constraint type',
            default: 'UNIQUE',
          },
        },
        required: ['label', 'property'],
      },
    },
    {
      name: 'neo4j.create_index',
      description: 'Create an index on a node label',
      inputSchema: {
        type: 'object',
        properties: {
          label: {
            type: 'string',
            description: 'Node label',
          },
          property: {
            type: 'string',
            description: 'Property name',
          },
          type: {
            type: 'string',
            enum: ['BTREE', 'TEXT', 'RANGE', 'POINT'],
            description: 'Index type',
            default: 'BTREE',
          },
        },
        required: ['label', 'property'],
      },
    },
  ];
}

export async function handleSchemaTool(
  toolName: string,
  args: any,
  neo4j: Neo4jConnection
): Promise<CallToolResult> {
  if (toolName === 'neo4j.get_schema') {
    try {
      const schema = await neo4j.getSchema();

      const formatted = formatSchema(schema);

      return {
        content: [
          {
            type: 'text',
            text: formatted,
          } as TextContent,
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: 'text',
            text: `Failed to get schema: ${error.message}`,
          } as TextContent,
        ],
        isError: true,
      };
    }
  }

  if (toolName === 'neo4j.create_constraint') {
    try {
      const params = args as {
          label: string;
          property: string;
          type?: 'UNIQUE' | 'EXISTS' | 'NODE_KEY';
        };

      // Validate identifiers before using in Cypher
      validateIdentifier(params.label, 'label');
      validateIdentifier(params.property, 'property');

      const constraintType = params.type || 'UNIQUE';
      let cypher = '';

      switch (constraintType) {
        case 'UNIQUE':
          cypher = `CREATE CONSTRAINT IF NOT EXISTS FOR (n:${params.label}) REQUIRE n.${params.property} IS UNIQUE`;
          break;
        case 'EXISTS':
          cypher = `CREATE CONSTRAINT IF NOT EXISTS FOR (n:${params.label}) REQUIRE n.${params.property} IS NOT NULL`;
          break;
        case 'NODE_KEY':
          cypher = `CREATE CONSTRAINT IF NOT EXISTS FOR (n:${params.label}) REQUIRE (n.${params.property}) IS NODE KEY`;
          break;
      }

      await neo4j.writeQuery(cypher);

      return {
        content: [
          {
            type: 'text',
            text: `Constraint created successfully: ${constraintType} constraint on ${params.label}.${params.property}`,
          } as TextContent,
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: 'text',
            text: `Failed to create constraint: ${error.message}`,
          } as TextContent,
        ],
        isError: true,
      };
    }
  }

  if (toolName === 'neo4j.create_index') {
    try {
      const params = args as {
        label: string;
        property: string;
        type?: 'BTREE' | 'TEXT' | 'RANGE' | 'POINT';
      };

      // Validate identifiers before using in Cypher
      validateIdentifier(params.label, 'label');
      validateIdentifier(params.property, 'property');

      const indexType = params.type || 'BTREE';
      const cypher = `CREATE ${indexType} INDEX IF NOT EXISTS FOR (n:${params.label}) ON (n.${params.property})`;

      await neo4j.writeQuery(cypher);

      return {
        content: [
          {
            type: 'text',
            text: `Index created successfully: ${indexType} index on ${params.label}.${params.property}`,
          } as TextContent,
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: 'text',
            text: `Failed to create index: ${error.message}`,
          } as TextContent,
        ],
        isError: true,
      };
    }
  }

  throw new Error(`Unknown schema tool: ${toolName}`);
}

function formatSchema(schema: any): string {
  let formatted = '# Graph Schema\n\n';

  formatted += '## Node Labels\n';
  if (schema.nodeLabels.length === 0) {
    formatted += 'No node labels found.\n\n';
  } else {
    schema.nodeLabels.forEach((label: any) => {
      formatted += `- **${label.name}**`;
      if (label.count > 0) {
        formatted += ` (${label.count} nodes)`;
      }
      if (label.properties.length > 0) {
        formatted += `\n  - Properties: ${label.properties.join(', ')}`;
      }
      formatted += '\n';
    });
    formatted += '\n';
  }

  formatted += '## Relationship Types\n';
  if (schema.relationshipTypes.length === 0) {
    formatted += 'No relationship types found.\n\n';
  } else {
    schema.relationshipTypes.forEach((rel: any) => {
      formatted += `- **${rel.type}**`;
      if (rel.count > 0) {
        formatted += ` (${rel.count} relationships)`;
      }
      if (rel.properties.length > 0) {
        formatted += `\n  - Properties: ${rel.properties.join(', ')}`;
      }
      formatted += '\n';
    });
    formatted += '\n';
  }

  if (schema.constraints.length > 0) {
    formatted += '## Constraints\n';
    schema.constraints.forEach((constraint: string) => {
      formatted += `- ${constraint}\n`;
    });
    formatted += '\n';
  }

  if (schema.indexes.length > 0) {
    formatted += '## Indexes\n';
    schema.indexes.forEach((index: string) => {
      formatted += `- ${index}\n`;
    });
    formatted += '\n';
  }

  return formatted;
}

