import { Neo4jConnection, GraphSchema } from '../neo4j/connection.js';

export interface GeneratedQuery {
  cypher: string;
  explanation: string;
  confidence: number;
}

export class QueryEngine {
  private useLocal: boolean;

  constructor(_neo4j: Neo4jConnection) {
    this.useLocal = process.env.USE_LOCAL_LLM === 'true';
  }

  async generateCypher(
    question: string,
    schema: GraphSchema,
    context: string = ''
  ): Promise<GeneratedQuery> {

    const prompt = this.buildPrompt(question, schema, context);

    // For now, use a simple template-based approach
    // In production, this would integrate with Ollama or OpenAI
    const response = await this.callLLM(prompt);

    return this.parseGeneratedQuery(response);
  }

  private buildPrompt(
    question: string,
    schema: GraphSchema,
    context: string
  ): string {
    return `
Graph Schema:
${this.formatSchema(schema)}

${context ? `Additional Context: ${context}` : ''}

User Question: ${question}

Generate a Cypher query to answer this question. Return JSON with:
- cypher: the query string
- explanation: brief explanation of what the query does
- confidence: 0-1 score of confidence in the query
    `;
  }

  private formatSchema(schema: GraphSchema): string {
    let formatted = 'Node Labels:\n';
    schema.nodeLabels.forEach((label) => {
      formatted += `  - ${label.name}`;
      if (label.properties.length > 0) {
        formatted += ` (${label.properties.join(', ')})`;
      }
      if (label.count > 0) {
        formatted += ` [${label.count} nodes]`;
      }
      formatted += '\n';
    });

    formatted += '\nRelationship Types:\n';
    schema.relationshipTypes.forEach((rel) => {
      formatted += `  - ${rel.type}`;
      if (rel.properties.length > 0) {
        formatted += ` (${rel.properties.join(', ')})`;
      }
      if (rel.count > 0) {
        formatted += ` [${rel.count} relationships]`;
      }
      formatted += '\n';
    });

    if (schema.constraints.length > 0) {
      formatted += '\nConstraints:\n';
      schema.constraints.forEach((constraint) => {
        formatted += `  - ${constraint}\n`;
      });
    }

    if (schema.indexes.length > 0) {
      formatted += '\nIndexes:\n';
      schema.indexes.forEach((index) => {
        formatted += `  - ${index}\n`;
      });
    }

    return formatted;
  }

  private async callLLM(prompt: string): Promise<string> {
    // Simple template-based approach for MVP
    // In production, integrate with Ollama or OpenAI
    if (this.useLocal) {
      // Would call Ollama here
      return this.generateTemplateQuery(prompt);
    } else {
      // Would call OpenAI/Anthropic here
      return this.generateTemplateQuery(prompt);
    }
  }

  private generateTemplateQuery(prompt: string): string {
    // Very basic template-based query generation
    // This is a placeholder - real implementation would use LLM
    const lowerPrompt = prompt.toLowerCase();

    let cypher = '';
    let explanation = '';
    let confidence = 0.5;

    if (lowerPrompt.includes('find') || lowerPrompt.includes('get') || lowerPrompt.includes('show')) {
      cypher = 'MATCH (n) RETURN n LIMIT 10';
      explanation = 'Returns all nodes (limited to 10)';
      confidence = 0.6;
    } else if (lowerPrompt.includes('count')) {
      cypher = 'MATCH (n) RETURN count(n) as count';
      explanation = 'Counts all nodes in the database';
      confidence = 0.7;
    } else {
      cypher = 'MATCH (n) RETURN n LIMIT 10';
      explanation = 'Basic query returning nodes';
      confidence = 0.4;
    }

    return JSON.stringify({
      cypher,
      explanation,
      confidence,
    });
  }

  private parseGeneratedQuery(response: string): GeneratedQuery {
    try {
      const parsed = JSON.parse(response);
      return {
        cypher: parsed.cypher || 'MATCH (n) RETURN n LIMIT 10',
        explanation: parsed.explanation || 'Generated query',
        confidence: parsed.confidence || 0.5,
      };
    } catch {
      // If parsing fails, return a safe default
      return {
        cypher: 'MATCH (n) RETURN n LIMIT 10',
        explanation: 'Fallback query due to parsing error',
        confidence: 0.3,
      };
    }
  }

  async fixCypher(cypher: string, error: string): Promise<string> {
    // Placeholder for query fixing logic
    // In production, would use LLM to fix queries
    console.error(`[QueryEngine] Query error: ${error}`);
    return cypher; // Return original for now
  }
}

// Future: Use this prompt when integrating with LLM
// const CYPHER_GENERATION_SYSTEM_PROMPT = `
// You are an expert Neo4j Cypher query writer. Generate precise, efficient Cypher queries based on the provided schema.
//
// Rules:
// 1. Use parameter placeholders $param for any user-provided values
// 2. Always include LIMIT clause for unbounded queries
// 3. Use indexes when available
// 4. Prefer MATCH over OPTIONAL MATCH unless nulls are explicitly needed
// 5. Return meaningful property names
// 6. Add ORDER BY for consistent results
// 7. Use aggregation functions appropriately
// 8. Handle null values gracefully
//
// Return your response as valid JSON.
// `;

