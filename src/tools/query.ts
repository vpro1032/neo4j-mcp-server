import {
  TextContent,
  CallToolResult,
} from '@modelcontextprotocol/sdk/types.js';
import { Neo4jConnection } from '../neo4j/connection.js';
import { QueryEngine } from '../query/engine.js';

export function getQueryTools() {
  return [
    {
      name: 'neo4j.query',
      description: 'Execute a Cypher query against Neo4j',
      inputSchema: {
        type: 'object',
        properties: {
          cypher: {
            type: 'string',
            description: 'The Cypher query to execute',
          },
          parameters: {
            type: 'object',
            description: 'Query parameters',
            default: {},
          },
          database: {
            type: 'string',
            description: 'Target database',
            default: 'neo4j',
          },
        },
        required: ['cypher'],
      },
    },
    {
      name: 'neo4j.natural_query',
      description: 'Convert natural language to Cypher and execute',
      inputSchema: {
        type: 'object',
        properties: {
          question: {
            type: 'string',
            description: 'Natural language question about the graph',
          },
          context: {
            type: 'string',
            description: 'Additional context for query generation',
            default: '',
          },
          explain: {
            type: 'boolean',
            description: 'Include query explanation',
            default: false,
          },
        },
        required: ['question'],
      },
    },
  ];
}

export async function handleQueryTool(
  toolName: string,
  args: any,
  neo4j: Neo4jConnection,
  queryEngine: QueryEngine
): Promise<CallToolResult> {
  if (toolName === 'neo4j.query') {
    try {
      const params = args as {
          cypher: string;
          parameters?: Record<string, any>;
          database?: string;
        };

      if (!params.cypher) {
        return {
          content: [
            {
              type: 'text',
              text: 'Error: cypher parameter is required',
            } as TextContent,
          ],
          isError: true,
        };
      }

      // Execute query
      const result = await neo4j.query(
        params.cypher,
        params.parameters || {},
        params.database
      );

      // Format response
      const formatted = formatQueryResult(result);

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
            text: `Query failed: ${error.message}`,
          } as TextContent,
        ],
        isError: true,
      };
    }
  }

  if (toolName === 'neo4j.natural_query') {
    try {
      const params = args as {
        question: string;
        context?: string;
        explain?: boolean;
      };

      if (!params.question) {
        return {
          content: [
            {
              type: 'text',
              text: 'Error: question parameter is required',
            } as TextContent,
          ],
          isError: true,
        };
      }

      // Get schema for context
      const schema = await neo4j.getSchema();

      // Generate Cypher using query engine
      const generated = await queryEngine.generateCypher(
        params.question,
        schema,
        params.context || ''
      );

      // Execute query
      const result = await neo4j.query(generated.cypher);

      // Format response
      let response = formatQueryResult(result);
      if (params.explain) {
        response += `\n\nGenerated Cypher:\n\`\`\`cypher\n${generated.cypher}\n\`\`\``;
        response += `\n\nExplanation: ${generated.explanation}`;
        response += `\n\nConfidence: ${(generated.confidence * 100).toFixed(1)}%`;
      }

      return {
        content: [
          {
            type: 'text',
            text: response,
          } as TextContent,
        ],
      };
    } catch (error: any) {
      return {
        content: [
          {
            type: 'text',
            text: `Natural query failed: ${error.message}`,
          } as TextContent,
        ],
        isError: true,
      };
    }
  }

  throw new Error(`Unknown query tool: ${toolName}`);
}

function formatQueryResult(result: any): string {
  if (!result.records || result.records.length === 0) {
    return 'No results returned.';
  }

  const records = result.records.map((record: any) => {
    const obj: Record<string, any> = {};
    record.keys.forEach((key: string) => {
      const value = record.get(key);
      obj[key] = formatValue(value);
    });
    return obj;
  });

  // Format as JSON for readability
  return JSON.stringify(records, null, 2);
}

function formatValue(value: any): any {
  if (value === null || value === undefined) {
    return null;
  }

  // Handle Neo4j Integer type
  if (typeof value === 'object' && 'toNumber' in value) {
    return value.toNumber();
  }

  // Handle Neo4j Node type
  if (typeof value === 'object' && 'labels' in value && 'properties' in value) {
    return {
      _type: 'Node',
      labels: value.labels,
      properties: formatProperties(value.properties),
    };
  }

  // Handle Neo4j Relationship type
  if (
    typeof value === 'object' &&
    'type' in value &&
    'start' in value &&
    'end' in value
  ) {
    return {
      _type: 'Relationship',
      type: value.type,
      properties: formatProperties(value.properties),
    };
  }

  // Handle arrays
  if (Array.isArray(value)) {
    return value.map(formatValue);
  }

  // Handle objects
  if (typeof value === 'object') {
    return formatProperties(value);
  }

  return value;
}

function formatProperties(properties: any): Record<string, any> {
  const formatted: Record<string, any> = {};
  for (const [key, value] of Object.entries(properties)) {
    formatted[key] = formatValue(value);
  }
  return formatted;
}

