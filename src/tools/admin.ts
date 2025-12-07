import {
  TextContent,
  CallToolResult,
} from '@modelcontextprotocol/sdk/types.js';
import { Neo4jConnection } from '../neo4j/connection.js';

export function getAdminTools() {
  return [
    {
      name: 'neo4j.get_stats',
      description: 'Get database statistics (node count, relationship count, etc.)',
      inputSchema: {
        type: 'object',
        properties: {},
      },
    },
  ];
}

export async function handleAdminTool(
  toolName: string,
  _args: any,
  neo4j: Neo4jConnection
): Promise<CallToolResult> {
  if (toolName === 'neo4j.get_stats') {
    try {
      const nodeCountQuery = 'MATCH (n) RETURN count(n) as count';
      const relCountQuery = 'MATCH ()-[r]->() RETURN count(r) as count';
      const labelCountQuery = 'CALL db.labels() YIELD label RETURN count(label) as count';
      const relTypeCountQuery = 'CALL db.relationshipTypes() YIELD relationshipType RETURN count(relationshipType) as count';

      const [nodeResult, relResult, labelResult, relTypeResult] = await Promise.all([
        neo4j.query(nodeCountQuery),
        neo4j.query(relCountQuery),
        neo4j.query(labelCountQuery),
        neo4j.query(relTypeCountQuery),
      ]);

      const stats = {
        nodes: nodeResult.records[0].get('count').toNumber(),
        relationships: relResult.records[0].get('count').toNumber(),
        labels: labelResult.records[0].get('count').toNumber(),
        relationshipTypes: relTypeResult.records[0].get('count').toNumber(),
      };

      const formatted = `# Database Statistics

- **Nodes**: ${stats.nodes.toLocaleString()}
- **Relationships**: ${stats.relationships.toLocaleString()}
- **Node Labels**: ${stats.labels}
- **Relationship Types**: ${stats.relationshipTypes}`;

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
              text: `Failed to get statistics: ${error.message}`,
            } as TextContent,
          ],
          isError: true,
      };
    }
  }

  throw new Error(`Unknown admin tool: ${toolName}`);
}

