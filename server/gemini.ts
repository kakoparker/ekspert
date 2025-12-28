import { GoogleGenAI } from "@google/genai";
import mammoth from "mammoth";
import { aiService, type AIAttachment } from "./ai-provider";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export interface ChatContext {
  companyName?: string;
  description?: string;
  expertise?: string[];
  industries?: string[];
  teamCount?: number;
  projectCount?: number;
}

export interface Attachment {
  name: string;
  type: string;
  content: string;
}

// Helper function to get MIME type from filename
function getMimeType(filename: string, providedType?: string): string {
  if (providedType && providedType !== 'text') {
    return providedType;
  }
  const ext = filename.toLowerCase().split('.').pop();
  const mimeTypes: Record<string, string> = {
    'pdf': 'application/pdf',
    'doc': 'application/msword',
    'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'xls': 'application/vnd.ms-excel',
    'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'txt': 'text/plain',
    'png': 'image/png',
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
  };
  return mimeTypes[ext || ''] || 'application/octet-stream';
}

// Check if file needs text extraction (not natively supported by Gemini)
function needsTextExtraction(mimeType: string): boolean {
  const unsupportedBinaryTypes = [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // docx
    'application/msword', // doc
    'application/vnd.ms-excel', // xls
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // xlsx
  ];
  return unsupportedBinaryTypes.includes(mimeType);
}

// Extract text from DOCX files using mammoth
async function extractTextFromDocx(base64Content: string): Promise<string> {
  try {
    const buffer = Buffer.from(base64Content, 'base64');
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  } catch (error: any) {
    console.error('Error extracting text from DOCX:', error?.message);
    return `[Error extracting text: ${error?.message}]`;
  }
}

// Helper function to build parts from attachments (async for text extraction)
async function buildAttachmentParts(attachments: Attachment[]): Promise<any[]> {
  const parts: any[] = [];
  
  for (const att of attachments) {
    const mimeType = getMimeType(att.name, att.type);
    
    // Handle text files
    if (mimeType.startsWith('text/') || !att.content) {
      parts.push({ text: `[File: ${att.name}]\n${att.content || '(No content)'}` });
    } 
    // Handle DOCX files - extract text first (Gemini doesn't support docx natively)
    else if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      console.log(`Extracting text from DOCX: ${att.name}`);
      const extractedText = await extractTextFromDocx(att.content);
      parts.push({ text: `[File: ${att.name}]\n${extractedText}` });
    }
    // Handle other unsupported binary formats - send as text placeholder
    else if (needsTextExtraction(mimeType)) {
      console.log(`Unsupported binary format, skipping: ${att.name} (${mimeType})`);
      parts.push({ text: `[File: ${att.name}]\n(Binary file format not supported for text extraction. Please convert to PDF or text format.)` });
    }
    // Handle supported binary formats (PDF, images) - send as inline data
    else {
      parts.push({
        inlineData: {
          mimeType: mimeType,
          data: att.content,
        }
      });
      parts.push({ text: `[Attached document: ${att.name}]` });
    }
  }
  return parts;
}

export async function generateChatResponse(
  message: string,
  attachments: Attachment[] = [],
  context: ChatContext = {}
): Promise<string> {
  try {
    const systemPrompt = buildSystemPrompt(context);
    
    // Get current AI config to determine batch size
    // OpenAI models may have smaller context windows, so use smaller batches
    const config = aiService.getConfig('bid_chat');
    const isOpenAI = config.provider === 'openai';
    
    // Use smaller batches for OpenAI (2-3 docs) vs Gemini (8 docs)
    // This helps avoid context length issues with OpenAI
    const MAX_DOCS_PER_BATCH = isOpenAI ? 2 : 8;
    
    console.log(`[generateChatResponse] Using provider: ${config.provider}, model: ${config.model}, batch size: ${MAX_DOCS_PER_BATCH}`);
    
    // If we have many attachments, process in batches
    if (attachments.length > MAX_DOCS_PER_BATCH) {
      console.log(`Processing ${attachments.length} documents in multiple batches (${MAX_DOCS_PER_BATCH} per batch)...`);
      
      // Split into batches
      const batches: Attachment[][] = [];
      for (let i = 0; i < attachments.length; i += MAX_DOCS_PER_BATCH) {
        batches.push(attachments.slice(i, i + MAX_DOCS_PER_BATCH));
      }
      
      console.log(`Split into ${batches.length} batches`);
      
      // Process each batch and collect results using aiService
      const batchResults: string[] = [];
      for (let i = 0; i < batches.length; i++) {
        try {
          const batchAttachments = batches[i];
          const docNames = batchAttachments.map(a => a.name).join(', ');
          
          const batchPrompt = `[Batch ${i + 1} of ${batches.length}] Analyze these tender documents: ${docNames}

${message ? `User's request: "${message}"` : "Extract ALL deliverables from these documents."}

Extract ALL required deliverables from these documents. List each item with:
- Deliverable name
- Category (Administrative/Technical/Financial/General)
- Whether it's mandatory
- Source document`;

          const result = await aiService.generate('bid_chat', {
            messages: [{ role: 'user', content: batchPrompt }],
            systemPrompt,
            attachments: batchAttachments.map(a => ({
              name: a.name,
              type: a.type,
              content: a.content,
            })),
          });
          
          batchResults.push(`### Batch ${i + 1} Analysis (${docNames})\n\n${result.content}`);
        } catch (batchError: any) {
          console.error(`Error processing batch ${i + 1}:`, batchError?.message);
          batchResults.push(`### Batch ${i + 1} Analysis\n\n*Error processing this batch: ${batchError?.message}*`);
        }
      }
      
      // Truncate each batch result to prevent synthesis from exceeding token limits
      // With 8 batches, we need to keep each batch result under ~1500 chars to stay under 12k tokens
      const MAX_CHARS_PER_BATCH = Math.min(3000, Math.floor(12000 / batches.length));
      const truncatedResults = batchResults.map((result, idx) => {
        if (result.length > MAX_CHARS_PER_BATCH) {
          console.log(`[Synthesis] Truncating batch ${idx + 1} from ${result.length} to ${MAX_CHARS_PER_BATCH} chars`);
          return result.substring(0, MAX_CHARS_PER_BATCH) + '\n\n[... truncated for synthesis ...]';
        }
        return result;
      });
      
      // Now send a final request to synthesize all batch results
      const synthesisPrompt = `You analyzed ${attachments.length} tender documents across ${batches.length} batches. Here are all the extracted deliverables:

${truncatedResults.join('\n\n---\n\n')}

---

## YOUR TASK: Create a UNIFIED MASTER DELIVERABLES LIST

Based on ALL batch analyses above, respond to the user's request:
"${message}"

### SYNTHESIS RULES:
1. **MERGE all deliverables** from every batch into ONE comprehensive list
2. **DEDUPLICATE** - if the same deliverable appears in multiple batches, list it once
3. **PRESERVE all unique items** - do not drop any deliverable found in any batch
4. **Combine source references** - if a deliverable is mentioned in multiple documents, note all sources

### EXPECTED OUTPUT:
Provide a COMPLETE unified deliverables table with ALL items from all batches:

| # | Deliverable Name | Category | Source Document(s) | Mandatory? | Template Provided? | Notes |
|---|------------------|----------|-------------------|------------|-------------------|-------|

Then provide:
- **Deadline Summary**: Key dates and submission deadlines
- **Submission Requirements**: Format, language, number of copies
- **Missing Information**: Items that need clarification`;

      console.log(`Synthesizing ${batches.length} batch results using ${config.provider}...`);
      
      const synthesisResult = await aiService.generate('bid_chat', {
        messages: [{ role: 'user', content: synthesisPrompt }],
        systemPrompt,
      });

      return synthesisResult.content || "I apologize, but I couldn't generate a response. Please try again.";
    }
    
    // Standard single-batch processing for smaller attachment counts
    // Use aiService for provider-agnostic processing
    let userContent = message;
    
    if (attachments.length > 0) {
      console.log(`Processing ${attachments.length} attachments in single batch using ${config.provider}`);
      const docNames = attachments.map(a => a.name).join(', ');
      userContent = `EXHAUSTIVELY extract ALL required deliverables from these tender documents: ${docNames}

User's request: "${message}"

## CRITICAL EXTRACTION RULES:
- Typical tenders require 15-40 deliverables. If you find fewer than 10, you are likely missing items.
- When in doubt, INCLUDE the item. It's better to over-extract than under-extract.
- Treat EVERY annex, appendix, form, template, or schedule reference as a separate deliverable.

## DELIVERABLE CATEGORIES TO EXTRACT:
1. PROPOSAL DOCUMENTS - Technical Proposal, Financial Proposal, Executive Summary, Cover Letter
2. FORMS & TEMPLATES - Submission forms, Declaration forms, Commitment letters (extract EVERY form mentioned)
3. TEAM & PERSONNEL - CVs of key experts (list each position separately), Team matrix
4. COMPANY QUALIFICATION - Company registration, Tax clearance, Financial statements, Insurance
5. EXPERIENCE & REFERENCES - Past project references, Client testimonials
6. ADMINISTRATIVE & LEGAL - Bid security/bond, Performance guarantee, Business licenses
7. ANNEXES & ATTACHMENTS - List EVERY annex mentioned

## OUTPUT FORMAT:
| # | Deliverable Name | Category | Source Document | Mandatory? | Template Provided? | Notes |

Then provide: Key deadlines, Submission requirements, Any clarifications needed.

Remember: Extract EVERYTHING. Do not summarize or consolidate - list each item separately.`;
    }

    console.log(`Sending request to ${config.provider} (model: ${config.model})`);
    
    const result = await aiService.generate('bid_chat', {
      messages: [{ role: 'user', content: userContent }],
      systemPrompt,
      attachments: attachments.map(a => ({
        name: a.name,
        type: a.type,
        content: a.content,
      })),
    });

    return result.content || "I apologize, but I couldn't generate a response. Please try again.";
  } catch (error: any) {
    console.error("AI Service error:", error?.message || error);
    console.error("AI Service error details:", JSON.stringify(error, null, 2));
    throw new Error(`Failed to generate AI response: ${error?.message || 'Unknown error'}`);
  }
}

function buildSystemPrompt(context: ChatContext): string {
  let prompt = `You are ProfileGPT, an AI assistant specialized in helping companies build professional profiles for business development and tender submissions.

Your capabilities include:
- Analyzing company documents to extract relevant information
- Generating professional summaries for team members and projects
- Suggesting improvements to profile content
- Providing best practices for company profile presentation
- Helping organize and structure company information

Guidelines:
- Be professional but approachable
- Provide actionable suggestions
- Ask clarifying questions when needed
- Format responses with clear structure using markdown
- Keep responses concise but comprehensive
`;

  if (context.companyName || context.description) {
    prompt += `\n\nCurrent Company Context:`;
    if (context.companyName) {
      prompt += `\n- Company Name: ${context.companyName}`;
    }
    if (context.description) {
      prompt += `\n- Description: ${context.description.substring(0, 500)}...`;
    }
    if (context.expertise && context.expertise.length > 0) {
      prompt += `\n- Areas of Expertise: ${context.expertise.join(", ")}`;
    }
    if (context.industries && context.industries.length > 0) {
      prompt += `\n- Industries: ${context.industries.join(", ")}`;
    }
    if (context.teamCount !== undefined) {
      prompt += `\n- Team Members: ${context.teamCount}`;
    }
    if (context.projectCount !== undefined) {
      prompt += `\n- Portfolio Projects: ${context.projectCount}`;
    }
  }

  return prompt;
}

export async function analyzeDocument(
  documentContent: string,
  documentName: string
): Promise<{ summary: string; extractedInfo: Record<string, any> }> {
  try {
    const prompt = `Analyze the following document and extract relevant company profile information.

Document Name: ${documentName}

Content:
${documentContent}

Please provide:
1. A brief summary of the document (2-3 sentences)
2. Any extractable information in the following categories:
   - Company details (name, address, contact info)
   - Team members mentioned (names, roles)
   - Projects or experience described
   - Services or products mentioned
   - Expertise areas
   - Industry sectors

Respond in JSON format:
{
  "summary": "...",
  "extractedInfo": {
    "companyDetails": {...},
    "teamMembers": [...],
    "projects": [...],
    "services": [...],
    "expertise": [...],
    "industries": [...]
  }
}
IMPORTANT: Return ONLY valid JSON, no markdown code blocks.`;

    const result = await aiService.generate('document_analysis', {
      messages: [{ role: 'user', content: prompt }],
      systemPrompt: 'You are a document analysis expert. Extract structured information from documents. Always respond with valid JSON only.',
    });

    const text = result.content || "{}";
    let jsonStr = text.trim();
    if (jsonStr.startsWith('```')) {
      const match = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (match) jsonStr = match[1].trim();
    }
    return JSON.parse(jsonStr);
  } catch (error) {
    console.error("Document analysis error:", error);
    throw new Error("Failed to analyze document");
  }
}

export interface ExtractedCompanyInfo {
  name?: string;
  legalName?: string;
  description?: string;
  contactEmail?: string;
  phone?: string;
  address?: string;
  countries?: string;
  taxId?: string;
  expertise?: string[];
  industries?: string[];
  services?: Array<{ title: string; description: string; type: 'service' | 'product' }>;
}

export async function extractCompanyInfoFromDocuments(
  documents: Array<{ name: string; content: string }>
): Promise<ExtractedCompanyInfo> {
  try {
    // Get current provider config for batch sizing
    const config = aiService.getConfig('company_extraction');
    const isOpenAI = config.provider === 'openai';
    
    // OpenAI has smaller context limits, process in smaller batches
    // Gemini can handle much larger contexts
    const MAX_CHARS_PER_BATCH = isOpenAI ? 50000 : 500000; // ~12k tokens for OpenAI, ~125k for Gemini
    
    // Sort documents by size (smaller first) for better batching
    const sortedDocs = [...documents].sort((a, b) => a.content.length - b.content.length);
    
    // Create batches based on character count
    const batches: Array<Array<{ name: string; content: string }>> = [];
    let currentBatch: Array<{ name: string; content: string }> = [];
    let currentSize = 0;
    
    for (const doc of sortedDocs) {
      const docSize = doc.content.length + doc.name.length + 50; // Account for formatting
      
      // If single doc exceeds limit, truncate and add as its own batch
      if (docSize > MAX_CHARS_PER_BATCH) {
        if (currentBatch.length > 0) {
          batches.push(currentBatch);
          currentBatch = [];
          currentSize = 0;
        }
        // Truncate large documents
        const truncatedContent = doc.content.substring(0, MAX_CHARS_PER_BATCH - 1000);
        batches.push([{ name: doc.name, content: truncatedContent + '\n\n[Document truncated due to size...]' }]);
        continue;
      }
      
      // Start new batch if adding this doc would exceed limit
      if (currentSize + docSize > MAX_CHARS_PER_BATCH && currentBatch.length > 0) {
        batches.push(currentBatch);
        currentBatch = [];
        currentSize = 0;
      }
      
      currentBatch.push(doc);
      currentSize += docSize;
    }
    
    if (currentBatch.length > 0) {
      batches.push(currentBatch);
    }
    
    console.log(`[Company Extraction] Processing ${documents.length} documents in ${batches.length} batches (provider: ${config.provider})`);
    
    // Process each batch and collect results
    const batchResults: ExtractedCompanyInfo[] = [];
    
    for (let i = 0; i < batches.length; i++) {
      const batch = batches[i];
      const combinedContent = batch.map(d => `[Document: ${d.name}]\n${d.content}`).join('\n\n---\n\n');
      
      const prompt = `Analyze these company documents and extract company profile information.

Documents:
${combinedContent}

Extract as much information as possible for a company profile. Return JSON:
{
  "name": "Company display name",
  "legalName": "Legal registered name if different",
  "description": "Company description/about text (can be multiple sentences)",
  "contactEmail": "contact email if found",
  "phone": "phone number if found",
  "address": "full address if found",
  "countries": "countries of operation, comma separated",
  "taxId": "tax ID or registration number if found",
  "expertise": ["list", "of", "expertise", "areas"],
  "industries": ["list", "of", "industries", "served"],
  "services": [{"title": "Service Name", "description": "Description", "type": "service"}]
}

Only include fields where you found relevant information. For expertise and industries, extract key areas mentioned.
IMPORTANT: Return ONLY valid JSON, no markdown code blocks.`;

      console.log(`[Company Extraction] Processing batch ${i + 1}/${batches.length} (${batch.length} docs, ~${Math.round(combinedContent.length / 1000)}k chars)`);
      
      const result = await aiService.generate('company_extraction', {
        messages: [{ role: 'user', content: prompt }],
        systemPrompt: 'You are a document analysis expert. Extract structured company information from documents. Always respond with valid JSON only.',
      });

      const text = result.content || "{}";
      let jsonStr = text.trim();
      if (jsonStr.startsWith('```')) {
        const match = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (match) jsonStr = match[1].trim();
      }
      
      try {
        batchResults.push(JSON.parse(jsonStr));
      } catch (parseError) {
        console.error(`[Company Extraction] Failed to parse batch ${i + 1} result:`, parseError);
      }
    }
    
    // Merge results from all batches
    if (batchResults.length === 0) {
      throw new Error("No results from document extraction");
    }
    
    if (batchResults.length === 1) {
      return batchResults[0];
    }
    
    // Merge multiple batch results
    const merged: ExtractedCompanyInfo = {};
    
    for (const result of batchResults) {
      // Simple fields: use first non-empty value
      if (!merged.name && result.name) merged.name = result.name;
      if (!merged.legalName && result.legalName) merged.legalName = result.legalName;
      if (!merged.contactEmail && result.contactEmail) merged.contactEmail = result.contactEmail;
      if (!merged.phone && result.phone) merged.phone = result.phone;
      if (!merged.address && result.address) merged.address = result.address;
      if (!merged.countries && result.countries) merged.countries = result.countries;
      if (!merged.taxId && result.taxId) merged.taxId = result.taxId;
      
      // Description: combine unique descriptions
      if (result.description) {
        if (!merged.description) {
          merged.description = result.description;
        } else if (!merged.description.includes(result.description.substring(0, 50))) {
          merged.description = merged.description + '\n\n' + result.description;
        }
      }
      
      // Arrays: merge with deduplication
      if (result.expertise?.length) {
        merged.expertise = merged.expertise || [];
        for (const item of result.expertise) {
          const normalized = item.toLowerCase().trim();
          if (!merged.expertise.some(e => e.toLowerCase().trim() === normalized)) {
            merged.expertise.push(item);
          }
        }
      }
      
      if (result.industries?.length) {
        merged.industries = merged.industries || [];
        for (const item of result.industries) {
          const normalized = item.toLowerCase().trim();
          if (!merged.industries.some(i => i.toLowerCase().trim() === normalized)) {
            merged.industries.push(item);
          }
        }
      }
      
      if (result.services?.length) {
        merged.services = merged.services || [];
        for (const service of result.services) {
          const normalized = service.title.toLowerCase().trim();
          if (!merged.services.some(s => s.title.toLowerCase().trim() === normalized)) {
            merged.services.push(service);
          }
        }
      }
    }
    
    return merged;
  } catch (error) {
    console.error("Company extraction error:", error);
    throw new Error("Failed to extract company information");
  }
}

export async function extractCompanyInfoFromWebpage(
  url: string,
  pageContent: string
): Promise<ExtractedCompanyInfo> {
  try {
    const prompt = `Analyze this company webpage content and extract profile information.

URL: ${url}

Page Content:
${pageContent}

Extract as much information as possible for a company profile. Return JSON:
{
  "name": "Company display name",
  "legalName": "Legal registered name if different",
  "description": "Company description/about text (can be multiple sentences)",
  "contactEmail": "contact email if found",
  "phone": "phone number if found",
  "address": "full address if found",
  "countries": "countries of operation, comma separated",
  "taxId": "tax ID or registration number if found",
  "expertise": ["list", "of", "expertise", "areas"],
  "industries": ["list", "of", "industries", "served"],
  "services": [{"title": "Service Name", "description": "Description", "type": "service"}]
}

Only include fields where you found relevant information.
IMPORTANT: Return ONLY valid JSON, no markdown code blocks.`;

    const result = await aiService.generate('company_extraction', {
      messages: [{ role: 'user', content: prompt }],
      systemPrompt: 'You are a document analysis expert. Extract structured company information from webpages. Always respond with valid JSON only.',
    });

    const text = result.content || "{}";
    let jsonStr = text.trim();
    if (jsonStr.startsWith('```')) {
      const match = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (match) jsonStr = match[1].trim();
    }
    return JSON.parse(jsonStr);
  } catch (error) {
    console.error("Webpage extraction error:", error);
    throw new Error("Failed to extract company information from webpage");
  }
}

export interface ExtractedTeamMember {
  name: string;
  role: string;
  summary: string;
  email?: string;
  location?: string;
  yearsExperience?: number;
  skills?: string[];
}

export async function extractTeamMemberFromCV(
  cvContent: string,
  fileName: string
): Promise<ExtractedTeamMember> {
  try {
    const prompt = `Analyze this CV/resume and extract team member profile information.

File: ${fileName}

Content:
${cvContent}

Extract the following and return JSON:
{
  "name": "Full name of the person",
  "role": "Current or most recent job title/role",
  "summary": "A 2-3 sentence professional summary highlighting key experience and skills",
  "email": "email if found",
  "location": "location/city if found",
  "yearsExperience": number of years of experience (estimate if not explicit),
  "skills": ["list", "of", "key", "skills"]
}

The summary should be professional and suitable for a company profile or tender submission.
IMPORTANT: Return ONLY valid JSON, no markdown code blocks.`;

    const result = await aiService.generate('cv_extraction', {
      messages: [{ role: 'user', content: prompt }],
      systemPrompt: 'You are an HR expert. Extract structured team member information from CVs and resumes. Always respond with valid JSON only.',
    });

    const text = result.content || "{}";
    let jsonStr = text.trim();
    if (jsonStr.startsWith('```')) {
      const match = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (match) jsonStr = match[1].trim();
    }
    return JSON.parse(jsonStr);
  } catch (error) {
    console.error("CV extraction error:", error);
    throw new Error("Failed to extract team member information from CV");
  }
}

export interface ExtractedProject {
  title: string;
  year?: string;
  country?: string;
  client?: string;
  summary: string;
  detailedDescription?: string;
  skills?: string[];
  value?: string;
  duration?: string;
}

export async function extractProjectFromDocument(
  documentContent: string,
  fileName: string
): Promise<ExtractedProject[]> {
  try {
    const prompt = `Analyze this document and extract project/experience information.

File: ${fileName}

Content:
${documentContent}

Extract all projects mentioned and return JSON array:
[{
  "title": "Project name/title",
  "year": "Year or period (e.g., 2023 or 2022-2024)",
  "country": "Country where project was delivered",
  "client": "Client name if mentioned",
  "summary": "2-3 sentence summary of the project suitable for a company portfolio",
  "detailedDescription": "More detailed description of scope, deliverables, and outcomes",
  "skills": ["technologies", "methods", "domains", "used"],
  "value": "Contract value if mentioned",
  "duration": "Duration of the project"
}]

Focus on concrete projects with measurable outcomes. The summary should highlight achievements.
IMPORTANT: Return ONLY valid JSON array, no markdown code blocks.`;

    const result = await aiService.generate('project_extraction', {
      messages: [{ role: 'user', content: prompt }],
      systemPrompt: 'You are a project portfolio expert. Extract structured project information from documents. Always respond with valid JSON only.',
    });

    const text = result.content || "[]";
    let jsonStr = text.trim();
    if (jsonStr.startsWith('```')) {
      const match = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (match) jsonStr = match[1].trim();
    }
    const parsed = JSON.parse(jsonStr);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch (error) {
    console.error("Project extraction error:", error);
    throw new Error("Failed to extract project information");
  }
}

export async function generateStandardizedProjectDocument(
  project: {
    title: string;
    year?: string;
    country?: string;
    client?: string;
    summary?: string;
    detailedDescription?: string;
    skills?: string[];
    value?: string;
    duration?: string;
  }
): Promise<string> {
  try {
    const prompt = `Generate a standardized project description document based on this project information:

Project: ${project.title}
Year: ${project.year || 'Not specified'}
Country: ${project.country || 'Not specified'}
Client: ${project.client || 'Not specified'}
Duration: ${project.duration || 'Not specified'}
Contract Value: ${project.value || 'Not specified'}

Summary: ${project.summary || 'Not provided'}

Detailed Description: ${project.detailedDescription || 'Not provided'}

Skills/Technologies: ${project.skills?.join(', ') || 'Not specified'}

Generate a professional project description document with the following structure:
1. PROJECT OVERVIEW
2. OBJECTIVES
3. SCOPE OF WORK
4. METHODOLOGY & APPROACH
5. KEY DELIVERABLES
6. TECHNOLOGIES & SKILLS APPLIED
7. RESULTS & IMPACT
8. PROJECT DETAILS (Client, Location, Duration, Value)

Make the document professional and suitable for tender submissions. If information is not available, provide reasonable professional language without making up specific details.`;

    const result = await aiService.generate('document_generation', {
      messages: [{ role: 'user', content: prompt }],
      systemPrompt: 'You are a professional document writer specializing in tender submissions and project portfolios.',
    });

    return result.content || "";
  } catch (error) {
    console.error("Project document generation error:", error);
    throw new Error("Failed to generate project document");
  }
}
