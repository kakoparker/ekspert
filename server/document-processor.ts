import { aiService } from "./ai-provider";

interface DocumentAnalysis {
  summary: string;
  keyPoints: string[];
  entities: {
    people: string[];
    organizations: string[];
    locations: string[];
    skills: string[];
    industries: string[];
  };
  documentType: string;
  suggestedCategory: 'legal' | 'financial' | 'marketing' | 'technical' | 'cv' | 'project' | 'other';
  suggestedLinks: {
    projects: string[];
    teamMembers: string[];
    skills: string[];
  };
  metadata: {
    language: string;
    dateReferences: string[];
    monetaryReferences: string[];
  };
}

interface ChunkingOptions {
  maxChunkSize: number;
  overlapSize: number;
}

/**
 * Sanitize text for PostgreSQL storage by removing null bytes and invalid UTF-8
 */
function sanitizeForPostgres(text: string): string {
  // Remove null bytes (0x00) which PostgreSQL text fields don't accept
  return text.replace(/\0/g, '').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ' ');
}

/**
 * Extract text content from various document formats
 * For now, handles plain text and base64 encoded content
 */
export function extractTextFromDocument(content: string, fileType: string): string {
  let extractedText: string;
  
  // Handle plain text
  if (fileType === 'text' || fileType === 'text/plain' || fileType.endsWith('.txt')) {
    extractedText = content;
  }
  // Handle base64 content - attempt to decode
  else if (content.startsWith('data:')) {
    const base64Content = content.split(',')[1];
    if (base64Content) {
      try {
        extractedText = Buffer.from(base64Content, 'base64').toString('utf-8');
      } catch {
        // If UTF-8 decoding fails, try latin1 then convert
        try {
          extractedText = Buffer.from(base64Content, 'base64').toString('latin1');
        } catch {
          extractedText = content;
        }
      }
    } else {
      extractedText = content;
    }
  } else {
    // Return as-is for other formats (may need additional processing)
    extractedText = content;
  }
  
  // Always sanitize for PostgreSQL storage
  return sanitizeForPostgres(extractedText);
}

/**
 * Chunk document content for embedding and retrieval
 */
export function chunkDocument(
  content: string, 
  options: ChunkingOptions = { maxChunkSize: 1000, overlapSize: 200 }
): { content: string; index: number; tokenCount: number }[] {
  const { maxChunkSize, overlapSize } = options;
  const chunks: { content: string; index: number; tokenCount: number }[] = [];
  
  // Split by paragraphs first
  const paragraphs = content.split(/\n\n+/);
  let currentChunk = '';
  let chunkIndex = 0;
  
  for (const paragraph of paragraphs) {
    const trimmedParagraph = paragraph.trim();
    if (!trimmedParagraph) continue;
    
    // If adding this paragraph would exceed max size, save current chunk
    if (currentChunk.length + trimmedParagraph.length > maxChunkSize && currentChunk) {
      chunks.push({
        content: currentChunk.trim(),
        index: chunkIndex++,
        tokenCount: Math.ceil(currentChunk.length / 4), // Rough token estimate
      });
      
      // Start new chunk with overlap from end of previous
      const overlap = currentChunk.slice(-overlapSize);
      currentChunk = overlap + '\n\n' + trimmedParagraph;
    } else {
      currentChunk += (currentChunk ? '\n\n' : '') + trimmedParagraph;
    }
  }
  
  // Add final chunk
  if (currentChunk.trim()) {
    chunks.push({
      content: currentChunk.trim(),
      index: chunkIndex,
      tokenCount: Math.ceil(currentChunk.length / 4),
    });
  }
  
  return chunks;
}

/**
 * Analyze document using Gemini AI to extract structured information
 */
export async function analyzeDocumentWithAI(
  content: string, 
  fileName: string,
  context?: {
    existingSkills?: string[];
    existingTeamMembers?: string[];
    existingProjects?: string[];
  }
): Promise<DocumentAnalysis> {
  const contextInfo = context ? `
Existing context for matching:
- Skills in the system: ${context.existingSkills?.join(', ') || 'none'}
- Team members: ${context.existingTeamMembers?.join(', ') || 'none'}
- Projects: ${context.existingProjects?.join(', ') || 'none'}
` : '';

  const prompt = `You are a document analysis expert for a company profile system. Analyze the following document and extract structured information for a knowledge base.

Document filename: ${fileName}
${contextInfo}
Document content:
${content.slice(0, 10000)}

Respond with a JSON object containing:
{
  "summary": "A concise 2-3 sentence summary of the document",
  "keyPoints": ["Array of 3-5 key points from the document"],
  "entities": {
    "people": ["Names of people mentioned"],
    "organizations": ["Organizations/companies mentioned"],
    "locations": ["Countries/cities/locations mentioned"],
    "skills": ["Technical skills, expertise areas, or competencies mentioned"],
    "industries": ["Industries or sectors mentioned"]
  },
  "documentType": "Type of document (contract, proposal, CV, report, certificate, etc.)",
  "suggestedCategory": "One of: legal, financial, marketing, technical, cv, project, other",
  "suggestedLinks": {
    "projects": ["Project names this document might relate to, from existing projects if matching"],
    "teamMembers": ["Team member names this document might relate to, from existing if matching"],
    "skills": ["Skills to tag this document with, preferring existing skills if they match"]
  },
  "metadata": {
    "language": "Primary language of the document",
    "dateReferences": ["Important dates mentioned"],
    "monetaryReferences": ["Any monetary values or contract amounts mentioned"]
  }
}

Return ONLY the JSON object, no additional text.`;

  try {
    const result = await aiService.generate('document_analysis', {
      messages: [{ role: 'user', content: prompt }],
      systemPrompt: 'You are a document analysis expert for company profile systems. Extract structured information. Always respond with valid JSON only.',
    });

    const text = result.content?.trim() || '{}';
    
    // Extract JSON from response (handle markdown code blocks)
    let jsonStr = text;
    if (text.includes('```')) {
      const match = text.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (match) {
        jsonStr = match[1].trim();
      }
    }
    
    const analysis = JSON.parse(jsonStr) as DocumentAnalysis;
    return analysis;
  } catch (error) {
    console.error("Document analysis error:", error);
    // Return default analysis if AI fails
    return {
      summary: `Document: ${fileName}`,
      keyPoints: [],
      entities: {
        people: [],
        organizations: [],
        locations: [],
        skills: [],
        industries: [],
      },
      documentType: 'unknown',
      suggestedCategory: 'other',
      suggestedLinks: {
        projects: [],
        teamMembers: [],
        skills: [],
      },
      metadata: {
        language: 'unknown',
        dateReferences: [],
        monetaryReferences: [],
      },
    };
  }
}

/**
 * Generate a summary for a team member based on their documents
 */
export async function generateTeamMemberSummary(
  name: string,
  role: string,
  documents: { name: string; content: string }[]
): Promise<string> {
  const docsContext = documents.length > 0 
    ? documents.map(d => `--- ${d.name} ---\n${d.content.slice(0, 2000)}`).join('\n\n')
    : 'No documents provided';

  const prompt = `Generate a professional 2-3 sentence biography for a team member based on their role and attached documents.

Name: ${name}
Role: ${role}

Documents:
${docsContext}

Write a concise, professional summary that highlights their expertise and experience. Use third person. Do not invent information not present in the documents.`;

  try {
    const result = await aiService.generate('cv_extraction', {
      messages: [{ role: 'user', content: prompt }],
      systemPrompt: 'You are an HR expert specializing in professional biographies.',
    });

    return result.content?.trim() || `${name} serves as ${role}.`;
  } catch (error) {
    console.error("Team member summary error:", error);
    return `${name} serves as ${role}.`;
  }
}

/**
 * Generate a summary for a project based on documents
 */
export async function generateProjectSummary(
  title: string,
  year: string,
  country: string,
  documents: { name: string; content: string }[]
): Promise<string> {
  const docsContext = documents.length > 0 
    ? documents.map(d => `--- ${d.name} ---\n${d.content.slice(0, 2000)}`).join('\n\n')
    : 'No documents provided';

  const prompt = `Generate a professional 3-4 sentence project summary for a portfolio based on the project details and attached documents.

Project: ${title}
Year: ${year}
Country: ${country}

Documents:
${docsContext}

Write a concise summary that highlights the project's objectives, approach, and outcomes. Use past tense if completed, present tense if ongoing. Do not invent information not present in the documents.`;

  try {
    const result = await aiService.generate('project_extraction', {
      messages: [{ role: 'user', content: prompt }],
      systemPrompt: 'You are a project portfolio expert specializing in professional project summaries.',
    });

    return result.content?.trim() || `${title} is a project based in ${country}.`;
  } catch (error) {
    console.error("Project summary error:", error);
    return `${title} is a project based in ${country}.`;
  }
}

/**
 * Extract skills from text content using AI
 */
export async function extractSkillsFromText(content: string): Promise<string[]> {
  const prompt = `Extract technical skills, expertise areas, and competencies from the following text. Return a JSON array of skill names, focusing on:
- Technical skills (programming, tools, platforms)
- Domain expertise (industries, sectors)
- Methodologies (frameworks, processes)
- Soft skills if professionally relevant

Text:
${content.slice(0, 5000)}

Return ONLY a JSON array of strings, like: ["skill1", "skill2", "skill3"]`;

  try {
    const result = await aiService.generate('skills_extraction', {
      messages: [{ role: 'user', content: prompt }],
      systemPrompt: 'You are a skills extraction expert. Return only valid JSON arrays.',
    });

    const text = result.content?.trim() || '[]';
    let jsonStr = text;
    if (text.includes('```')) {
      const match = text.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (match) {
        jsonStr = match[1].trim();
      }
    }
    
    return JSON.parse(jsonStr) as string[];
  } catch (error) {
    console.error("Skill extraction error:", error);
    return [];
  }
}
