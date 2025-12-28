import { GoogleGenAI } from "@google/genai";
import { db } from "./db";
import { sql, desc } from "drizzle-orm";
import crypto from "crypto";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

const EMBEDDING_MODEL = "gemini-embedding-001";
const EMBEDDING_DIMENSIONS = 768;

interface EmbeddingResult {
  entityType: string;
  entityId: number;
  embedding: number[];
  contentHash: string;
}

/**
 * Generate content hash for tracking changes
 */
function generateContentHash(content: string): string {
  return crypto.createHash("sha256").update(content).digest("hex").slice(0, 64);
}

/**
 * Generate embedding for a single text using Gemini
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  try {
    const response = await ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: text.slice(0, 8000), // Limit to avoid token limits
      config: {
        outputDimensionality: EMBEDDING_DIMENSIONS,
      }
    });
    
    // Handle different response structures
    const embedding = response.embeddings?.[0]?.values;
    if (!embedding) {
      console.error("No embedding in response:", response);
      throw new Error("No embedding generated");
    }
    
    return embedding;
  } catch (error) {
    console.error("Embedding generation error:", error);
    throw error;
  }
}

/**
 * Generate embeddings for multiple texts (batch)
 */
export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  try {
    const response = await ai.models.embedContent({
      model: EMBEDDING_MODEL,
      contents: texts.map(t => t.slice(0, 8000)),
      config: {
        outputDimensionality: EMBEDDING_DIMENSIONS,
      }
    });
    
    return (response.embeddings?.map(e => e.values) || []).filter((v): v is number[] => v !== undefined);
  } catch (error) {
    console.error("Batch embedding generation error:", error);
    throw error;
  }
}

/**
 * Store embedding in database
 */
export async function storeEmbedding(
  entityType: string,
  entityId: number,
  content: string
): Promise<void> {
  const contentHash = generateContentHash(content);
  
  // Check if embedding exists and is up to date
  const existing = await db.execute(sql`
    SELECT id, content_hash FROM embeddings 
    WHERE entity_type = ${entityType} AND entity_id = ${entityId}
  `);
  
  if (existing.rows.length > 0 && existing.rows[0].content_hash === contentHash) {
    console.log(`Embedding for ${entityType}:${entityId} is up to date`);
    return;
  }
  
  // Generate new embedding
  const embedding = await generateEmbedding(content);
  const vectorStr = `[${embedding.join(",")}]`;
  
  // Upsert embedding
  if (existing.rows.length > 0) {
    await db.execute(sql`
      UPDATE embeddings 
      SET embedding = ${vectorStr}::vector, 
          content_hash = ${contentHash},
          updated_at = NOW()
      WHERE entity_type = ${entityType} AND entity_id = ${entityId}
    `);
  } else {
    await db.execute(sql`
      INSERT INTO embeddings (entity_type, entity_id, content_hash, embedding)
      VALUES (${entityType}, ${entityId}, ${contentHash}, ${vectorStr}::vector)
    `);
  }
  
  console.log(`Stored embedding for ${entityType}:${entityId}`);
}

// Valid entity types for validation
const VALID_ENTITY_TYPES = ["document", "document_chunk", "team_member", "project", "skill"];

/**
 * Validate and sanitize entity types
 */
function validateEntityTypes(types?: string[]): string[] {
  if (!types || types.length === 0) return [];
  return types.filter(t => VALID_ENTITY_TYPES.includes(t));
}

/**
 * Validate and bound limit
 */
function validateLimit(limit?: number): number {
  if (!limit || typeof limit !== "number") return 10;
  return Math.min(Math.max(1, Math.floor(limit)), 100); // Bound between 1-100
}

/**
 * Semantic search across all embeddings
 */
export async function semanticSearch(
  query: string,
  options: {
    entityTypes?: string[];
    limit?: number;
    minSimilarity?: number;
  } = {}
): Promise<Array<{
  entityType: string;
  entityId: number;
  similarity: number;
}>> {
  const validTypes = validateEntityTypes(options.entityTypes);
  const safeLimit = validateLimit(options.limit);
  const minSimilarity = options.minSimilarity ?? 0.3;
  
  // Generate query embedding
  const queryEmbedding = await generateEmbedding(query);
  const vectorStr = `[${queryEmbedding.join(",")}]`;
  
  // Use parameterized query with safe type filtering
  let result;
  if (validTypes.length > 0) {
    result = await db.execute(sql`
      SELECT 
        entity_type,
        entity_id,
        1 - (embedding <=> ${vectorStr}::vector) as similarity
      FROM embeddings
      WHERE embedding IS NOT NULL 
        AND entity_type = ANY(${validTypes})
      ORDER BY embedding <=> ${vectorStr}::vector
      LIMIT ${safeLimit}
    `);
  } else {
    result = await db.execute(sql`
      SELECT 
        entity_type,
        entity_id,
        1 - (embedding <=> ${vectorStr}::vector) as similarity
      FROM embeddings
      WHERE embedding IS NOT NULL
      ORDER BY embedding <=> ${vectorStr}::vector
      LIMIT ${safeLimit}
    `);
  }
  
  return result.rows
    .map((row: any) => ({
      entityType: row.entity_type,
      entityId: row.entity_id,
      similarity: parseFloat(row.similarity),
    }))
    .filter((r: any) => r.similarity >= minSimilarity);
}

/**
 * Get related entities by finding similar embeddings
 */
export async function findRelatedEntities(
  entityType: string,
  entityId: number,
  options: {
    targetTypes?: string[];
    limit?: number;
  } = {}
): Promise<Array<{
  entityType: string;
  entityId: number;
  similarity: number;
}>> {
  // Validate inputs
  const validEntityType = VALID_ENTITY_TYPES.includes(entityType) ? entityType : "document";
  const safeEntityId = Math.floor(Number(entityId)) || 0;
  const validTargetTypes = validateEntityTypes(options.targetTypes);
  const safeLimit = validateLimit(options.limit);
  
  // Get the source embedding
  const source = await db.execute(sql`
    SELECT embedding FROM embeddings 
    WHERE entity_type = ${validEntityType} AND entity_id = ${safeEntityId}
  `);
  
  if (source.rows.length === 0) {
    return [];
  }
  
  const sourceEmbedding = (source.rows[0] as any).embedding;
  
  // Use parameterized query
  let result;
  if (validTargetTypes.length > 0) {
    result = await db.execute(sql`
      SELECT 
        entity_type,
        entity_id,
        1 - (embedding <=> ${sourceEmbedding}::vector) as similarity
      FROM embeddings
      WHERE embedding IS NOT NULL 
        AND NOT (entity_type = ${validEntityType} AND entity_id = ${safeEntityId})
        AND entity_type = ANY(${validTargetTypes})
      ORDER BY embedding <=> ${sourceEmbedding}::vector
      LIMIT ${safeLimit}
    `);
  } else {
    result = await db.execute(sql`
      SELECT 
        entity_type,
        entity_id,
        1 - (embedding <=> ${sourceEmbedding}::vector) as similarity
      FROM embeddings
      WHERE embedding IS NOT NULL 
        AND NOT (entity_type = ${validEntityType} AND entity_id = ${safeEntityId})
      ORDER BY embedding <=> ${sourceEmbedding}::vector
      LIMIT ${safeLimit}
    `);
  }
  
  return result.rows.map((row: any) => ({
    entityType: row.entity_type,
    entityId: row.entity_id,
    similarity: parseFloat(row.similarity),
  }));
}

/**
 * Batch generate embeddings for all content of a specific type
 */
export async function generateAllEmbeddings(
  entityType: "document" | "team_member" | "project" | "skill",
  getContent: (id: number) => Promise<string | null>
): Promise<number> {
  // Get all entities that need embedding
  const tableName = {
    document: "documents",
    team_member: "team_members",
    project: "projects",
    skill: "skills",
  }[entityType];
  
  const entities = await db.execute(sql.raw(`
    SELECT id FROM ${tableName}
  `));
  
  let processed = 0;
  
  for (const entity of entities.rows) {
    try {
      const content = await getContent((entity as any).id);
      if (content) {
        await storeEmbedding(entityType, (entity as any).id, content);
        processed++;
      }
    } catch (error) {
      console.error(`Failed to embed ${entityType}:${(entity as any).id}:`, error);
    }
  }
  
  return processed;
}

/**
 * Delete embedding for an entity
 */
export async function deleteEmbedding(
  entityType: string,
  entityId: number
): Promise<void> {
  await db.execute(sql`
    DELETE FROM embeddings 
    WHERE entity_type = ${entityType} AND entity_id = ${entityId}
  `);
}

/**
 * Get embedding statistics
 */
export async function getEmbeddingStats(): Promise<{
  total: number;
  byType: Record<string, number>;
}> {
  const result = await db.execute(sql`
    SELECT entity_type, COUNT(*) as count 
    FROM embeddings 
    GROUP BY entity_type
  `);
  
  const byType: Record<string, number> = {};
  let total = 0;
  
  for (const row of result.rows) {
    const type = (row as any).entity_type;
    const count = parseInt((row as any).count);
    byType[type] = count;
    total += count;
  }
  
  return { total, byType };
}
