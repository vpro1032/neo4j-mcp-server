import {
  TextContent,
  CallToolResult,
} from '@modelcontextprotocol/sdk/types.js';
import { Neo4jConnection } from '../neo4j/connection.js';
import { validateIdentifiers } from '../utils/validation.js';

export function getDataTools() {
  return [
    {
      name: 'neo4j.create_node',
      description: 'Create a new node in the graph',
      inputSchema: {
        type: 'object',
        properties: {
          labels: {
            type: 'array',
            items: { type: 'string' },
            description: 'Node labels',
          },
          properties: {
            type: 'object',
            description: 'Node properties',
          },
        },
        required: ['labels', 'properties'],
      },
    },
    {
      name: 'neo4j.create_relationship',
      description: 'Create a relationship between two nodes',
      inputSchema: {
        type: 'object',
        properties: {
          from: {
            type: 'string',
            description: 'Source node ID',
          },
          to: {
            type: 'string',
            description: 'Target node ID',
          },
          type: {
            type: 'string',
            description: 'Relationship type',
          },
          properties: {
            type: 'object',
            description: 'Relationship properties',
          },
        },
        required: ['from', 'to', 'type'],
      },
    },
  ];
}

export async function handleDataTool(
  toolName: string,
  args: any,
  neo4j: Neo4jConnection
): Promise<CallToolResult> {
  if (toolName === 'neo4j.create_node') {
    try {
      const params = args as {
        labels: string[];
        properties: Record<string, any>;
      };

      if (!params.labels || params.labels.length === 0) {
        return {
          content: [
            {
              type: 'text',
              text: 'Error: labels parameter is required',
            } as TextContent,
          ],
          isError: true,
        };
      }

      // Validate all labels before using in Cypher
      validateIdentifiers(params.labels, 'label');

      // Validate property keys
      const propKeys = Object.keys(params.properties);
      validateIdentifiers(propKeys, 'property name');

      const labelStr = params.labels.map((l) => `:${l}`).join('');
      const propsStr = propKeys
        .map((key) => `n.${key} = $${key}`)
        .join(', ');

      const cypher = `CREATE (n${labelStr}) SET ${propsStr} RETURN n`;

      const result = await neo4j.writeQuery(cypher, params.properties);

      if (result.records.length > 0) {
        const node = result.records[0].get('n');
        return {
          content: [
            {
              type: 'text',
              text: `Node created successfully: ${JSON.stringify({
                id: node.identity.toString(),
                labels: node.labels,
                properties: node.properties,
              })}`,
            } as TextContent,
          ],
        };
      }

      return {
        content: [
          {
            type: 'text',
            text: 'Node created but could not retrieve result',
          } as TextContent,
        ],
      };
    } catch (error: any) {
        return {
          content: [
            {
              type: 'text',
              text: `Failed to create node: ${error.message}`,
            } as TextContent,
          ],
          isError: true,
      };
    }
  }

  if (toolName === 'neo4j.create_relationship') {
    try {
      const params = args as {
        from: string;
        to: string;
        type: string;
        properties?: Record<string, any>;
      };

      if (!params.from || !params.to || !params.type) {
        return {
          content: [
            {
              type: 'text',
              text: 'Error: from, to, and type parameters are required',
            } as TextContent,
          ],
          isError: true,
        };
      }

      const propsStr = params.properties
        ? Object.keys(params.properties)
            .map((key) => `r.${key} = $${key}`)
            .join(', ')
        : '';

      const cypher = `MATCH (a), (b) WHERE id(a) = $fromId AND id(b) = $toId CREATE (a)-[r:${params.type}]->(b)${propsStr ? ` SET ${propsStr}` : ''} RETURN r`;

      const queryParams: Record<string, any> = {
        fromId: parseInt(params.from),
        toId: parseInt(params.to),
        ...(params.properties || {}),
      };

      const result = await neo4j.writeQuery(cypher, queryParams);

      if (result.records.length > 0) {
        const rel = result.records[0].get('r');
        return {
          content: [
            {
              type: 'text',
              text: `Relationship created successfully: ${JSON.stringify({
                id: rel.identity.toString(),
                type: rel.type,
                properties: rel.properties,
              })}`,
            } as TextContent,
          ],
        };
      }

      return {
        content: [
          {
            type: 'text',
            text: 'Relationship created but could not retrieve result',
          } as TextContent,
        ],
      };
    } catch (error: any) {
        return {
          content: [
            {
              type: 'text',
              text: `Failed to create relationship: ${error.message}`,
            } as TextContent,
          ],
          isError: true,
      };
    }
  }

  throw new Error(`Unknown data tool: ${toolName}`);
}

