import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { Neo4jConnection } from '../neo4j/connection.js';
import { QueryEngine } from '../query/engine.js';
import { getQueryTools, handleQueryTool } from './query.js';
import { getSchemaTools, handleSchemaTool } from './schema.js';
import { getDataTools, handleDataTool } from './data.js';
import { getAlgorithmTools, handleAlgorithmTool } from './algorithms.js';
import { getAdminTools, handleAdminTool } from './admin.js';

export function registerTools(
  server: Server,
  neo4j: Neo4jConnection,
  queryEngine: QueryEngine
): void {
  // Register tools/list handler
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    const tools = [
      ...getQueryTools(),
      ...getSchemaTools(),
      ...getDataTools(),
      ...getAlgorithmTools(),
      ...getAdminTools(),
    ];

    return { tools };
  });

  // Register tools/call handler
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const toolName = request.params.name;

    // Route to appropriate handler
    if (toolName === 'neo4j.query' || toolName === 'neo4j.natural_query') {
      return handleQueryTool(toolName, request.params.arguments, neo4j, queryEngine);
    }

    if (toolName === 'neo4j.get_schema' || toolName === 'neo4j.create_constraint' || toolName === 'neo4j.create_index') {
      return handleSchemaTool(toolName, request.params.arguments, neo4j);
    }

    if (toolName === 'neo4j.create_node' || toolName === 'neo4j.create_relationship') {
      return handleDataTool(toolName, request.params.arguments, neo4j);
    }

    if (toolName === 'neo4j.page_rank' || toolName === 'neo4j.shortest_path') {
      return handleAlgorithmTool(toolName, request.params.arguments, neo4j);
    }

    if (toolName === 'neo4j.get_stats') {
      return handleAdminTool(toolName, request.params.arguments, neo4j);
    }

    throw new Error(`Unknown tool: ${toolName}`);
  });
}

