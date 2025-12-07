import {
  TextContent,
  CallToolResult,
} from '@modelcontextprotocol/sdk/types.js';
import { Neo4jConnection } from '../neo4j/connection.js';

export function getAlgorithmTools() {
  return [
    {
      name: 'neo4j.page_rank',
      description: 'Calculate PageRank scores for nodes (simplified implementation)',
      inputSchema: {
        type: 'object',
        properties: {
          nodeLabel: {
            type: 'string',
            description: 'Optional node label filter',
          },
          relationshipType: {
            type: 'string',
            description: 'Optional relationship type filter',
          },
          iterations: {
            type: 'number',
            description: 'Number of iterations',
            default: 20,
          },
        },
      },
    },
    {
      name: 'neo4j.shortest_path',
      description: 'Find the shortest path between two nodes',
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
          relationshipType: {
            type: 'string',
            description: 'Optional relationship type filter',
          },
          maxDepth: {
            type: 'number',
            description: 'Maximum path depth',
            default: 10,
          },
        },
        required: ['from', 'to'],
      },
    },
  ];
}

export async function handleAlgorithmTool(
  toolName: string,
  args: any,
  neo4j: Neo4jConnection
): Promise<CallToolResult> {
  if (toolName === 'neo4j.page_rank') {
    try {
      const params = args as {
        nodeLabel?: string;
        relationshipType?: string;
        iterations?: number;
      };

      // Check if Graph Data Science library is available
      // For now, use a simple implementation
      const cypher = `
        MATCH (n${params.nodeLabel ? `:${params.nodeLabel}` : ''})
        OPTIONAL MATCH (n)-[r${params.relationshipType ? `:${params.relationshipType}` : ''}]->(m)
        WITH n, count(r) as outDegree
        RETURN n, outDegree
        ORDER BY outDegree DESC
        LIMIT 10
      `;

      const result = await neo4j.query(cypher);

      const formatted = result.records
        .map((record, idx) => {
          const node = record.get('n');
          const degree = record.get('outDegree');
          return `${idx + 1}. Node ${node.identity} (${node.labels.join(', ')}) - Out-degree: ${degree}`;
        })
        .join('\n');

      return {
        content: [
          {
            type: 'text',
            text: `PageRank-like analysis (top 10 by out-degree):\n\n${formatted}\n\nNote: Full PageRank requires Neo4j Graph Data Science library.`,
          } as TextContent,
        ],
      };
    } catch (error: any) {
        return {
          content: [
            {
              type: 'text',
              text: `Failed to run PageRank: ${error.message}`,
            } as TextContent,
          ],
          isError: true,
      };
    }
  }

  if (toolName === 'neo4j.shortest_path') {
    try {
      const params = args as {
        from: string;
        to: string;
        relationshipType?: string;
        maxDepth?: number;
      };

      if (!params.from || !params.to) {
        return {
          content: [
            {
              type: 'text',
              text: 'Error: from and to parameters are required',
            } as TextContent,
          ],
          isError: true,
        };
      }

      const maxDepth = params.maxDepth || 10;
      const relFilter = params.relationshipType ? `:${params.relationshipType}` : '';

      const cypher = `
        MATCH path = shortestPath((a)-[*1..${maxDepth}${relFilter}]-(b))
        WHERE id(a) = $fromId AND id(b) = $toId
        RETURN path
        LIMIT 1
      `;

      const result = await neo4j.query(cypher, {
        fromId: parseInt(params.from),
        toId: parseInt(params.to),
      });

      if (result.records.length === 0) {
        return {
          content: [
            {
              type: 'text',
              text: 'No path found between the specified nodes',
            } as TextContent,
          ],
        };
      }

      const path = result.records[0].get('path');
      const segments = path.segments || [];
      const pathDescription = segments
        .map((seg: any, idx: number) => {
          return `${idx + 1}. ${seg.start.labels.join(', ')} --[${seg.relationship.type}]--> ${seg.end.labels.join(', ')}`;
        })
        .join('\n');

      return {
        content: [
          {
            type: 'text',
            text: `Shortest path found (${segments.length} relationships):\n\n${pathDescription}`,
          } as TextContent,
        ],
      };
    } catch (error: any) {
        return {
          content: [
            {
              type: 'text',
              text: `Failed to find shortest path: ${error.message}`,
            } as TextContent,
          ],
          isError: true,
      };
    }
  }

  throw new Error(`Unknown algorithm tool: ${toolName}`);
}

