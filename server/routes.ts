import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { generateChatResponse, analyzeDocument } from "./gemini";
import { 
  analyzeDocumentWithAI,
  chunkDocument,
  extractTextFromDocument,
  generateTeamMemberSummary,
  generateProjectSummary,
  extractSkillsFromText,
} from "./document-processor";
import {
  semanticSearch,
  storeEmbedding,
  findRelatedEntities,
  getEmbeddingStats,
} from "./embeddings";
import { sendValidationEmail } from "./email";
import { 
  profileUpdateSchema, 
  chatRequestSchema, 
  documentAnalysisSchema,
  AI_TASK_TYPES,
  AI_PROVIDERS,
  AI_MODELS,
  MODEL_PRICING,
  insertAiSettingsSchema,
} from "@shared/schema";
import { aiService } from "./ai-provider";
import { fromZodError } from "zod-validation-error";
import { z } from "zod";
import crypto from "crypto";

// ============================================================================
// ASYNC JOB MANAGER FOR BULK ANALYSIS
// ============================================================================
interface AnalysisConfig {
  unitOfAnalysis: string;
  description?: string;
  format?: string;
}

interface BulkAnalysisJob {
  id: string;
  projectId: number;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';
  progress: string;
  attachments: any[];
  analysisConfigs: AnalysisConfig[];
  result?: {
    deliverables: number;
    submissionRequirements: number;
    clarifications: number;
    documentsStored: number;
    extractedAnalysis?: Record<string, string>;
  };
  error?: string;
  createdAt: number;
}

const bulkAnalysisJobs = new Map<string, BulkAnalysisJob>();

// Clean up old jobs periodically (keep for 1 hour)
setInterval(() => {
  const oneHourAgo = Date.now() - 3600000;
  for (const [id, job] of bulkAnalysisJobs.entries()) {
    if (job.createdAt < oneHourAgo) {
      bulkAnalysisJobs.delete(id);
    }
  }
}, 300000); // Every 5 minutes

// Validation schemas for new endpoints
const documentUploadSchema = z.object({
  name: z.string().min(1),
  type: z.string(),
  content: z.string(),
  category: z.string().optional(),
  sectionId: z.number().int().optional(),
});

const teamMemberSchema = z.object({
  name: z.string().min(1),
  role: z.string().min(1),
  summary: z.string().optional(),
  email: z.string().email().optional(),
  location: z.string().optional(),
});

const projectSchema = z.object({
  title: z.string().min(1),
  year: z.string().optional(),
  country: z.string().optional(),
  client: z.string().optional(),
  summary: z.string().optional(),
  detailedDescription: z.string().optional(),
  validationStatus: z.enum(['validated', 'semi-validated', 'not-validated']).optional(),
});

// Valid entity types for semantic search
const validEntityTypes = ['document', 'document_chunk', 'team_member', 'project', 'skill'] as const;

const searchSchema = z.object({
  query: z.string().min(1).max(2000),
  entityTypes: z.array(z.enum(validEntityTypes)).optional(),
  limit: z.number().int().min(1).max(100).optional().default(10),
});

const embeddingEntityTypeSchema = z.enum(['document', 'team_member', 'project']);
const batchEmbeddingTypeSchema = z.enum(['documents', 'team', 'projects']);

// Validation schemas for experience validation
const testimonialRequestSchema = z.object({
  clientEmail: z.string().email(),
  clientName: z.string().min(1),
});

const validationDocumentSchema = z.object({
  documentId: z.number().int(),
  documentType: z.enum(['contract', 'proposal', 'report', 'correspondence', 'other']).optional(),
});

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  // ============================================================================
  // INITIALIZE AI SETTINGS FROM DATABASE
  // ============================================================================
  try {
    await storage.initializeDefaultAiSettings();
    const settings = await storage.getAllAiSettings();
    for (const setting of settings) {
      aiService.setConfig(setting.taskType as any, {
        provider: setting.provider as any,
        model: setting.model,
        temperature: parseFloat(setting.temperature || '0.7'),
        maxTokens: setting.maxTokens || 4096,
      });
    }
    console.log(`[AI] Loaded ${settings.length} AI settings from database`);
  } catch (error) {
    console.error("[AI] Failed to load AI settings from database:", error);
  }
  
  // ============================================================================
  // PROFILE ENDPOINTS
  // ============================================================================
  
  app.get("/api/profile", async (req, res) => {
    try {
      const profile = await storage.getProfile();
      res.json(profile);
    } catch (error) {
      console.error("Profile fetch error:", error);
      res.status(500).json({ error: "Failed to fetch profile" });
    }
  });

  app.patch("/api/profile", async (req, res) => {
    try {
      const parseResult = profileUpdateSchema.safeParse(req.body);
      if (!parseResult.success) {
        const readableError = fromZodError(parseResult.error);
        return res.status(400).json({ error: readableError.message });
      }
      
      const updates = parseResult.data;
      const profile = await storage.updateProfile(updates);
      res.json(profile);
    } catch (error) {
      console.error("Profile update error:", error);
      res.status(500).json({ error: "Failed to update profile" });
    }
  });

  // ============================================================================
  // TEAM MEMBER ENDPOINTS
  // ============================================================================

  app.get("/api/team", async (req, res) => {
    try {
      const company = await storage.getOrCreateDefaultCompany();
      const team = await storage.getTeamMembers(company.id);
      res.json(team);
    } catch (error) {
      console.error("Team fetch error:", error);
      res.status(500).json({ error: "Failed to fetch team" });
    }
  });

  app.post("/api/team", async (req, res) => {
    try {
      const parseResult = teamMemberSchema.safeParse(req.body);
      if (!parseResult.success) {
        const readableError = fromZodError(parseResult.error);
        return res.status(400).json({ error: readableError.message });
      }
      
      const company = await storage.getOrCreateDefaultCompany();
      const member = await storage.createTeamMember({
        companyId: company.id,
        ...parseResult.data,
        summary: parseResult.data.summary || "",
      });
      res.json(member);
    } catch (error) {
      console.error("Team member create error:", error);
      res.status(500).json({ error: "Failed to create team member" });
    }
  });

  app.patch("/api/team/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const parseResult = teamMemberSchema.partial().safeParse(req.body);
      if (!parseResult.success) {
        const readableError = fromZodError(parseResult.error);
        return res.status(400).json({ error: readableError.message });
      }
      const member = await storage.updateTeamMember(id, parseResult.data);
      res.json(member);
    } catch (error) {
      console.error("Team member update error:", error);
      res.status(500).json({ error: "Failed to update team member" });
    }
  });

  app.delete("/api/team/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      await storage.deleteTeamMember(id);
      res.json({ success: true });
    } catch (error) {
      console.error("Team member delete error:", error);
      res.status(500).json({ error: "Failed to delete team member" });
    }
  });

  // Generate summary for a team member based on documents
  app.post("/api/team/:id/generate-summary", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const member = await storage.getTeamMember(id);
      if (!member) {
        return res.status(404).json({ error: "Team member not found" });
      }

      // Get documents linked to this team member
      // For now, use empty array - documents will be linked later
      const summary = await generateTeamMemberSummary(member.name, member.role, []);
      
      const updated = await storage.updateTeamMember(id, { summary });
      res.json(updated);
    } catch (error) {
      console.error("Summary generation error:", error);
      res.status(500).json({ error: "Failed to generate summary" });
    }
  });

  // ============================================================================
  // PROJECT ENDPOINTS
  // ============================================================================

  app.get("/api/projects", async (req, res) => {
    try {
      const company = await storage.getOrCreateDefaultCompany();
      const projects = await storage.getProjects(company.id);
      res.json(projects);
    } catch (error) {
      console.error("Projects fetch error:", error);
      res.status(500).json({ error: "Failed to fetch projects" });
    }
  });

  app.post("/api/projects", async (req, res) => {
    try {
      const parseResult = projectSchema.safeParse(req.body);
      if (!parseResult.success) {
        const readableError = fromZodError(parseResult.error);
        return res.status(400).json({ error: readableError.message });
      }
      
      const company = await storage.getOrCreateDefaultCompany();
      const project = await storage.createProject({
        companyId: company.id,
        ...parseResult.data,
      });
      res.json(project);
    } catch (error) {
      console.error("Project create error:", error);
      res.status(500).json({ error: "Failed to create project" });
    }
  });

  app.patch("/api/projects/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const parseResult = projectSchema.partial().safeParse(req.body);
      if (!parseResult.success) {
        const readableError = fromZodError(parseResult.error);
        return res.status(400).json({ error: readableError.message });
      }
      const project = await storage.updateProject(id, parseResult.data);
      res.json(project);
    } catch (error) {
      console.error("Project update error:", error);
      res.status(500).json({ error: "Failed to update project" });
    }
  });

  app.delete("/api/projects/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      await storage.deleteProject(id);
      res.json({ success: true });
    } catch (error) {
      console.error("Project delete error:", error);
      res.status(500).json({ error: "Failed to delete project" });
    }
  });

  // Generate summary for a project based on documents
  app.post("/api/projects/:id/generate-summary", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const project = await storage.getProject(id);
      if (!project) {
        return res.status(404).json({ error: "Project not found" });
      }

      const summary = await generateProjectSummary(
        project.title, 
        project.year || "", 
        project.country || "", 
        []
      );
      
      const updated = await storage.updateProject(id, { summary });
      res.json(updated);
    } catch (error) {
      console.error("Summary generation error:", error);
      res.status(500).json({ error: "Failed to generate summary" });
    }
  });

  // ============================================================================
  // DOCUMENT ENDPOINTS
  // ============================================================================

  app.get("/api/documents", async (req, res) => {
    try {
      const company = await storage.getOrCreateDefaultCompany();
      const documents = await storage.getDocuments(company.id);
      res.json(documents);
    } catch (error) {
      console.error("Documents fetch error:", error);
      res.status(500).json({ error: "Failed to fetch documents" });
    }
  });

  app.post("/api/documents", async (req, res) => {
    try {
      const parseResult = documentUploadSchema.safeParse(req.body);
      if (!parseResult.success) {
        const readableError = fromZodError(parseResult.error);
        return res.status(400).json({ error: readableError.message });
      }
      
      const { name, type, content, category, sectionId } = parseResult.data;
      const company = await storage.getOrCreateDefaultCompany();
      
      // Extract text content
      const textContent = extractTextFromDocument(content, type);
      
      // Create document record
      const doc = await storage.createDocument({
        companyId: company.id,
        name,
        type,
        content: textContent,
        category: category || 'other',
        isProcessed: false,
      });
      
      // Link to section if provided
      if (sectionId) {
        await storage.linkDocumentToSection(sectionId, doc.id);
      }
      
      res.json(doc);
    } catch (error) {
      console.error("Document upload error:", error);
      res.status(500).json({ error: "Failed to upload document" });
    }
  });

  // Analyze a document with AI and auto-link to entities
  app.post("/api/documents/:id/analyze", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const doc = await storage.getDocument(id);
      if (!doc) {
        return res.status(404).json({ error: "Document not found" });
      }

      const company = await storage.getOrCreateDefaultCompany();
      
      // Get existing context for better matching
      const existingSkills = await storage.getCompanySkills(company.id);
      const teamMembers = await storage.getTeamMembers(company.id);
      const projects = await storage.getProjects(company.id);

      // Analyze document
      const analysis = await analyzeDocumentWithAI(
        doc.content || "",
        doc.name,
        {
          existingSkills: existingSkills.map(s => s.name),
          existingTeamMembers: teamMembers.map(t => t.name),
          existingProjects: projects.map(p => p.title),
        }
      );

      // Update document with analysis
      await storage.updateDocument(id, {
        aiSummary: analysis.summary,
        category: analysis.suggestedCategory,
        isProcessed: true,
        metadata: analysis as any,
      });

      const linkedEntities = {
        skills: [] as string[],
        projects: [] as string[],
        teamMembers: [] as string[],
      };

      // Auto-link to suggested skills
      const allSuggestedSkills = [...analysis.entities.skills, ...analysis.suggestedLinks.skills];
      for (const skillName of allSuggestedSkills) {
        if (skillName && skillName.trim()) {
          const skill = await storage.getOrCreateSkill(skillName.trim());
          await storage.linkSkillToCompany(company.id, skill.id);
          linkedEntities.skills.push(skillName);
        }
      }

      // Auto-link to matching projects
      for (const projectName of analysis.suggestedLinks.projects) {
        const matchedProject = projects.find(p => 
          p.title.toLowerCase().includes(projectName.toLowerCase()) ||
          projectName.toLowerCase().includes(p.title.toLowerCase())
        );
        if (matchedProject) {
          await storage.linkDocumentToProject(matchedProject.id, id);
          linkedEntities.projects.push(matchedProject.title);
          console.log(`Auto-linked document ${doc.name} to project ${matchedProject.title}`);
        }
      }

      // Auto-link to matching team members
      for (const memberName of analysis.suggestedLinks.teamMembers) {
        const matchedMember = teamMembers.find(m => 
          m.name.toLowerCase().includes(memberName.toLowerCase()) ||
          memberName.toLowerCase().includes(m.name.toLowerCase())
        );
        if (matchedMember) {
          await storage.linkDocumentToTeamMember(matchedMember.id, id);
          linkedEntities.teamMembers.push(matchedMember.name);
          console.log(`Auto-linked document ${doc.name} to team member ${matchedMember.name}`);
        }
      }

      // Chunk document for future embeddings
      const chunks = chunkDocument(doc.content || "");
      
      res.json({
        document: await storage.getDocument(id),
        analysis,
        chunks: chunks.length,
        linkedEntities,
      });
    } catch (error) {
      console.error("Document analysis error:", error);
      res.status(500).json({ error: "Failed to analyze document" });
    }
  });

  app.delete("/api/documents/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      await storage.deleteDocument(id);
      res.json({ success: true });
    } catch (error) {
      console.error("Document delete error:", error);
      res.status(500).json({ error: "Failed to delete document" });
    }
  });

  // Link document to project
  app.post("/api/documents/:documentId/link/project/:projectId", async (req, res) => {
    try {
      const documentId = parseInt(req.params.documentId);
      const projectId = parseInt(req.params.projectId);
      await storage.linkDocumentToProject(projectId, documentId);
      res.json({ success: true });
    } catch (error) {
      console.error("Link error:", error);
      res.status(500).json({ error: "Failed to link document to project" });
    }
  });

  // Link document to team member
  app.post("/api/documents/:documentId/link/team/:teamMemberId", async (req, res) => {
    try {
      const documentId = parseInt(req.params.documentId);
      const teamMemberId = parseInt(req.params.teamMemberId);
      await storage.linkDocumentToTeamMember(teamMemberId, documentId);
      res.json({ success: true });
    } catch (error) {
      console.error("Link error:", error);
      res.status(500).json({ error: "Failed to link document to team member" });
    }
  });

  // ============================================================================
  // REFERENCE SECTIONS ENDPOINTS
  // ============================================================================

  app.get("/api/reference-sections", async (req, res) => {
    try {
      const company = await storage.getOrCreateDefaultCompany();
      const sections = await storage.getReferenceSections(company.id);
      res.json(sections);
    } catch (error) {
      console.error("Reference sections fetch error:", error);
      res.status(500).json({ error: "Failed to fetch reference sections" });
    }
  });

  app.post("/api/reference-sections", async (req, res) => {
    try {
      const schema = z.object({
        title: z.string().min(1).max(100),
        description: z.string().optional(),
      });
      
      const parseResult = schema.safeParse(req.body);
      if (!parseResult.success) {
        const readableError = fromZodError(parseResult.error);
        return res.status(400).json({ error: readableError.message });
      }
      
      const company = await storage.getOrCreateDefaultCompany();
      const section = await storage.createReferenceSection({
        companyId: company.id,
        title: parseResult.data.title,
        description: parseResult.data.description,
      });
      res.json(section);
    } catch (error) {
      console.error("Reference section create error:", error);
      res.status(500).json({ error: "Failed to create reference section" });
    }
  });

  app.delete("/api/reference-sections/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      await storage.deleteReferenceSection(id);
      res.json({ success: true });
    } catch (error) {
      console.error("Reference section delete error:", error);
      res.status(500).json({ error: "Failed to delete reference section" });
    }
  });

  // Get documents by category
  app.get("/api/documents/category/:category", async (req, res) => {
    try {
      const company = await storage.getOrCreateDefaultCompany();
      const documents = await storage.getDocumentsByCategory(company.id, req.params.category);
      res.json(documents);
    } catch (error) {
      console.error("Documents by category fetch error:", error);
      res.status(500).json({ error: "Failed to fetch documents" });
    }
  });

  // Get documents by section
  app.get("/api/reference-sections/:id/documents", async (req, res) => {
    try {
      const sectionId = parseInt(req.params.id);
      const documents = await storage.getDocumentsBySection(sectionId);
      res.json(documents);
    } catch (error) {
      console.error("Documents by section fetch error:", error);
      res.status(500).json({ error: "Failed to fetch documents" });
    }
  });

  // ============================================================================
  // SKILLS & INDUSTRIES ENDPOINTS
  // ============================================================================

  app.get("/api/skills", async (req, res) => {
    try {
      const skills = await storage.getSkills();
      res.json(skills);
    } catch (error) {
      console.error("Skills fetch error:", error);
      res.status(500).json({ error: "Failed to fetch skills" });
    }
  });

  app.get("/api/industries", async (req, res) => {
    try {
      const industries = await storage.getIndustries();
      res.json(industries);
    } catch (error) {
      console.error("Industries fetch error:", error);
      res.status(500).json({ error: "Failed to fetch industries" });
    }
  });

  // Extract skills from text using AI
  app.post("/api/skills/extract", async (req, res) => {
    try {
      const { text } = req.body;
      if (!text) {
        return res.status(400).json({ error: "Text required" });
      }
      
      const skills = await extractSkillsFromText(text);
      res.json({ skills });
    } catch (error) {
      console.error("Skill extraction error:", error);
      res.status(500).json({ error: "Failed to extract skills" });
    }
  });

  // ============================================================================
  // CHAT ENDPOINTS
  // ============================================================================

  app.post("/api/chat", async (req, res) => {
    try {
      const parseResult = chatRequestSchema.safeParse(req.body);
      if (!parseResult.success) {
        const readableError = fromZodError(parseResult.error);
        return res.status(400).json({ error: readableError.message });
      }
      
      const { message, attachments, context } = parseResult.data;
      
      if (!message && (!attachments || attachments.length === 0)) {
        return res.status(400).json({ error: "Message or attachments required" });
      }

      // Store user message
      await storage.addChatMessage({
        role: "user",
        content: message || "",
        attachments: attachments?.map((a) => ({
          name: a.name,
          type: a.type,
          url: "",
        })),
      });

      // Generate AI response
      const responseText = await generateChatResponse(
        message || "Please analyze the attached files.",
        attachments?.map(a => ({ ...a, content: a.content || "" })) || [],
        context || {}
      );

      // Store AI response
      await storage.addChatMessage({
        role: "model",
        content: responseText,
      });

      res.json({ response: responseText });
    } catch (error: any) {
      console.error("Chat API error:", error);
      res.status(500).json({ error: error.message || "Failed to process chat request" });
    }
  });

  app.get("/api/chat/history", async (req, res) => {
    try {
      const history = await storage.getChatHistory();
      // Transform to legacy format for frontend compatibility
      const formattedHistory = history.map(msg => ({
        id: String(msg.id),
        role: msg.role,
        text: msg.content,
        timestamp: msg.createdAt.getTime(),
        attachments: msg.attachments as Array<{ name: string; type: string; url: string }> | undefined,
      }));
      res.json({ history: formattedHistory });
    } catch (error) {
      console.error("Chat history error:", error);
      res.status(500).json({ error: "Failed to fetch chat history" });
    }
  });

  app.delete("/api/chat/history", async (req, res) => {
    try {
      await storage.clearChatHistory();
      res.json({ success: true });
    } catch (error) {
      console.error("Clear chat error:", error);
      res.status(500).json({ error: "Failed to clear chat history" });
    }
  });

  // ============================================================================
  // LEGACY DOCUMENT ANALYSIS (for ProfileGPT)
  // ============================================================================

  app.post("/api/analyze-document", async (req, res) => {
    try {
      const parseResult = documentAnalysisSchema.safeParse(req.body);
      if (!parseResult.success) {
        const readableError = fromZodError(parseResult.error);
        return res.status(400).json({ error: readableError.message });
      }
      
      const { content, fileName } = parseResult.data;
      const analysis = await analyzeDocument(content, fileName);
      res.json(analysis);
    } catch (error: any) {
      console.error("Document analysis error:", error);
      res.status(500).json({ error: error.message || "Failed to analyze document" });
    }
  });

  // ============================================================================
  // AI BUILD ENDPOINTS - Extract info from documents/webpages
  // ============================================================================

  // Extract company info from documents
  app.post("/api/ai/extract-company", async (req, res) => {
    try {
      const schema = z.object({
        documents: z.array(z.object({
          name: z.string(),
          content: z.string(),
        })).min(1).max(10),
      });
      
      const parseResult = schema.safeParse(req.body);
      if (!parseResult.success) {
        const readableError = fromZodError(parseResult.error);
        return res.status(400).json({ error: readableError.message });
      }
      
      const { extractCompanyInfoFromDocuments } = await import("./gemini");
      const extracted = await extractCompanyInfoFromDocuments(parseResult.data.documents);
      res.json(extracted);
    } catch (error: any) {
      console.error("Company extraction error:", error);
      res.status(500).json({ error: error.message || "Failed to extract company information" });
    }
  });

  // Extract company info from webpage URL
  app.post("/api/ai/extract-webpage", async (req, res) => {
    try {
      const schema = z.object({
        url: z.string().url(),
        content: z.string().min(1),
      });
      
      const parseResult = schema.safeParse(req.body);
      if (!parseResult.success) {
        const readableError = fromZodError(parseResult.error);
        return res.status(400).json({ error: readableError.message });
      }
      
      const { extractCompanyInfoFromWebpage } = await import("./gemini");
      const extracted = await extractCompanyInfoFromWebpage(parseResult.data.url, parseResult.data.content);
      res.json(extracted);
    } catch (error: any) {
      console.error("Webpage extraction error:", error);
      res.status(500).json({ error: error.message || "Failed to extract from webpage" });
    }
  });

  // Extract team member from CV
  app.post("/api/ai/extract-cv", async (req, res) => {
    try {
      const schema = z.object({
        fileName: z.string(),
        content: z.string().min(1),
      });
      
      const parseResult = schema.safeParse(req.body);
      if (!parseResult.success) {
        const readableError = fromZodError(parseResult.error);
        return res.status(400).json({ error: readableError.message });
      }
      
      const { extractTeamMemberFromCV } = await import("./gemini");
      const extracted = await extractTeamMemberFromCV(parseResult.data.content, parseResult.data.fileName);
      
      // Create the team member in database
      const company = await storage.getOrCreateDefaultCompany();
      const member = await storage.createTeamMember({
        companyId: company.id,
        name: extracted.name,
        role: extracted.role,
        summary: extracted.summary,
        email: extracted.email,
        location: extracted.location,
        yearsExperience: extracted.yearsExperience,
      });
      
      // Store the CV as a document and link it
      const cvDoc = await storage.createDocument({
        companyId: company.id,
        name: parseResult.data.fileName,
        type: 'cv',
        category: 'cv',
        content: parseResult.data.content,
        aiSummary: extracted.summary,
        isProcessed: true,
      });
      
      await storage.linkDocumentToTeamMember(member.id, cvDoc.id);
      
      // Create skills
      if (extracted.skills) {
        for (const skillName of extracted.skills) {
          const skill = await storage.getOrCreateSkill(skillName);
          await storage.linkSkillToTeamMember(member.id, skill.id);
        }
      }
      
      res.json({ 
        extracted, 
        member,
        documentId: cvDoc.id,
      });
    } catch (error: any) {
      console.error("CV extraction error:", error);
      res.status(500).json({ error: error.message || "Failed to extract from CV" });
    }
  });

  // Bulk extract team members from CVs
  app.post("/api/ai/extract-cvs-bulk", async (req, res) => {
    try {
      const schema = z.object({
        files: z.array(z.object({
          fileName: z.string(),
          content: z.string().min(1),
        })).min(1).max(20),
      });
      
      const parseResult = schema.safeParse(req.body);
      if (!parseResult.success) {
        const readableError = fromZodError(parseResult.error);
        return res.status(400).json({ error: readableError.message });
      }
      
      const { extractTeamMemberFromCV } = await import("./gemini");
      const company = await storage.getOrCreateDefaultCompany();
      
      const results = [];
      for (const file of parseResult.data.files) {
        try {
          const extracted = await extractTeamMemberFromCV(file.content, file.fileName);
          
          const member = await storage.createTeamMember({
            companyId: company.id,
            name: extracted.name,
            role: extracted.role,
            summary: extracted.summary,
            email: extracted.email,
            location: extracted.location,
            yearsExperience: extracted.yearsExperience,
          });
          
          const cvDoc = await storage.createDocument({
            companyId: company.id,
            name: file.fileName,
            type: 'cv',
            category: 'cv',
            content: file.content,
            aiSummary: extracted.summary,
            isProcessed: true,
          });
          
          await storage.linkDocumentToTeamMember(member.id, cvDoc.id);
          
          if (extracted.skills) {
            for (const skillName of extracted.skills) {
              const skill = await storage.getOrCreateSkill(skillName);
              await storage.linkSkillToTeamMember(member.id, skill.id);
            }
          }
          
          results.push({ success: true, fileName: file.fileName, member, extracted });
        } catch (err: any) {
          results.push({ success: false, fileName: file.fileName, error: err.message });
        }
      }
      
      res.json({ results });
    } catch (error: any) {
      console.error("Bulk CV extraction error:", error);
      res.status(500).json({ error: error.message || "Failed to extract from CVs" });
    }
  });

  // Extract projects from documents
  app.post("/api/ai/extract-projects", async (req, res) => {
    try {
      const schema = z.object({
        documents: z.array(z.object({
          fileName: z.string(),
          content: z.string().min(1),
        })).min(1).max(10),
      });
      
      const parseResult = schema.safeParse(req.body);
      if (!parseResult.success) {
        const readableError = fromZodError(parseResult.error);
        return res.status(400).json({ error: readableError.message });
      }
      
      const { extractProjectFromDocument } = await import("./gemini");
      const company = await storage.getOrCreateDefaultCompany();
      
      const allProjects = [];
      for (const doc of parseResult.data.documents) {
        const extracted = await extractProjectFromDocument(doc.content, doc.fileName);
        
        for (const proj of extracted) {
          const project = await storage.createProject({
            companyId: company.id,
            title: proj.title,
            year: proj.year,
            country: proj.country,
            client: proj.client,
            summary: proj.summary,
            detailedDescription: proj.detailedDescription,
            contractValue: proj.value,
            duration: proj.duration,
            validationStatus: 'not-validated',
          });
          
          // Store source document and link
          const sourceDoc = await storage.createDocument({
            companyId: company.id,
            name: doc.fileName,
            type: 'project',
            category: 'project',
            content: doc.content,
            aiSummary: proj.summary,
            isProcessed: true,
          });
          
          await storage.linkDocumentToProject(project.id, sourceDoc.id);
          
          // Create skills from project
          if (proj.skills) {
            for (const skillName of proj.skills) {
              const skill = await storage.getOrCreateSkill(skillName);
              await storage.linkSkillToProject(project.id, skill.id);
            }
          }
          
          allProjects.push({ extracted: proj, project, documentId: sourceDoc.id });
        }
      }
      
      res.json({ projects: allProjects });
    } catch (error: any) {
      console.error("Project extraction error:", error);
      res.status(500).json({ error: error.message || "Failed to extract projects" });
    }
  });

  // Generate standardized project document
  app.post("/api/ai/generate-project-doc/:projectId", async (req, res) => {
    try {
      const projectId = parseInt(req.params.projectId);
      if (isNaN(projectId)) {
        return res.status(400).json({ error: "Invalid project ID" });
      }
      
      const project = await storage.getProject(projectId);
      if (!project) {
        return res.status(404).json({ error: "Project not found" });
      }
      
      const { generateStandardizedProjectDocument } = await import("./gemini");
      const document = await generateStandardizedProjectDocument({
        title: project.title,
        year: project.year || undefined,
        country: project.country || undefined,
        client: project.client || undefined,
        summary: project.summary || undefined,
        detailedDescription: project.detailedDescription || undefined,
        value: project.contractValue || undefined,
        duration: project.duration || undefined,
      });
      
      res.json({ document });
    } catch (error: any) {
      console.error("Project doc generation error:", error);
      res.status(500).json({ error: error.message || "Failed to generate project document" });
    }
  });

  // ============================================================================
  // SEMANTIC SEARCH & EMBEDDINGS ENDPOINTS
  // ============================================================================

  // Semantic search across all knowledge
  app.post("/api/search", async (req, res) => {
    try {
      const parseResult = searchSchema.safeParse(req.body);
      if (!parseResult.success) {
        const readableError = fromZodError(parseResult.error);
        return res.status(400).json({ error: readableError.message });
      }
      
      const { query, entityTypes, limit } = parseResult.data;
      
      const results = await semanticSearch(query, {
        entityTypes: entityTypes as string[] | undefined,
        limit,
      });
      
      // Enrich results with entity details
      const enrichedResults = await Promise.all(
        results.map(async (result) => {
          let entity = null;
          
          switch (result.entityType) {
            case "document":
              entity = await storage.getDocument(result.entityId);
              break;
            case "team_member":
              entity = await storage.getTeamMember(result.entityId);
              break;
            case "project":
              entity = await storage.getProject(result.entityId);
              break;
            case "skill":
              const skills = await storage.getSkills();
              entity = skills.find(s => s.id === result.entityId);
              break;
          }
          
          return {
            ...result,
            entity,
          };
        })
      );
      
      res.json({ results: enrichedResults });
    } catch (error) {
      console.error("Semantic search error:", error);
      res.status(500).json({ error: "Failed to perform search" });
    }
  });

  // Generate embedding for a specific entity
  app.post("/api/embeddings/:entityType/:entityId", async (req, res) => {
    try {
      const { entityType, entityId } = req.params;
      
      // Validate entity type
      const typeResult = embeddingEntityTypeSchema.safeParse(entityType);
      if (!typeResult.success) {
        return res.status(400).json({ error: "Invalid entity type. Use: document, team_member, project" });
      }
      
      const id = parseInt(entityId);
      if (isNaN(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid entity ID" });
      }
      
      let content = "";
      
      switch (typeResult.data) {
        case "document": {
          const doc = await storage.getDocument(id);
          if (!doc) return res.status(404).json({ error: "Document not found" });
          content = `${doc.name}\n${doc.aiSummary || ""}\n${doc.content || ""}`;
          break;
        }
        case "team_member": {
          const member = await storage.getTeamMember(id);
          if (!member) return res.status(404).json({ error: "Team member not found" });
          content = `${member.name} - ${member.role}\n${member.summary || ""}`;
          break;
        }
        case "project": {
          const project = await storage.getProject(id);
          if (!project) return res.status(404).json({ error: "Project not found" });
          content = `${project.title}\n${project.client || ""}\n${project.country || ""}\n${project.summary || ""}\n${project.detailedDescription || ""}`;
          break;
        }
      }
      
      await storeEmbedding(entityType, id, content);
      
      res.json({ success: true, entityType, entityId: id });
    } catch (error) {
      console.error("Embedding generation error:", error);
      res.status(500).json({ error: "Failed to generate embedding" });
    }
  });

  // Batch generate embeddings for all entities of a type
  app.post("/api/embeddings/batch/:entityType", async (req, res) => {
    try {
      const { entityType } = req.params;
      
      // Validate entity type
      const typeResult = batchEmbeddingTypeSchema.safeParse(entityType);
      if (!typeResult.success) {
        return res.status(400).json({ error: "Invalid entity type. Use: documents, team, projects" });
      }
      
      const company = await storage.getOrCreateDefaultCompany();
      
      let processed = 0;
      
      switch (typeResult.data) {
        case "documents": {
          const docs = await storage.getDocuments(company.id);
          for (const doc of docs) {
            try {
              const content = `${doc.name}\n${doc.aiSummary || ""}\n${doc.content || ""}`;
              if (content.trim()) {
                await storeEmbedding("document", doc.id, content);
                processed++;
              }
            } catch (e) {
              console.error(`Failed to embed document ${doc.id}:`, e);
            }
          }
          break;
        }
        case "team": {
          const members = await storage.getTeamMembers(company.id);
          for (const member of members) {
            try {
              const content = `${member.name} - ${member.role}\n${member.summary || ""}`;
              if (content.trim()) {
                await storeEmbedding("team_member", member.id, content);
                processed++;
              }
            } catch (e) {
              console.error(`Failed to embed team member ${member.id}:`, e);
            }
          }
          break;
        }
        case "projects": {
          const projects = await storage.getProjects(company.id);
          for (const project of projects) {
            try {
              const content = `${project.title}\n${project.client || ""}\n${project.country || ""}\n${project.summary || ""}\n${project.detailedDescription || ""}`;
              if (content.trim()) {
                await storeEmbedding("project", project.id, content);
                processed++;
              }
            } catch (e) {
              console.error(`Failed to embed project ${project.id}:`, e);
            }
          }
          break;
        }
      }
      
      res.json({ success: true, processed });
    } catch (error) {
      console.error("Batch embedding error:", error);
      res.status(500).json({ error: "Failed to generate embeddings" });
    }
  });

  // Get embedding statistics
  app.get("/api/embeddings/stats", async (req, res) => {
    try {
      const stats = await getEmbeddingStats();
      res.json(stats);
    } catch (error) {
      console.error("Embedding stats error:", error);
      res.status(500).json({ error: "Failed to get embedding stats" });
    }
  });

  // Find related entities
  app.get("/api/related/:entityType/:entityId", async (req, res) => {
    try {
      const { entityType, entityId } = req.params;
      const { targetTypes, limit } = req.query;
      
      // Validate entity type
      const typeResult = embeddingEntityTypeSchema.safeParse(entityType);
      if (!typeResult.success) {
        return res.status(400).json({ error: "Invalid entity type. Use: document, team_member, project" });
      }
      
      const id = parseInt(entityId);
      if (isNaN(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid entity ID" });
      }
      
      // Validate limit
      const safeLimit = Math.min(Math.max(1, parseInt(String(limit)) || 5), 100);
      
      // Validate target types if provided
      let safeTargetTypes: string[] | undefined;
      if (targetTypes) {
        safeTargetTypes = String(targetTypes).split(",").filter(t => 
          ['document', 'document_chunk', 'team_member', 'project', 'skill'].includes(t)
        );
      }
      
      const results = await findRelatedEntities(typeResult.data, id, {
        targetTypes: safeTargetTypes,
        limit: safeLimit,
      });
      
      // Enrich with entity details
      const enrichedResults = await Promise.all(
        results.map(async (result) => {
          let entity = null;
          
          switch (result.entityType) {
            case "document":
              entity = await storage.getDocument(result.entityId);
              break;
            case "team_member":
              entity = await storage.getTeamMember(result.entityId);
              break;
            case "project":
              entity = await storage.getProject(result.entityId);
              break;
          }
          
          return {
            ...result,
            entity,
          };
        })
      );
      
      res.json({ results: enrichedResults });
    } catch (error) {
      console.error("Related entities error:", error);
      res.status(500).json({ error: "Failed to find related entities" });
    }
  });

  // =====================================================
  // CONTEXT RETRIEVAL API - For External AI Agents
  // =====================================================
  
  // Comprehensive context query - returns all relevant information for a given query
  const contextQuerySchema = z.object({
    query: z.string().min(1, "Query is required").max(2000),
    maxResults: z.number().min(1).max(100).optional().default(10),
    includeRelated: z.boolean().optional().default(true),
    entityTypes: z.array(z.enum(['document', 'team_member', 'project'])).optional(),
  });
  
  app.post("/api/context/query", async (req, res) => {
    try {
      const validation = contextQuerySchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ 
          error: "Invalid request", 
          details: validation.error.errors 
        });
      }
      
      const { query, maxResults, includeRelated, entityTypes } = validation.data;
      
      // Perform semantic search
      const searchResults = await semanticSearch(query, maxResults);
      
      // Filter by entity types if specified
      const filteredResults = entityTypes 
        ? searchResults.filter(r => entityTypes.includes(r.entityType as any))
        : searchResults;
      
      // Enrich results with full entity data and related entities
      const enrichedContextPromises = filteredResults.map(async (result) => {
        let entity = null;
        let related: Array<{type: string, similarity: number, data: any}> = [];
        
        switch (result.entityType) {
          case "document":
            entity = await storage.getDocument(result.entityId);
            break;
          case "team_member":
            entity = await storage.getTeamMember(result.entityId);
            break;
          case "project":
            entity = await storage.getProject(result.entityId);
            break;
        }
        
        // Skip if entity not found (could be deleted but embedding remains)
        if (!entity) {
          return null;
        }
        
        // Get related entities if requested
        if (includeRelated) {
          try {
            const relatedResults = await findRelatedEntities(result.entityType, result.entityId, {
              limit: 3,
            });
            
            const relatedPromises = relatedResults.map(async (r) => {
              let relEntity = null;
              switch (r.entityType) {
                case "document":
                  relEntity = await storage.getDocument(r.entityId);
                  break;
                case "team_member":
                  relEntity = await storage.getTeamMember(r.entityId);
                  break;
                case "project":
                  relEntity = await storage.getProject(r.entityId);
                  break;
              }
              // Only include if entity exists
              return relEntity ? { type: r.entityType, similarity: r.similarity, data: relEntity } : null;
            });
            
            const relatedWithNulls = await Promise.all(relatedPromises);
            related = relatedWithNulls.filter((r): r is NonNullable<typeof r> => r !== null);
          } catch (e) {
            // Related entities might fail for items without embeddings
          }
        }
        
        return {
          type: result.entityType,
          similarity: result.similarity,
          data: entity,
          related,
        };
      });
      
      const enrichedContextWithNulls = await Promise.all(enrichedContextPromises);
      const enrichedContext = enrichedContextWithNulls.filter((r): r is NonNullable<typeof r> => r !== null);
      
      // Get company context
      const company = await storage.getOrCreateDefaultCompany();
      
      res.json({
        query,
        company: {
          name: company.name,
          description: company.description,
          expertise: company.expertiseAreas,
          industries: company.industries,
        },
        results: enrichedContext,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error("Context query error:", error);
      res.status(500).json({ error: "Failed to query context" });
    }
  });
  
  // Full entity context - returns comprehensive data about a specific entity
  app.get("/api/context/entity/:entityType/:entityId", async (req, res) => {
    try {
      const { entityType, entityId } = req.params;
      
      // Validate entity type
      const typeResult = embeddingEntityTypeSchema.safeParse(entityType);
      if (!typeResult.success) {
        return res.status(400).json({ error: "Invalid entity type. Use: document, team_member, project" });
      }
      
      const id = parseInt(entityId);
      if (isNaN(id) || id <= 0) {
        return res.status(400).json({ error: "Invalid entity ID" });
      }
      
      let entity = null;
      let entityDetails: Record<string, any> = {};
      
      switch (typeResult.data) {
        case "document": {
          entity = await storage.getDocument(id);
          if (entity) {
            // Get linked projects and team members
            const links = entity.metadata?.suggestedLinks || {};
            entityDetails.linkedProjects = links.projects || [];
            entityDetails.linkedTeamMembers = links.teamMembers || [];
            entityDetails.linkedSkills = links.skills || [];
            entityDetails.extractedEntities = entity.metadata?.entities || {};
          }
          break;
        }
        case "team_member": {
          entity = await storage.getTeamMember(id);
          if (entity) {
            // Get linked documents
            const company = await storage.getOrCreateDefaultCompany();
            const allDocs = await storage.getDocuments(company.id);
            entityDetails.linkedDocuments = allDocs.filter(doc => 
              doc.metadata?.suggestedLinks?.teamMembers?.includes(entity.name)
            ).map(d => ({ id: d.id, name: d.name, summary: d.aiSummary }));
          }
          break;
        }
        case "project": {
          entity = await storage.getProject(id);
          if (entity) {
            // Get linked documents
            const company = await storage.getOrCreateDefaultCompany();
            const allDocs = await storage.getDocuments(company.id);
            entityDetails.linkedDocuments = allDocs.filter(doc => 
              doc.metadata?.suggestedLinks?.projects?.includes(entity.title)
            ).map(d => ({ id: d.id, name: d.name, summary: d.aiSummary }));
          }
          break;
        }
      }
      
      if (!entity) {
        return res.status(404).json({ error: "Entity not found" });
      }
      
      // Get semantically related entities
      let relatedEntities: Array<{type: string, similarity: number, data: any}> = [];
      try {
        const relatedResults = await findRelatedEntities(typeResult.data, id, { limit: 5 });
        const relatedPromises = relatedResults.map(async (r) => {
          let relEntity = null;
          switch (r.entityType) {
            case "document":
              relEntity = await storage.getDocument(r.entityId);
              break;
            case "team_member":
              relEntity = await storage.getTeamMember(r.entityId);
              break;
            case "project":
              relEntity = await storage.getProject(r.entityId);
              break;
          }
          // Only include if entity exists
          return relEntity ? { 
            type: r.entityType, 
            similarity: r.similarity, 
            data: relEntity 
          } : null;
        });
        const relatedWithNulls = await Promise.all(relatedPromises);
        relatedEntities = relatedWithNulls.filter((r): r is NonNullable<typeof r> => r !== null);
      } catch (e) {
        // Related entities might fail for items without embeddings
      }
      
      res.json({
        entityType: typeResult.data,
        entity,
        ...entityDetails,
        relatedEntities,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error("Entity context error:", error);
      res.status(500).json({ error: "Failed to get entity context" });
    }
  });
  
  // Bid Brief Generator - structured output for proposal/bid writing
  const bidBriefSchema = z.object({
    opportunityDescription: z.string().min(10, "Opportunity description is required").max(5000),
    requirements: z.array(z.string()).optional(),
    targetSectors: z.array(z.string()).optional(),
    maxTeamMembers: z.number().min(1).max(50).optional().default(5),
    maxProjects: z.number().min(1).max(100).optional().default(10),
  });
  
  app.post("/api/context/bid-brief", async (req, res) => {
    try {
      const validation = bidBriefSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ 
          error: "Invalid request", 
          details: validation.error.errors 
        });
      }
      
      const { opportunityDescription, requirements, targetSectors, maxTeamMembers, maxProjects } = validation.data;
      
      const company = await storage.getOrCreateDefaultCompany();
      
      // Search for relevant team members based on opportunity
      const teamResults = await semanticSearch(opportunityDescription, maxTeamMembers * 2);
      const relevantTeamIds = new Set<number>();
      
      for (const result of teamResults) {
        if (result.entityType === 'team_member') {
          relevantTeamIds.add(result.entityId);
        }
      }
      
      // Get team member details
      const allTeamMembers = await storage.getTeamMembers(company.id);
      const relevantTeam = allTeamMembers
        .filter(m => relevantTeamIds.has(m.id) || allTeamMembers.length <= maxTeamMembers)
        .slice(0, maxTeamMembers)
        .map(m => ({
          name: m.name,
          role: m.role,
          summary: m.summary,
          yearsExperience: m.yearsExperience,
          location: m.location,
        }));
      
      // Search for relevant projects
      const projectResults = await semanticSearch(opportunityDescription, maxProjects * 2);
      const relevantProjectIds = new Set<number>();
      
      for (const result of projectResults) {
        if (result.entityType === 'project') {
          relevantProjectIds.add(result.entityId);
        }
      }
      
      // Get project details
      const allProjects = await storage.getProjects(company.id);
      const relevantProjects = allProjects
        .filter(p => relevantProjectIds.has(p.id) || allProjects.length <= maxProjects)
        .slice(0, maxProjects)
        .map(p => ({
          title: p.title,
          client: p.client,
          country: p.country,
          summary: p.summary,
          sector: p.sector,
          contractValue: p.contractValue,
          startDate: p.startDate,
          endDate: p.endDate,
          status: p.status,
        }));
      
      // Get all skills
      const skills = await storage.getSkills(company.id);
      
      // Get supporting documents
      const docResults = await semanticSearch(opportunityDescription, 10);
      const relevantDocs = await Promise.all(
        docResults
          .filter(r => r.entityType === 'document')
          .slice(0, 5)
          .map(async (r) => {
            const doc = await storage.getDocument(r.entityId);
            return doc ? {
              name: doc.name,
              category: doc.category,
              summary: doc.aiSummary,
              similarity: r.similarity,
            } : null;
          })
      );
      
      // Build structured bid brief
      const bidBrief = {
        opportunity: {
          description: opportunityDescription,
          requirements: requirements || [],
          targetSectors: targetSectors || [],
        },
        company: {
          name: company.name,
          description: company.description,
          expertise: company.expertiseAreas || [],
          industries: company.industries || [],
          contact: {
            email: company.email,
            phone: company.phone,
            address: company.address,
            website: company.website,
          },
        },
        proposedTeam: relevantTeam,
        relevantExperience: relevantProjects,
        competencies: skills.map(s => ({
          name: s.name,
          category: s.category,
          description: s.description,
        })),
        supportingDocuments: relevantDocs.filter(d => d !== null),
        generatedAt: new Date().toISOString(),
        metadata: {
          teamCount: relevantTeam.length,
          projectCount: relevantProjects.length,
          documentCount: relevantDocs.filter(d => d !== null).length,
          skillCount: skills.length,
        },
      };
      
      res.json(bidBrief);
    } catch (error) {
      console.error("Bid brief error:", error);
      res.status(500).json({ error: "Failed to generate bid brief" });
    }
  });
  
  // Company Profile Summary - comprehensive company overview for AI agents
  app.get("/api/context/company-profile", async (req, res) => {
    try {
      const company = await storage.getOrCreateDefaultCompany();
      const teamMembers = await storage.getTeamMembers(company.id);
      const projects = await storage.getProjects(company.id);
      const documents = await storage.getDocuments(company.id);
      const skills = await storage.getSkills(company.id);
      
      // Calculate statistics
      const projectStats = {
        total: projects.length,
        completed: projects.filter(p => p.status === 'completed').length,
        active: projects.filter(p => p.status === 'active').length,
        countries: [...new Set(projects.map(p => p.country).filter(Boolean))],
        sectors: [...new Set(projects.map(p => p.sector).filter(Boolean))],
        clients: [...new Set(projects.map(p => p.client).filter(Boolean))],
      };
      
      const documentStats = {
        total: documents.length,
        processed: documents.filter(d => d.isProcessed).length,
        byCategory: documents.reduce((acc, d) => {
          acc[d.category || 'other'] = (acc[d.category || 'other'] || 0) + 1;
          return acc;
        }, {} as Record<string, number>),
      };
      
      const companyProfile = {
        company: {
          id: company.id,
          name: company.name,
          description: company.description,
          expertise: company.expertiseAreas,
          industries: company.industries,
          contact: {
            email: company.email,
            phone: company.phone,
            address: company.address,
            website: company.website,
          },
        },
        team: {
          count: teamMembers.length,
          members: teamMembers.map(m => ({
            id: m.id,
            name: m.name,
            role: m.role,
            summary: m.summary,
            yearsExperience: m.yearsExperience,
            location: m.location,
            isActive: m.isActive,
          })),
        },
        portfolio: {
          stats: projectStats,
          projects: projects.map(p => ({
            id: p.id,
            title: p.title,
            client: p.client,
            country: p.country,
            sector: p.sector,
            summary: p.summary,
            status: p.status,
            startDate: p.startDate,
            endDate: p.endDate,
            contractValue: p.contractValue,
          })),
        },
        competencies: skills.map(s => ({
          id: s.id,
          name: s.name,
          category: s.category,
          description: s.description,
        })),
        documents: {
          stats: documentStats,
          items: documents.map(d => ({
            id: d.id,
            name: d.name,
            category: d.category,
            type: d.type,
            summary: d.aiSummary,
            isProcessed: d.isProcessed,
          })),
        },
        generatedAt: new Date().toISOString(),
      };
      
      res.json(companyProfile);
    } catch (error) {
      console.error("Company profile error:", error);
      res.status(500).json({ error: "Failed to get company profile" });
    }
  });

  // ============================================================================
  // EXPERIENCE VALIDATION ENDPOINTS
  // ============================================================================

  // Request testimonial via email
  app.post("/api/projects/:id/request-testimonial", async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ error: "Invalid project ID" });
      }

      const validation = testimonialRequestSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ 
          error: "Validation failed", 
          details: fromZodError(validation.error).message 
        });
      }

      const { clientEmail, clientName } = validation.data;

      // Get project details
      const project = await storage.getProject(projectId);
      if (!project) {
        return res.status(404).json({ error: "Project not found" });
      }

      // Get company details
      const company = await storage.getOrCreateDefaultCompany();

      // Generate secure token
      const token = crypto.randomBytes(32).toString('hex');
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 30); // Token valid for 30 days

      // Save validation token
      const validationToken = await storage.createValidationToken({
        projectId,
        token,
        clientEmail,
        clientName,
        expiresAt,
        status: 'pending',
      });

      // Build validation URLs
      const baseUrl = process.env.REPLIT_DEV_DOMAIN 
        ? `https://${process.env.REPLIT_DEV_DOMAIN}` 
        : process.env.REPLIT_DEPLOYMENT_URL || 'http://localhost:5000';
      
      const validateUrl = `${baseUrl}/api/validate/${token}?action=validate`;
      const rejectUrl = `${baseUrl}/api/validate/${token}?action=reject`;

      // Send email
      try {
        await sendValidationEmail({
          toEmail: clientEmail,
          clientName,
          companyName: company.name || 'Our Company',
          userName: 'The Team', // Could be enhanced to track who requested
          projectTitle: project.title,
          projectDescription: project.summary || project.detailedDescription || 'Project details as described.',
          projectYear: project.year || undefined,
          projectClient: project.client || undefined,
          projectCountry: project.country || undefined,
          validateUrl,
          rejectUrl,
        });
      } catch (emailError) {
        console.error("Email sending failed:", emailError);
        return res.status(500).json({ error: "Failed to send validation email" });
      }

      res.json({ 
        success: true, 
        message: `Validation email sent to ${clientEmail}`,
        tokenId: validationToken.id,
        expiresAt: validationToken.expiresAt,
      });
    } catch (error) {
      console.error("Testimonial request error:", error);
      res.status(500).json({ error: "Failed to request testimonial" });
    }
  });

  // Get validation status for a project
  app.get("/api/projects/:id/validation-status", async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ error: "Invalid project ID" });
      }

      const tokens = await storage.getValidationTokensByProject(projectId);
      const documents = await storage.getValidationDocumentsByProject(projectId);
      const validDocCount = await storage.countValidatedDocs(projectId);

      // Check for approved testimonial
      const approvedTestimonial = tokens.find(t => t.status === 'validated');

      res.json({
        projectId,
        testimonials: tokens.map(t => ({
          id: t.id,
          clientEmail: t.clientEmail,
          clientName: t.clientName,
          status: t.status,
          sentAt: t.sentAt,
          respondedAt: t.respondedAt,
          expiresAt: t.expiresAt,
        })),
        documents: documents.map(d => ({
          id: d.id,
          documentId: d.documentId,
          documentType: d.documentType,
          analysisStatus: d.aiAnalysisStatus,
          isValidEvidence: d.isValidEvidence,
          confidenceScore: d.confidenceScore,
          analysisResult: d.aiAnalysisResult,
          createdAt: d.createdAt,
          analyzedAt: d.analyzedAt,
        })),
        summary: {
          hasApprovedTestimonial: !!approvedTestimonial,
          validDocumentCount: validDocCount,
          pendingTestimonials: tokens.filter(t => t.status === 'pending').length,
          totalDocuments: documents.length,
        },
      });
    } catch (error) {
      console.error("Validation status error:", error);
      res.status(500).json({ error: "Failed to get validation status" });
    }
  });

  // Public validation endpoint (one-click from email)
  app.get("/api/validate/:token", async (req, res) => {
    try {
      const { token } = req.params;
      const action = req.query.action as string;

      if (!action || !['validate', 'reject'].includes(action)) {
        return res.status(400).send(`
          <html>
            <body style="font-family: sans-serif; text-align: center; padding: 50px;">
              <h2>Invalid Action</h2>
              <p>Please use the links provided in the email.</p>
            </body>
          </html>
        `);
      }

      const validationToken = await storage.getValidationTokenByToken(token);
      
      if (!validationToken) {
        return res.status(404).send(`
          <html>
            <body style="font-family: sans-serif; text-align: center; padding: 50px;">
              <h2>Token Not Found</h2>
              <p>This validation link is invalid or has expired.</p>
            </body>
          </html>
        `);
      }

      // Check if token is expired
      if (new Date() > new Date(validationToken.expiresAt)) {
        return res.status(400).send(`
          <html>
            <body style="font-family: sans-serif; text-align: center; padding: 50px;">
              <h2>Link Expired</h2>
              <p>This validation link has expired. Please contact the company to request a new one.</p>
            </body>
          </html>
        `);
      }

      // Check if already responded
      if (validationToken.status !== 'pending') {
        return res.send(`
          <html>
            <body style="font-family: sans-serif; text-align: center; padding: 50px;">
              <h2>Already Responded</h2>
              <p>You have already responded to this validation request.</p>
              <p>Status: <strong>${validationToken.status}</strong></p>
            </body>
          </html>
        `);
      }

      // Update token status
      const newStatus = action === 'validate' ? 'validated' : 'rejected';
      await storage.updateValidationToken(validationToken.id, {
        status: newStatus,
        respondedAt: new Date(),
      });

      // If validated, update project status
      if (action === 'validate') {
        await storage.updateProject(validationToken.projectId, {
          validationStatus: 'validated',
        });
      }

      // Show success page
      const isValidated = action === 'validate';
      res.send(`
        <html>
          <head>
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <style>
              body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; text-align: center; padding: 50px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); min-height: 100vh; margin: 0; display: flex; align-items: center; justify-content: center; }
              .card { background: white; padding: 40px; border-radius: 16px; box-shadow: 0 20px 40px rgba(0,0,0,0.2); max-width: 400px; }
              .icon { font-size: 64px; margin-bottom: 20px; }
              h2 { color: ${isValidated ? '#22c55e' : '#ef4444'}; margin-bottom: 10px; }
              p { color: #666; line-height: 1.6; }
            </style>
          </head>
          <body>
            <div class="card">
              <div class="icon">${isValidated ? '✓' : '✗'}</div>
              <h2>Experience ${isValidated ? 'Validated' : 'Rejected'}</h2>
              <p>${isValidated 
                ? 'Thank you for validating this experience. Your confirmation helps build trust in the professional community.' 
                : 'Thank you for your feedback. The company has been notified.'}</p>
              <p style="color: #999; font-size: 14px; margin-top: 20px;">You can close this page now.</p>
            </div>
          </body>
        </html>
      `);
    } catch (error) {
      console.error("Validation error:", error);
      res.status(500).send(`
        <html>
          <body style="font-family: sans-serif; text-align: center; padding: 50px;">
            <h2>Error</h2>
            <p>An error occurred processing your validation. Please try again later.</p>
          </body>
        </html>
      `);
    }
  });

  // Add validation document
  app.post("/api/projects/:id/validation-documents", async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ error: "Invalid project ID" });
      }

      const validation = validationDocumentSchema.safeParse(req.body);
      if (!validation.success) {
        return res.status(400).json({ 
          error: "Validation failed", 
          details: fromZodError(validation.error).message 
        });
      }

      const { documentId, documentType } = validation.data;

      // Verify document exists
      const document = await storage.getDocument(documentId);
      if (!document) {
        return res.status(404).json({ error: "Document not found" });
      }

      // Create validation document entry
      const validationDoc = await storage.createValidationDocument({
        projectId,
        documentId,
        documentType: documentType || 'other',
        aiAnalysisStatus: 'pending',
      });

      res.json({ 
        success: true, 
        validationDocument: validationDoc,
      });
    } catch (error) {
      console.error("Add validation document error:", error);
      res.status(500).json({ error: "Failed to add validation document" });
    }
  });

  // Analyze validation document with AI
  app.post("/api/projects/:id/validation-documents/:docId/analyze", async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      const validationDocId = parseInt(req.params.docId);
      
      if (isNaN(projectId) || isNaN(validationDocId)) {
        return res.status(400).json({ error: "Invalid IDs" });
      }

      // Get validation document
      const validationDocs = await storage.getValidationDocumentsByProject(projectId);
      const validationDoc = validationDocs.find(d => d.id === validationDocId);
      
      if (!validationDoc) {
        return res.status(404).json({ error: "Validation document not found" });
      }

      // Get the actual document
      const document = await storage.getDocument(validationDoc.documentId);
      if (!document) {
        return res.status(404).json({ error: "Document not found" });
      }

      // Get project for context
      const project = await storage.getProject(projectId);
      if (!project) {
        return res.status(404).json({ error: "Project not found" });
      }

      // Update status to analyzing
      await storage.updateValidationDocument(validationDocId, {
        aiAnalysisStatus: 'analyzing',
      });

      // Build prompt for AI analysis
      const analysisPrompt = `You are evaluating whether a document serves as valid evidence for a company's claimed project experience.

PROJECT CLAIMED:
- Title: ${project.title}
- Client: ${project.client || 'Not specified'}
- Year: ${project.year || 'Not specified'}
- Country: ${project.country || 'Not specified'}
- Description: ${project.summary || project.detailedDescription || 'Not provided'}

DOCUMENT TO ANALYZE:
- Name: ${document.name}
- Type: ${validationDoc.documentType || 'Unknown'}
- Content: ${document.content || document.aiSummary || 'No content available'}

TASK:
Analyze if this document provides credible evidence that the company actually performed this project. Consider:
1. Does the document mention the project, client, or related work?
2. Is it an official document (contract, proposal, report, correspondence)?
3. Are there dates, signatures, or other authenticity markers?
4. Does it corroborate the claimed project details?

Respond in JSON format:
{
  "isValidEvidence": true/false,
  "confidenceScore": 0-100,
  "reasoning": "Brief explanation of your assessment",
  "matchedDetails": ["list", "of", "matched", "project", "details"],
  "concerns": ["any", "concerns", "about", "authenticity"]
}`;

      try {
        const aiResponse = await generateChatResponse(analysisPrompt, []);

        // Parse AI response
        let analysisResult;
        try {
          // Try to extract JSON from the response
          const jsonMatch = aiResponse.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            analysisResult = JSON.parse(jsonMatch[0]);
          } else {
            analysisResult = {
              isValidEvidence: false,
              confidenceScore: 50,
              reasoning: aiResponse,
              matchedDetails: [],
              concerns: ['Could not parse structured response'],
            };
          }
        } catch {
          analysisResult = {
            isValidEvidence: false,
            confidenceScore: 50,
            reasoning: aiResponse,
            matchedDetails: [],
            concerns: ['Could not parse structured response'],
          };
        }

        // Update validation document with results
        const updatedDoc = await storage.updateValidationDocument(validationDocId, {
          aiAnalysisStatus: 'completed',
          aiAnalysisResult: JSON.stringify(analysisResult),
          isValidEvidence: analysisResult.isValidEvidence === true,
          confidenceScore: Math.min(100, Math.max(0, Number(analysisResult.confidenceScore) || 50)),
          analyzedAt: new Date(),
        });

        // Update project validation status based on document count
        const validDocCount = await storage.countValidatedDocs(projectId);
        const tokens = await storage.getValidationTokensByProject(projectId);
        const hasApprovedTestimonial = tokens.some(t => t.status === 'validated');

        let newStatus: 'validated' | 'semi-validated' | 'not-validated' = 'not-validated';
        if (hasApprovedTestimonial || validDocCount >= 3) {
          newStatus = 'validated';
        } else if (validDocCount >= 1) {
          newStatus = 'semi-validated';
        }

        await storage.updateProject(projectId, { validationStatus: newStatus });

        res.json({
          success: true,
          analysis: analysisResult,
          validationDocument: updatedDoc,
          projectValidationStatus: newStatus,
        });
      } catch (aiError) {
        console.error("AI analysis error:", aiError);
        await storage.updateValidationDocument(validationDocId, {
          aiAnalysisStatus: 'failed',
          aiAnalysisResult: 'Analysis failed due to AI error',
        });
        return res.status(500).json({ error: "AI analysis failed" });
      }
    } catch (error) {
      console.error("Analyze validation document error:", error);
      res.status(500).json({ error: "Failed to analyze document" });
    }
  });

  // ============================================================================
  // AI SETTINGS ENDPOINTS
  // ============================================================================

  // Get all AI settings
  app.get("/api/ai-settings", async (req, res) => {
    try {
      // Initialize defaults if needed
      await storage.initializeDefaultAiSettings();
      const settings = await storage.getAllAiSettings();
      
      // Sync settings to aiService for runtime use
      for (const setting of settings) {
        aiService.setConfig(setting.taskType as any, {
          provider: setting.provider as any,
          model: setting.model,
          temperature: parseFloat(setting.temperature || '0.7'),
          maxTokens: setting.maxTokens || 4096,
        });
      }
      
      res.json(settings);
    } catch (error) {
      console.error("AI settings fetch error:", error);
      res.status(500).json({ error: "Failed to fetch AI settings" });
    }
  });

  // Get available providers and models
  app.get("/api/ai-settings/providers", async (req, res) => {
    try {
      const providers = aiService.getAvailableProviders();
      res.json({
        providers,
        taskTypes: AI_TASK_TYPES,
        models: AI_MODELS,
        pricing: MODEL_PRICING,
      });
    } catch (error) {
      console.error("AI providers fetch error:", error);
      res.status(500).json({ error: "Failed to fetch AI providers" });
    }
  });

  // Update AI setting for a task type
  app.put("/api/ai-settings/:taskType", async (req, res) => {
    try {
      const { taskType } = req.params;
      
      // Validate task type
      if (!AI_TASK_TYPES.includes(taskType as any)) {
        return res.status(400).json({ error: "Invalid task type" });
      }

      const parseResult = insertAiSettingsSchema.safeParse({
        ...req.body,
        taskType,
      });
      
      if (!parseResult.success) {
        const readableError = fromZodError(parseResult.error);
        return res.status(400).json({ error: readableError.message });
      }

      const setting = await storage.upsertAiSetting(parseResult.data);
      
      // Update the AI service config
      aiService.setConfig(taskType as any, {
        provider: setting.provider as any,
        model: setting.model,
        temperature: parseFloat(setting.temperature || '0.7'),
        maxTokens: setting.maxTokens || 4096,
      });

      res.json(setting);
    } catch (error) {
      console.error("AI setting update error:", error);
      res.status(500).json({ error: "Failed to update AI setting" });
    }
  });

  // Test AI provider connection
  app.post("/api/ai-settings/test", async (req, res) => {
    try {
      const { provider, model } = req.body;
      
      if (!AI_PROVIDERS.includes(provider)) {
        return res.status(400).json({ error: "Invalid provider" });
      }

      const result = await aiService.testProvider(provider, model);
      res.json(result);
    } catch (error: any) {
      console.error("AI test error:", error);
      res.json({
        success: false,
        message: error?.message || "Connection test failed",
      });
    }
  });

  // ============================================================================
  // BID ASSISTANT ENDPOINTS
  // ============================================================================

  // Get all bid projects
  app.get("/api/bid-projects", async (req, res) => {
    try {
      const company = await storage.getOrCreateDefaultCompany();
      const projects = await storage.getBidProjects(company.id);
      res.json(projects);
    } catch (error) {
      console.error("Bid projects fetch error:", error);
      res.status(500).json({ error: "Failed to fetch bid projects" });
    }
  });

  // Create a new bid project
  app.post("/api/bid-projects", async (req, res) => {
    try {
      const company = await storage.getOrCreateDefaultCompany();
      const project = await storage.createBidProject({
        companyId: company.id,
        name: req.body.name || "New Tender Project",
      });
      res.json(project);
    } catch (error) {
      console.error("Create bid project error:", error);
      res.status(500).json({ error: "Failed to create bid project" });
    }
  });

  // Get bid project by ID
  app.get("/api/bid-projects/:id", async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ error: "Invalid project ID" });
      }
      const project = await storage.getBidProject(projectId);
      if (!project) {
        return res.status(404).json({ error: "Bid project not found" });
      }
      res.json(project);
    } catch (error) {
      console.error("Get bid project error:", error);
      res.status(500).json({ error: "Failed to get bid project" });
    }
  });

  // Update bid project
  app.patch("/api/bid-projects/:id", async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ error: "Invalid project ID" });
      }
      const updated = await storage.updateBidProject(projectId, req.body);
      res.json(updated);
    } catch (error) {
      console.error("Update bid project error:", error);
      res.status(500).json({ error: "Failed to update bid project" });
    }
  });

  // Delete bid project
  app.delete("/api/bid-projects/:id", async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ error: "Invalid project ID" });
      }
      await storage.deleteBidProject(projectId);
      res.json({ success: true });
    } catch (error) {
      console.error("Delete bid project error:", error);
      res.status(500).json({ error: "Failed to delete bid project" });
    }
  });

  // Get tasks for a bid project
  app.get("/api/bid-projects/:id/tasks", async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ error: "Invalid project ID" });
      }
      const tasks = await storage.getBidTasks(projectId);
      res.json(tasks);
    } catch (error) {
      console.error("Get bid tasks error:", error);
      res.status(500).json({ error: "Failed to get bid tasks" });
    }
  });

  // Create a bid task
  app.post("/api/bid-tasks", async (req, res) => {
    try {
      const task = await storage.createBidTask({
        bidProjectId: req.body.bidProjectId,
        task: req.body.task || "",
        description: req.body.description || "",
        category: req.body.category || "General",
        responsible: req.body.responsible || "Unassigned",
      });
      res.json(task);
    } catch (error) {
      console.error("Create bid task error:", error);
      res.status(500).json({ error: "Failed to create bid task" });
    }
  });

  // Update a bid task
  app.patch("/api/bid-tasks/:id", async (req, res) => {
    try {
      const taskId = parseInt(req.params.id);
      if (isNaN(taskId)) {
        return res.status(400).json({ error: "Invalid task ID" });
      }
      const updated = await storage.updateBidTask(taskId, req.body);
      res.json(updated);
    } catch (error) {
      console.error("Update bid task error:", error);
      res.status(500).json({ error: "Failed to update bid task" });
    }
  });

  // Delete a bid task
  app.delete("/api/bid-tasks/:id", async (req, res) => {
    try {
      const taskId = parseInt(req.params.id);
      if (isNaN(taskId)) {
        return res.status(400).json({ error: "Invalid task ID" });
      }
      await storage.deleteBidTask(taskId);
      res.json({ success: true });
    } catch (error) {
      console.error("Delete bid task error:", error);
      res.status(500).json({ error: "Failed to delete bid task" });
    }
  });

  // Get completion status for a bid project (tasks with linked documents)
  app.get("/api/bid-projects/:id/completion-status", async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ error: "Invalid project ID" });
      }
      
      const tasks = await storage.getBidTasks(projectId);
      let tasksWithDocs = 0;
      let tasksCompleted = 0;
      
      for (const task of tasks) {
        const docs = await storage.getBidTaskDocuments(task.id);
        if (docs.length > 0) {
          tasksWithDocs++;
        }
        if (task.status === 'Done') {
          tasksCompleted++;
        }
      }
      
      const totalTasks = tasks.length;
      const progress = totalTasks > 0 ? Math.round((tasksWithDocs / totalTasks) * 100) : 0;
      const isComplete = totalTasks > 0 && tasksWithDocs === totalTasks;
      
      res.json({
        totalTasks,
        tasksWithDocs,
        tasksCompleted,
        progress,
        isComplete,
      });
    } catch (error) {
      console.error("Get completion status error:", error);
      res.status(500).json({ error: "Failed to get completion status" });
    }
  });

  // ============================================================================
  // BID SUBMISSION REQUIREMENTS ROUTES
  // ============================================================================

  // Get all submission requirements for a bid project
  app.get("/api/bid-projects/:id/submission-requirements", async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ error: "Invalid project ID" });
      }
      const requirements = await storage.getBidSubmissionRequirements(projectId);
      res.json(requirements);
    } catch (error) {
      console.error("Get submission requirements error:", error);
      res.status(500).json({ error: "Failed to get submission requirements" });
    }
  });

  // Create a submission requirement
  app.post("/api/bid-submission-requirements", async (req, res) => {
    try {
      const requirement = await storage.createBidSubmissionRequirement({
        bidProjectId: req.body.bidProjectId,
        requirement: req.body.requirement,
        value: req.body.value,
        category: req.body.category || 'general',
        sortOrder: req.body.sortOrder || 0,
      });
      res.json(requirement);
    } catch (error) {
      console.error("Create submission requirement error:", error);
      res.status(500).json({ error: "Failed to create submission requirement" });
    }
  });

  // Update a submission requirement
  app.patch("/api/bid-submission-requirements/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ error: "Invalid requirement ID" });
      }
      const updated = await storage.updateBidSubmissionRequirement(id, req.body);
      res.json(updated);
    } catch (error) {
      console.error("Update submission requirement error:", error);
      res.status(500).json({ error: "Failed to update submission requirement" });
    }
  });

  // Delete a submission requirement
  app.delete("/api/bid-submission-requirements/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ error: "Invalid requirement ID" });
      }
      await storage.deleteBidSubmissionRequirement(id);
      res.json({ success: true });
    } catch (error) {
      console.error("Delete submission requirement error:", error);
      res.status(500).json({ error: "Failed to delete submission requirement" });
    }
  });

  // Delete all submission requirements for a project
  app.delete("/api/bid-projects/:id/submission-requirements", async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ error: "Invalid project ID" });
      }
      await storage.deleteAllBidSubmissionRequirements(projectId);
      res.json({ success: true });
    } catch (error) {
      console.error("Delete all submission requirements error:", error);
      res.status(500).json({ error: "Failed to delete submission requirements" });
    }
  });

  // ============================================================================
  // BID CLARIFICATIONS ROUTES
  // ============================================================================

  // Get all clarifications for a bid project
  app.get("/api/bid-projects/:id/clarifications", async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ error: "Invalid project ID" });
      }
      const clarifications = await storage.getBidClarifications(projectId);
      res.json(clarifications);
    } catch (error) {
      console.error("Get clarifications error:", error);
      res.status(500).json({ error: "Failed to get clarifications" });
    }
  });

  // Create a clarification
  app.post("/api/bid-clarifications", async (req, res) => {
    try {
      const clarification = await storage.createBidClarification({
        bidProjectId: req.body.bidProjectId,
        question: req.body.question,
        context: req.body.context,
        priority: req.body.priority || 'medium',
        status: req.body.status || 'pending',
        sortOrder: req.body.sortOrder || 0,
      });
      res.json(clarification);
    } catch (error) {
      console.error("Create clarification error:", error);
      res.status(500).json({ error: "Failed to create clarification" });
    }
  });

  // Update a clarification
  app.patch("/api/bid-clarifications/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ error: "Invalid clarification ID" });
      }
      const updated = await storage.updateBidClarification(id, req.body);
      res.json(updated);
    } catch (error) {
      console.error("Update clarification error:", error);
      res.status(500).json({ error: "Failed to update clarification" });
    }
  });

  // Delete a clarification
  app.delete("/api/bid-clarifications/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ error: "Invalid clarification ID" });
      }
      await storage.deleteBidClarification(id);
      res.json({ success: true });
    } catch (error) {
      console.error("Delete clarification error:", error);
      res.status(500).json({ error: "Failed to delete clarification" });
    }
  });

  // Delete all clarifications for a project
  app.delete("/api/bid-projects/:id/clarifications", async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ error: "Invalid project ID" });
      }
      await storage.deleteAllBidClarifications(projectId);
      res.json({ success: true });
    } catch (error) {
      console.error("Delete all clarifications error:", error);
      res.status(500).json({ error: "Failed to delete clarifications" });
    }
  });

  // ============================================================================
  // BID DOCUMENT MANAGEMENT ROUTES
  // ============================================================================

  // Get all documents for a bid project
  app.get("/api/bid-projects/:id/documents", async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ error: "Invalid project ID" });
      }
      const category = req.query.category as string | undefined;
      const docs = category 
        ? await storage.getBidDocumentsByCategory(projectId, category)
        : await storage.getBidDocuments(projectId);
      res.json(docs);
    } catch (error) {
      console.error("Get bid documents error:", error);
      res.status(500).json({ error: "Failed to get bid documents" });
    }
  });

  // Upload a document to a bid project (manual upload)
  app.post("/api/bid-projects/:id/documents", async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ error: "Invalid project ID" });
      }
      
      const { name, mimeType, category, inlineData, size } = req.body;
      
      if (!name || !mimeType) {
        return res.status(400).json({ error: "name and mimeType are required" });
      }

      // Compute hash for deduplication
      const hash = inlineData 
        ? crypto.createHash('md5').update(inlineData).digest('hex')
        : null;

      // Check for duplicate
      if (hash) {
        const existing = await storage.getBidDocumentByHash(projectId, hash);
        if (existing) {
          return res.json({ ...existing, duplicate: true });
        }
      }

      const doc = await storage.createBidDocument({
        bidProjectId: projectId,
        name,
        mimeType,
        category: category || 'tender',
        size: size || null,
        inlineData: inlineData || null,
        hash,
      });
      
      res.json(doc);
    } catch (error) {
      console.error("Create bid document error:", error);
      res.status(500).json({ error: "Failed to create bid document" });
    }
  });

  // Get a specific bid document
  app.get("/api/bid-documents/:id", async (req, res) => {
    try {
      const docId = parseInt(req.params.id);
      if (isNaN(docId)) {
        return res.status(400).json({ error: "Invalid document ID" });
      }
      const doc = await storage.getBidDocument(docId);
      if (!doc) {
        return res.status(404).json({ error: "Document not found" });
      }
      res.json(doc);
    } catch (error) {
      console.error("Get bid document error:", error);
      res.status(500).json({ error: "Failed to get bid document" });
    }
  });

  // Update a bid document (e.g., change category, add AI summary)
  app.patch("/api/bid-documents/:id", async (req, res) => {
    try {
      const docId = parseInt(req.params.id);
      if (isNaN(docId)) {
        return res.status(400).json({ error: "Invalid document ID" });
      }
      const updated = await storage.updateBidDocument(docId, req.body);
      res.json(updated);
    } catch (error) {
      console.error("Update bid document error:", error);
      res.status(500).json({ error: "Failed to update bid document" });
    }
  });

  // Delete a bid document
  app.delete("/api/bid-documents/:id", async (req, res) => {
    try {
      const docId = parseInt(req.params.id);
      if (isNaN(docId)) {
        return res.status(400).json({ error: "Invalid document ID" });
      }
      await storage.deleteBidDocument(docId);
      res.json({ success: true });
    } catch (error) {
      console.error("Delete bid document error:", error);
      res.status(500).json({ error: "Failed to delete bid document" });
    }
  });

  // ============================================================================
  // BID TASK-DOCUMENT LINKING ROUTES
  // ============================================================================

  // Get documents linked to a task
  app.get("/api/bid-tasks/:id/documents", async (req, res) => {
    try {
      const taskId = parseInt(req.params.id);
      if (isNaN(taskId)) {
        return res.status(400).json({ error: "Invalid task ID" });
      }
      const docs = await storage.getBidTaskDocuments(taskId);
      res.json(docs);
    } catch (error) {
      console.error("Get task documents error:", error);
      res.status(500).json({ error: "Failed to get task documents" });
    }
  });

  // Link a document to a task
  app.post("/api/bid-task-documents", async (req, res) => {
    try {
      const { bidTaskId, bidDocumentId, relationType } = req.body;
      
      if (!bidTaskId || !bidDocumentId) {
        return res.status(400).json({ error: "bidTaskId and bidDocumentId are required" });
      }

      const link = await storage.linkBidDocumentToTask(
        bidTaskId, 
        bidDocumentId, 
        relationType || 'source'
      );
      res.json(link);
    } catch (error) {
      console.error("Link document to task error:", error);
      res.status(500).json({ error: "Failed to link document to task" });
    }
  });

  // Unlink a document from a task
  app.delete("/api/bid-task-documents/:id", async (req, res) => {
    try {
      const linkId = parseInt(req.params.id);
      if (isNaN(linkId)) {
        return res.status(400).json({ error: "Invalid link ID" });
      }
      await storage.unlinkBidDocumentFromTask(linkId);
      res.json({ success: true });
    } catch (error) {
      console.error("Unlink document from task error:", error);
      res.status(500).json({ error: "Failed to unlink document from task" });
    }
  });

  // Get tasks that link to a specific document
  app.get("/api/bid-documents/:id/tasks", async (req, res) => {
    try {
      const docId = parseInt(req.params.id);
      if (isNaN(docId)) {
        return res.status(400).json({ error: "Invalid document ID" });
      }
      const tasks = await storage.getTasksForBidDocument(docId);
      res.json(tasks);
    } catch (error) {
      console.error("Get document tasks error:", error);
      res.status(500).json({ error: "Failed to get document tasks" });
    }
  });

  // ============================================================================
  // BULK TENDER ANALYSIS ENDPOINT (ASYNC JOB PATTERN)
  // ============================================================================
  
  // Start bulk analysis job - returns immediately with job ID
  app.post("/api/bid-projects/:id/bulk-analyze", async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ error: "Invalid project ID" });
      }
      
      const { attachments, analysisConfigs } = req.body;
      if (!attachments || !Array.isArray(attachments) || attachments.length === 0) {
        return res.status(400).json({ error: "No documents provided for analysis" });
      }
      
      const project = await storage.getBidProject(projectId);
      if (!project) {
        return res.status(404).json({ error: "Bid project not found" });
      }
      
      // Create job ID and register job - store all data needed for background processing
      const jobId = crypto.randomUUID();
      const job: BulkAnalysisJob = {
        id: jobId,
        projectId,
        status: 'pending',
        progress: 'Starting analysis...',
        attachments: [...attachments], // Copy to ensure data is available in background
        analysisConfigs: Array.isArray(analysisConfigs) ? [...analysisConfigs] : [],
        createdAt: Date.now(),
      };
      bulkAnalysisJobs.set(jobId, job);
      
      console.log(`[BulkAnalyze] Created job ${jobId} for project ${projectId} with ${attachments.length} documents, ${job.analysisConfigs.length} analysis configs`);
      
      // Update project phase to 'analysis'
      await storage.updateBidProject(projectId, { phase: 'analysis' });
      
      // Store documents in bid documents table (do this synchronously before returning)
      for (const att of job.attachments) {
        await storage.createBidDocument({
          bidProjectId: projectId,
          name: att.name,
          category: 'tender',
          mimeType: att.mimeType || att.type || 'application/octet-stream',
          size: att.data ? Math.round(att.data.length * 0.75) : 0,
          inlineData: att.content || att.data,
        });
      }
      
      // Return job ID immediately - client will poll for status
      res.status(202).json({ 
        jobId, 
        status: 'pending',
        message: `Analysis started for ${job.attachments.length} documents` 
      });
      
      // Process job in background using setImmediate to escape request lifecycle
      setImmediate(async () => {
        try {
          const currentJob = bulkAnalysisJobs.get(jobId);
          if (!currentJob) return;
          
          currentJob.status = 'processing';
          currentJob.progress = 'Gathering company context...';
          
          // Get data from job object (not from closure)
          const jobAttachments = currentJob.attachments;
          const jobAnalysisConfigs = currentJob.analysisConfigs;
          
          // Get company context
          const company = await storage.getOrCreateDefaultCompany();
          const companyProfile = await storage.getProfile();
          const teamMembers = await storage.getTeamMembers(company.id);
          const projects = await storage.getProjects(company.id);
          
          currentJob.progress = 'Building analysis prompt...';
          
          // Build custom analysis prompts section if configs are provided
          let customAnalysisSection = '';
          if (jobAnalysisConfigs && jobAnalysisConfigs.length > 0) {
            console.log(`[BulkAnalyze] Job ${jobId} using ${jobAnalysisConfigs.length} custom analysis configs`);
            customAnalysisSection = `

FOR CUSTOM ANALYSIS FIELDS (extract specific information requested by the user):
For each field below, use exactly this format:
[CUSTOM_ANALYSIS: FieldName | Value]

Extract these specific fields:
${jobAnalysisConfigs.map((config: AnalysisConfig, idx: number) => 
  `${idx + 1}. "${config.unitOfAnalysis}" - ${config.description || 'Extract this value'}${config.format ? ` (Format: ${config.format})` : ''}`
).join('\n')}

Example outputs:
[CUSTOM_ANALYSIS: Name of the bid | CL-RFP-UNDP-Digital Transformation Project]
[CUSTOM_ANALYSIS: Budget | USD 500,000]
[CUSTOM_ANALYSIS: Country or region | CL-Chile]
`;
          } else {
            console.log(`[BulkAnalyze] Job ${jobId} has no custom analysis configs`);
          }

          // Build analysis prompt
          const analysisPrompt = `You are analyzing tender documents for bid preparation. Extract ALL information from these documents.

CRITICAL: You MUST output structured data using EXACTLY these formats. Each item on its own line:

FOR DELIVERABLES/TASKS (things the bidder must submit or produce):
[DELIVERABLE: Category | Task Name | Description | Mandatory(Yes/No) | TemplateProvided(Yes/No) | SourceDocument]
Example: [DELIVERABLE: Technical | Technical Proposal | Detailed technical approach document | Yes | No | RFP Section 4.2]

FOR SUBMISSION REQUIREMENTS (formatting, deadlines, eligibility, form requirements):
[SUBMISSION_REQ: Category | Requirement | Value]
Example: [SUBMISSION_REQ: Format | Page Limit | 50 pages maximum]
Example: [SUBMISSION_REQ: Deadline | Submission Date | January 15, 2025 at 14:00 GMT]

FOR CLARIFICATIONS (ambiguous items, questions to ask the donor):
[CLARIFICATION: Priority(high/medium/low) | Question | Context]
Example: [CLARIFICATION: high | What is the expected team size? | Section 3 mentions staffing but doesn't specify numbers]
${customAnalysisSection}
Extract EVERYTHING you find. Be thorough. Categories for deliverables: Administrative, Technical, Financial, General.
Categories for requirements: Format, Deadline, Eligibility, Financial, Legal, Other.

Now analyze ALL the provided tender documents.`;

          currentJob.progress = `Analyzing ${jobAttachments.length} documents with AI...`;
          
          // Check if job was cancelled (re-fetch from map as cancel endpoint may have modified it)
          const jobCheck1 = bulkAnalysisJobs.get(jobId);
          if (!jobCheck1 || jobCheck1.status === 'cancelled') {
            console.log(`[BulkAnalyze] Job ${jobId} was cancelled before AI call`);
            await storage.updateBidProject(projectId, { phase: 'welcome' });
            return;
          }

          // Call AI to analyze documents
          let response: string;
          try {
            const { generateChatResponse } = await import('./gemini');
            response = await generateChatResponse(
              analysisPrompt,
              jobAttachments.map((a: any) => ({
                name: a.name,
                type: a.mimeType || a.type || 'application/pdf',
                content: a.content || a.data,
              })),
              {
                companyName: companyProfile?.name || company.name,
                description: companyProfile?.description || undefined,
                teamCount: teamMembers?.length || 0,
                projectCount: projects?.length || 0,
              }
            );
            
            if (!response || response.trim().length === 0) {
              throw new Error("AI returned empty response");
            }
          } catch (aiError) {
            console.error(`[BulkAnalyze] Job ${jobId} AI error:`, aiError);
            currentJob.status = 'failed';
            currentJob.error = 'AI analysis failed. Please try again.';
            await storage.updateBidProject(projectId, { phase: 'welcome' });
            return;
          }
          
          // Check cancellation again after long AI call (re-fetch from map)
          const jobCheck2 = bulkAnalysisJobs.get(jobId);
          if (!jobCheck2 || jobCheck2.status === 'cancelled') {
            console.log(`[BulkAnalyze] Job ${jobId} was cancelled after AI call`);
            await storage.updateBidProject(projectId, { phase: 'welcome' });
            return;
          }
          
          console.log(`[BulkAnalyze] Job ${jobId} AI response received (${response.length} chars), parsing...`);
          currentJob.progress = 'Parsing extracted data...';
          
          // Parse structured data from response
          let deliverableCount = 0;
          let submissionReqCount = 0;
          let clarificationCount = 0;
          let match;
          
          // Parse deliverables
          const deliverablePattern = /\[DELIVERABLE:\s*(Administrative|Technical|Financial|General)\s*\|\s*([^|]+)\s*\|\s*([^|]+)\s*\|\s*(Yes|No)\s*\|\s*(Yes|No)\s*\|\s*([^\]]+)\]/gi;
          while ((match = deliverablePattern.exec(response)) !== null) {
            const jobCheckD = bulkAnalysisJobs.get(jobId);
            if (!jobCheckD || jobCheckD.status === 'cancelled') break;
            await storage.createBidTask({
              bidProjectId: projectId,
              category: match[1],
              task: match[2].trim(),
              description: match[3].trim(),
              isMandatory: match[4].toLowerCase() === 'yes',
              templateProvided: match[5].toLowerCase() === 'yes',
              sourceDocument: match[6].trim(),
            });
            deliverableCount++;
          }
          
          currentJob.progress = `Saved ${deliverableCount} deliverables, parsing requirements...`;
          
          // Parse submission requirements
          const submissionPattern = /\[SUBMISSION_REQ:\s*([^|]+)\s*\|\s*([^|]+)\s*\|\s*([^\]]+)\]/gi;
          while ((match = submissionPattern.exec(response)) !== null) {
            const jobCheckS = bulkAnalysisJobs.get(jobId);
            if (!jobCheckS || jobCheckS.status === 'cancelled') break;
            await storage.createBidSubmissionRequirement({
              bidProjectId: projectId,
              category: match[1].trim(),
              requirement: match[2].trim(),
              value: match[3].trim(),
              sortOrder: submissionReqCount,
            });
            submissionReqCount++;
          }
          
          currentJob.progress = `Saved ${submissionReqCount} requirements, parsing clarifications...`;
          
          // Parse clarifications
          const clarificationPattern = /\[CLARIFICATION:\s*(high|medium|low)\s*\|\s*([^|]+)\s*\|\s*([^\]]+)\]/gi;
          while ((match = clarificationPattern.exec(response)) !== null) {
            const jobCheckC = bulkAnalysisJobs.get(jobId);
            if (!jobCheckC || jobCheckC.status === 'cancelled') break;
            await storage.createBidClarification({
              bidProjectId: projectId,
              question: match[2].trim(),
              context: match[3].trim(),
              priority: match[1].toLowerCase() as 'high' | 'medium' | 'low',
              status: 'pending',
              sortOrder: clarificationCount,
            });
            clarificationCount++;
          }
          
          // Parse custom analysis fields
          const extractedAnalysis: Record<string, string> = {};
          const customAnalysisPattern = /\[CUSTOM_ANALYSIS:\s*([^|]+)\s*\|\s*([^\]]+)\]/gi;
          while ((match = customAnalysisPattern.exec(response)) !== null) {
            const fieldName = match[1].trim();
            const fieldValue = match[2].trim();
            extractedAnalysis[fieldName] = fieldValue;
          }
          
          console.log(`[BulkAnalyze] Job ${jobId} complete: ${deliverableCount} deliverables, ${submissionReqCount} requirements, ${clarificationCount} clarifications`);
          
          // Update project phase to 'review'
          await storage.updateBidProject(projectId, { 
            phase: 'review',
            extractedAnalysis: Object.keys(extractedAnalysis).length > 0 ? extractedAnalysis : null,
          });
          
          // Store AI response as chat message
          await storage.createBidChatMessage({
            bidProjectId: projectId,
            role: 'model',
            content: `## Tender Analysis Complete\n\nI've analyzed ${jobAttachments.length} document(s) and extracted:\n\n- **${deliverableCount}** Deliverables/Tasks\n- **${submissionReqCount}** Submission Requirements\n- **${clarificationCount}** Clarifications\n\nPlease review the extracted information in the tabs on the right. You can edit or add items as needed.\n\nWhen ready, click **PREPARE BID** to start working on each section.`,
            sectionType: 'main',
          });
          
          // Mark job as completed
          currentJob.status = 'completed';
          currentJob.progress = 'Analysis complete';
          currentJob.result = {
            deliverables: deliverableCount,
            submissionRequirements: submissionReqCount,
            clarifications: clarificationCount,
            documentsStored: jobAttachments.length,
            extractedAnalysis,
          };
          
        } catch (error) {
          console.error(`[BulkAnalyze] Job ${jobId} error:`, error);
          const currentJob = bulkAnalysisJobs.get(jobId);
          if (currentJob) {
            currentJob.status = 'failed';
            currentJob.error = 'Failed to analyze tender documents';
          }
          await storage.updateBidProject(projectId, { phase: 'welcome' });
        }
      });
      
    } catch (error) {
      console.error("Bulk analyze error:", error);
      res.status(500).json({ error: "Failed to start analysis" });
    }
  });
  
  // Get bulk analysis job status (for polling)
  app.get("/api/bulk-analyze-jobs/:jobId", async (req, res) => {
    const { jobId } = req.params;
    const job = bulkAnalysisJobs.get(jobId);
    
    if (!job) {
      return res.status(404).json({ error: "Job not found" });
    }
    
    res.json({
      id: job.id,
      projectId: job.projectId,
      status: job.status,
      progress: job.progress,
      result: job.result,
      error: job.error,
    });
  });
  
  // Cancel bulk analysis job
  app.post("/api/bulk-analyze-jobs/:jobId/cancel", async (req, res) => {
    const { jobId } = req.params;
    const job = bulkAnalysisJobs.get(jobId);
    
    if (!job) {
      return res.status(404).json({ error: "Job not found" });
    }
    
    if (job.status === 'completed' || job.status === 'failed') {
      return res.status(400).json({ error: "Cannot cancel completed or failed job" });
    }
    
    job.status = 'cancelled';
    job.progress = 'Cancelled by user';
    console.log(`[BulkAnalyze] Job ${jobId} cancelled by user`);
    
    // Revert project phase
    await storage.updateBidProject(job.projectId, { phase: 'welcome' });
    
    res.json({ success: true, message: "Job cancelled" });
  });

  // ============================================================================
  // TWO-STEP TENDER ANALYSIS WORKFLOW
  // Step 1: Quick overview extraction (tender name, budget, country, etc.)
  // Step 2: Full preparation (tasks, submissions, clarifications)
  // ============================================================================
  
  // Step 1: Upload documents and extract quick overview (analysis configs only)
  app.post("/api/bid-projects/:id/overview", async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ error: "Invalid project ID" });
      }
      
      const { attachments, analysisConfigs } = req.body;
      if (!attachments || !Array.isArray(attachments) || attachments.length === 0) {
        return res.status(400).json({ error: "No documents provided" });
      }
      
      const project = await storage.getBidProject(projectId);
      if (!project) {
        return res.status(404).json({ error: "Bid project not found" });
      }
      
      // Create job for overview extraction
      const jobId = crypto.randomUUID();
      const job: BulkAnalysisJob = {
        id: jobId,
        projectId,
        status: 'pending',
        progress: 'Starting overview extraction...',
        attachments: [...attachments],
        analysisConfigs: Array.isArray(analysisConfigs) ? [...analysisConfigs] : [],
        createdAt: Date.now(),
      };
      bulkAnalysisJobs.set(jobId, job);
      
      console.log(`[Overview] Created job ${jobId} for project ${projectId} with ${attachments.length} documents, ${job.analysisConfigs.length} analysis configs`);
      
      // Update project status
      await storage.updateBidProject(projectId, { 
        phase: 'analysis',
        overviewStatus: 'processing',
      });
      
      // Store documents in bid documents table
      for (const att of job.attachments) {
        await storage.createBidDocument({
          bidProjectId: projectId,
          name: att.name,
          category: 'tender',
          mimeType: att.mimeType || att.type || 'application/octet-stream',
          size: att.data ? Math.round(att.data.length * 0.75) : 0,
          inlineData: att.content || att.data,
        });
      }
      
      // Return job ID immediately
      res.status(202).json({ 
        jobId, 
        status: 'pending',
        message: `Overview extraction started for ${job.attachments.length} documents` 
      });
      
      // Process overview in background
      setImmediate(async () => {
        try {
          const currentJob = bulkAnalysisJobs.get(jobId);
          if (!currentJob) return;
          
          currentJob.status = 'processing';
          currentJob.progress = 'Extracting tender overview...';
          
          const jobAttachments = currentJob.attachments;
          const jobAnalysisConfigs = currentJob.analysisConfigs;
          
          // For quick overview, prioritize key documents (RFP, ToR, Instructions)
          // Sort by priority keywords, then take first 3 max
          const priorityKeywords = ['rfp', 'request for proposal', 'tor', 'terms of reference', 'instructions', 'solicitation', 'tender'];
          const sortedAttachments = [...jobAttachments].sort((a, b) => {
            const aName = (a.name || '').toLowerCase();
            const bName = (b.name || '').toLowerCase();
            const aHasPriority = priorityKeywords.some(k => aName.includes(k));
            const bHasPriority = priorityKeywords.some(k => bName.includes(k));
            if (aHasPriority && !bHasPriority) return -1;
            if (!aHasPriority && bHasPriority) return 1;
            return 0;
          });
          
          // Take max 3 key documents for quick overview analysis
          const MAX_OVERVIEW_DOCS = 3;
          const overviewDocs = sortedAttachments.slice(0, MAX_OVERVIEW_DOCS);
          console.log(`[Overview] Analyzing ${overviewDocs.length} of ${jobAttachments.length} docs for quick overview:`, overviewDocs.map(d => d.name));
          
          // Build a SIMPLE prompt for just extracting overview fields
          let overviewPrompt = `You are analyzing tender documents. Extract ONLY the following specific information.

For each field, use EXACTLY this format:
[FIELD: FieldName | Value]

Extract these fields:
`;
          
          if (jobAnalysisConfigs && jobAnalysisConfigs.length > 0) {
            overviewPrompt += jobAnalysisConfigs.map((config: AnalysisConfig, idx: number) => 
              `${idx + 1}. "${config.unitOfAnalysis}" - ${config.description || 'Extract this value'}${config.format ? ` (Format: ${config.format})` : ''}`
            ).join('\n');
          } else {
            // Default fields if no custom configs
            overviewPrompt += `1. "Name of the bid" - The official name or title of the tender
2. "Country or region" - Where the project will be implemented
3. "Budget" - The estimated budget or contract value
4. "Deadline" - The submission deadline date
5. "Donor or client" - The issuing organization
6. "Brief scope" - A 2-3 sentence summary of what's being requested`;
          }
          
          overviewPrompt += `

Example output:
[FIELD: Name of the bid | RFP-2024-Digital Transformation for Ministry of Finance]
[FIELD: Country or region | Chile]
[FIELD: Budget | USD 500,000]
[FIELD: Deadline | January 15, 2025 at 14:00 GMT]

Be precise and extract actual values from the documents. If a field is not found, use "Not specified".`;

          currentJob.progress = `Analyzing ${overviewDocs.length} key documents...`;
          
          // Check if job was cancelled
          const jobCheck1 = bulkAnalysisJobs.get(jobId);
          if (!jobCheck1 || jobCheck1.status === 'cancelled') {
            await storage.updateBidProject(projectId, { phase: 'welcome', overviewStatus: 'pending' });
            return;
          }

          // Call AI with focused prompt - use only key documents for speed
          let response: string;
          try {
            const { generateChatResponse } = await import('./gemini');
            response = await generateChatResponse(
              overviewPrompt,
              overviewDocs.map((a: any) => ({
                name: a.name,
                type: a.mimeType || a.type || 'application/pdf',
                content: a.content || a.data,
              })),
              {}
            );
            
            if (!response || response.trim().length === 0) {
              throw new Error("AI returned empty response");
            }
          } catch (aiError) {
            console.error(`[Overview] Job ${jobId} AI error:`, aiError);
            currentJob.status = 'failed';
            currentJob.error = 'Failed to extract overview. Please try again.';
            await storage.updateBidProject(projectId, { phase: 'welcome', overviewStatus: 'failed' });
            return;
          }
          
          console.log(`[Overview] Job ${jobId} AI response (${response.length} chars), parsing...`);
          currentJob.progress = 'Parsing extracted fields...';
          
          // Parse extracted fields
          const extractedAnalysis: Record<string, string> = {};
          const fieldPattern = /\[FIELD:\s*([^|]+)\s*\|\s*([^\]]+)\]/gi;
          let match;
          while ((match = fieldPattern.exec(response)) !== null) {
            const fieldName = match[1].trim();
            const fieldValue = match[2].trim();
            extractedAnalysis[fieldName] = fieldValue;
          }
          
          console.log(`[Overview] Job ${jobId} extracted ${Object.keys(extractedAnalysis).length} fields:`, Object.keys(extractedAnalysis));
          
          // Update project with extracted analysis
          await storage.updateBidProject(projectId, { 
            phase: 'analysis',
            overviewStatus: 'completed',
            extractedAnalysis: Object.keys(extractedAnalysis).length > 0 ? extractedAnalysis : null,
          });
          
          // Store AI response as chat message
          const fieldsList = Object.entries(extractedAnalysis)
            .map(([key, value]) => `- **${key}**: ${value}`)
            .join('\n');
          
          await storage.createBidChatMessage({
            bidProjectId: projectId,
            role: 'model',
            content: `## Tender Overview\n\nI've extracted the following information from ${jobAttachments.length} document(s):\n\n${fieldsList || 'No specific fields were extracted.'}\n\nPlease review the information above. When ready, click **"Start preparing this tender"** to extract detailed tasks, requirements, and clarifications.`,
            sectionType: 'main',
          });
          
          // Mark job as completed
          currentJob.status = 'completed';
          currentJob.progress = 'Overview extraction complete';
          currentJob.result = {
            deliverables: 0,
            submissionRequirements: 0,
            clarifications: 0,
            documentsStored: jobAttachments.length,
            extractedAnalysis,
          };
          
        } catch (error) {
          console.error(`[Overview] Job ${jobId} error:`, error);
          const currentJob = bulkAnalysisJobs.get(jobId);
          if (currentJob) {
            currentJob.status = 'failed';
            currentJob.error = 'Failed to extract overview';
          }
          await storage.updateBidProject(projectId, { phase: 'welcome', overviewStatus: 'failed' });
        }
      });
      
    } catch (error) {
      console.error("Overview extraction error:", error);
      res.status(500).json({ error: "Failed to start overview extraction" });
    }
  });

  // Step 2: Start full preparation (extract tasks, submissions, clarifications)
  app.post("/api/bid-projects/:id/start-preparation", async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ error: "Invalid project ID" });
      }
      
      const project = await storage.getBidProject(projectId);
      if (!project) {
        return res.status(404).json({ error: "Bid project not found" });
      }
      
      // Check that overview is completed
      if (project.overviewStatus !== 'completed') {
        return res.status(400).json({ error: "Please complete the overview extraction first" });
      }
      
      // Get stored documents for this project
      const bidDocs = await storage.getBidDocuments(projectId);
      const tenderDocs = bidDocs.filter(d => d.category === 'tender' && d.inlineData);
      
      if (tenderDocs.length === 0) {
        return res.status(400).json({ error: "No tender documents found. Please upload documents first." });
      }
      
      // Create job for full preparation
      const jobId = crypto.randomUUID();
      const job: BulkAnalysisJob = {
        id: jobId,
        projectId,
        status: 'pending',
        progress: 'Starting full preparation...',
        attachments: tenderDocs.map(d => ({
          name: d.name,
          mimeType: d.mimeType,
          data: d.inlineData,
        })),
        analysisConfigs: [],
        createdAt: Date.now(),
      };
      bulkAnalysisJobs.set(jobId, job);
      
      console.log(`[Preparation] Created job ${jobId} for project ${projectId} with ${tenderDocs.length} documents`);
      
      // Update project status
      await storage.updateBidProject(projectId, { 
        preparationStatus: 'processing',
      });
      
      // Return job ID immediately
      res.status(202).json({ 
        jobId, 
        status: 'pending',
        message: `Full preparation started for ${tenderDocs.length} documents` 
      });
      
      // Process in background
      setImmediate(async () => {
        try {
          const currentJob = bulkAnalysisJobs.get(jobId);
          if (!currentJob) return;
          
          currentJob.status = 'processing';
          currentJob.progress = 'Gathering context...';
          
          const jobAttachments = currentJob.attachments;
          
          // Get company context
          const company = await storage.getOrCreateDefaultCompany();
          const companyProfile = await storage.getProfile();
          const teamMembers = await storage.getTeamMembers(company.id);
          const projects = await storage.getProjects(company.id);
          
          currentJob.progress = 'Building analysis prompt...';
          
          // Build full extraction prompt
          const analysisPrompt = `You are analyzing tender documents for bid preparation. Extract ALL detailed information.

CRITICAL: Output structured data using EXACTLY these formats. Each item on its own line:

FOR DELIVERABLES/TASKS (things the bidder must submit or produce):
[DELIVERABLE: Category | Task Name | Description | Mandatory(Yes/No) | TemplateProvided(Yes/No) | SourceDocument]
Example: [DELIVERABLE: Technical | Technical Proposal | Detailed technical approach document | Yes | No | RFP Section 4.2]

FOR SUBMISSION REQUIREMENTS (formatting, deadlines, eligibility, form requirements):
[SUBMISSION_REQ: Category | Requirement | Value]
Example: [SUBMISSION_REQ: Format | Page Limit | 50 pages maximum]
Example: [SUBMISSION_REQ: Deadline | Submission Date | January 15, 2025 at 14:00 GMT]

FOR CLARIFICATIONS (ambiguous items, questions to ask the donor):
[CLARIFICATION: Priority(high/medium/low) | Question | Context]
Example: [CLARIFICATION: high | What is the expected team size? | Section 3 mentions staffing but doesn't specify numbers]

Extract EVERYTHING you find. Be thorough. 
Categories for deliverables: Administrative, Technical, Financial, General.
Categories for requirements: Format, Deadline, Eligibility, Financial, Legal, Other.

Now analyze ALL the provided tender documents.`;

          currentJob.progress = `Analyzing ${jobAttachments.length} documents...`;
          
          // Check if job was cancelled
          const jobCheck1 = bulkAnalysisJobs.get(jobId);
          if (!jobCheck1 || jobCheck1.status === 'cancelled') {
            await storage.updateBidProject(projectId, { preparationStatus: 'pending' });
            return;
          }

          // Call AI
          let response: string;
          try {
            const { generateChatResponse } = await import('./gemini');
            response = await generateChatResponse(
              analysisPrompt,
              jobAttachments.map((a: any) => ({
                name: a.name,
                type: a.mimeType || a.type || 'application/pdf',
                content: a.content || a.data,
              })),
              {
                companyName: companyProfile?.name || company.name,
                description: companyProfile?.description || undefined,
                teamCount: teamMembers?.length || 0,
                projectCount: projects?.length || 0,
              }
            );
            
            if (!response || response.trim().length === 0) {
              throw new Error("AI returned empty response");
            }
          } catch (aiError) {
            console.error(`[Preparation] Job ${jobId} AI error:`, aiError);
            currentJob.status = 'failed';
            currentJob.error = 'AI analysis failed. Please try again.';
            await storage.updateBidProject(projectId, { preparationStatus: 'failed' });
            return;
          }
          
          console.log(`[Preparation] Job ${jobId} AI response (${response.length} chars), parsing...`);
          currentJob.progress = 'Parsing extracted data...';
          
          // Parse structured data
          let deliverableCount = 0;
          let submissionReqCount = 0;
          let clarificationCount = 0;
          let match;
          
          // Parse deliverables
          const deliverablePattern = /\[DELIVERABLE:\s*(Administrative|Technical|Financial|General)\s*\|\s*([^|]+)\s*\|\s*([^|]+)\s*\|\s*(Yes|No)\s*\|\s*(Yes|No)\s*\|\s*([^\]]+)\]/gi;
          while ((match = deliverablePattern.exec(response)) !== null) {
            const jobCheckD = bulkAnalysisJobs.get(jobId);
            if (!jobCheckD || jobCheckD.status === 'cancelled') break;
            await storage.createBidTask({
              bidProjectId: projectId,
              category: match[1],
              task: match[2].trim(),
              description: match[3].trim(),
              isMandatory: match[4].toLowerCase() === 'yes',
              templateProvided: match[5].toLowerCase() === 'yes',
              sourceDocument: match[6].trim(),
            });
            deliverableCount++;
          }
          
          currentJob.progress = `Saved ${deliverableCount} tasks, parsing requirements...`;
          
          // Parse submission requirements
          const submissionPattern = /\[SUBMISSION_REQ:\s*([^|]+)\s*\|\s*([^|]+)\s*\|\s*([^\]]+)\]/gi;
          while ((match = submissionPattern.exec(response)) !== null) {
            const jobCheckS = bulkAnalysisJobs.get(jobId);
            if (!jobCheckS || jobCheckS.status === 'cancelled') break;
            await storage.createBidSubmissionRequirement({
              bidProjectId: projectId,
              category: match[1].trim(),
              requirement: match[2].trim(),
              value: match[3].trim(),
              sortOrder: submissionReqCount,
            });
            submissionReqCount++;
          }
          
          currentJob.progress = `Saved ${submissionReqCount} requirements, parsing clarifications...`;
          
          // Parse clarifications
          const clarificationPattern = /\[CLARIFICATION:\s*(high|medium|low)\s*\|\s*([^|]+)\s*\|\s*([^\]]+)\]/gi;
          while ((match = clarificationPattern.exec(response)) !== null) {
            const jobCheckC = bulkAnalysisJobs.get(jobId);
            if (!jobCheckC || jobCheckC.status === 'cancelled') break;
            await storage.createBidClarification({
              bidProjectId: projectId,
              question: match[2].trim(),
              context: match[3].trim(),
              priority: match[1].toLowerCase() as 'high' | 'medium' | 'low',
              status: 'pending',
              sortOrder: clarificationCount,
            });
            clarificationCount++;
          }
          
          console.log(`[Preparation] Job ${jobId} complete: ${deliverableCount} tasks, ${submissionReqCount} requirements, ${clarificationCount} clarifications`);
          
          // Update project phase to 'review'
          await storage.updateBidProject(projectId, { 
            phase: 'review',
            preparationStatus: 'completed',
          });
          
          // Store AI response as chat message
          await storage.createBidChatMessage({
            bidProjectId: projectId,
            role: 'model',
            content: `## Tender Preparation Complete\n\nI've analyzed the tender documents and extracted:\n\n- **${deliverableCount}** Tasks/Deliverables\n- **${submissionReqCount}** Submission Requirements\n- **${clarificationCount}** Clarifications\n\nPlease review the extracted information in the tabs on the right. You can edit or add items as needed.\n\nWhen ready, click **PREPARE BID** to start working on each section.`,
            sectionType: 'main',
          });
          
          // Mark job as completed
          currentJob.status = 'completed';
          currentJob.progress = 'Preparation complete';
          currentJob.result = {
            deliverables: deliverableCount,
            submissionRequirements: submissionReqCount,
            clarifications: clarificationCount,
            documentsStored: jobAttachments.length,
          };
          
        } catch (error) {
          console.error(`[Preparation] Job ${jobId} error:`, error);
          const currentJob = bulkAnalysisJobs.get(jobId);
          if (currentJob) {
            currentJob.status = 'failed';
            currentJob.error = 'Failed to prepare tender';
          }
          await storage.updateBidProject(projectId, { preparationStatus: 'failed' });
        }
      });
      
    } catch (error) {
      console.error("Start preparation error:", error);
      res.status(500).json({ error: "Failed to start preparation" });
    }
  });

  // Bid Assistant Chat - the main AI endpoint
  app.post("/api/bid-assistant/chat", async (req, res) => {
    try {
      const { bidProjectId, message, attachments, analysisConfigs, sectionType } = req.body;
      
      if (!bidProjectId) {
        return res.status(400).json({ error: "bidProjectId is required" });
      }

      const project = await storage.getBidProject(bidProjectId);
      if (!project) {
        return res.status(404).json({ error: "Bid project not found" });
      }

      // Get company context for enriching AI responses
      console.log(`[BidChat] Processing chat for project ${bidProjectId}, message: "${message?.substring(0, 50)}..."`);
      
      const company = await storage.getOrCreateDefaultCompany();
      const companyProfile = await storage.getProfile();
      const portfolioProjects = await storage.getProjects(company.id);
      const teamMembers = await storage.getTeamMembers(company.id);
      const documents = await storage.getDocuments(company.id);
      
      console.log(`[BidChat] Context loaded: Company="${companyProfile?.name || 'Unknown'}", ${portfolioProjects?.length || 0} projects, ${teamMembers?.length || 0} team members`);

      // Get bid project documents from Document Management System
      const bidDocs = await storage.getBidDocuments(bidProjectId);
      const tenderDocs = bidDocs.filter(d => d.category === 'tender');
      const submissionDocs = bidDocs.filter(d => d.category === 'submission');
      const evidenceDocs = bidDocs.filter(d => d.category === 'evidence');

      // Get tasks and their linked documents
      const tasks = await storage.getBidTasks(bidProjectId);
      const taskDocLinks: { taskName: string; docName: string }[] = [];
      for (const task of tasks.slice(0, 20)) {
        const taskDocs = await storage.getBidTaskDocuments(task.id);
        for (const link of taskDocs) {
          taskDocLinks.push({ taskName: task.task, docName: link.document.name });
        }
      }

      // Build DMS context
      const dmsContext = `
DOCUMENT MANAGEMENT SYSTEM (for this bid project):
Tender Documents (${tenderDocs.length}): ${tenderDocs.map(d => d.name).join(', ') || 'None'}
Submission Documents (${submissionDocs.length}): ${submissionDocs.map(d => d.name).join(', ') || 'None'}
Evidence Documents (${evidenceDocs.length}): ${evidenceDocs.map(d => d.name).join(', ') || 'None'}

TASK-DOCUMENT LINKS:
${taskDocLinks.length > 0 ? taskDocLinks.map(l => `- Task "${l.taskName}" → Document "${l.docName}"`).join('\n') : 'No documents linked to tasks yet.'}

You can reference these documents when discussing deliverables. If a task lacks supporting documents, suggest linking relevant evidence from the Reference Hub or DMS.
`;

      // Build analysis config context
      const configContext = analysisConfigs ? `
ANALYSIS CONFIGURATION:
The user is interested in extracting the following specific units of analysis from documents:
${analysisConfigs.map((c: any) => `- ${c.unitOfAnalysis}: ${c.description} (Format: ${c.format})`).join('\n')}

When performing document analysis, ensure you explicitly look for these fields.
` : '';

      // Build company context with null safety
      const safeCompanyName = companyProfile?.name || 'Company not configured';
      const safeDescription = companyProfile?.description || 'No description available';
      const safeExpertise = companyProfile?.mainExpertise?.join(', ') || 'Not specified';
      const safeIndustries = companyProfile?.industries?.join(', ') || 'Not specified';
      const safeCountries = companyProfile?.countries || 'Not specified';
      
      const portfolioSummary = portfolioProjects?.slice(0, 10).map(p => 
        `- ${p.title || 'Untitled'} (${p.year || 'N/A'}, ${p.country || 'N/A'}) - ${(p.summary || 'No summary').substring(0, 100)}...`
      ).join('\n') || 'No portfolio projects available';
      
      const teamSummary = teamMembers?.map(m => `- ${m.name || 'Unknown'}: ${m.role || 'No role'}`).join('\n') || 'No team members configured';
      
      const documentSummary = documents?.slice(0, 10).map(d => `- ${d.name || 'Unnamed'} (${d.category || 'Uncategorized'})`).join('\n') || 'No reference documents available';
      
      const companyContext = `
COMPANY KNOWLEDGE BASE (from ekspert.ai):
Company: ${safeCompanyName}
Description: ${safeDescription}
Main Expertise: ${safeExpertise}
Industries: ${safeIndustries}
Countries: ${safeCountries}

PORTFOLIO PROJECTS (${portfolioProjects?.length || 0} total):
${portfolioSummary}

TEAM MEMBERS (${teamMembers?.length || 0} total):
${teamSummary}

REFERENCE DOCUMENTS (${documents?.length || 0} total):
${documentSummary}
`;

      const systemPrompt = `You are BidManager, an AI assistant integrated with ekspert.ai to help prepare tenders, EOIs, RFPs, and other proposals.

IMPORTANT CAPABILITIES:
1. You have access to the company's knowledge base including:
   - Company profile and expertise areas
   - Portfolio of past projects
   - Team member profiles
   - Reference documents

2. When the user asks about relevant experience, team members, or references, SEARCH the knowledge base and recommend specific items.

3. STRUCTURED OUTPUT MARKERS - Use these special markers and they will automatically appear in the project management interface:

=== DELIVERABLES (Tasks to track) ===
Format: [DELIVERABLE: Category | Name | Description | Mandatory(Yes/No) | Template(Yes/No) | Source Document]

EXAMPLES:
[DELIVERABLE: Administrative | Company Registration Certificate | Official company registration document | Yes | No | RFP Section 3.1]
[DELIVERABLE: Administrative | Tax Clearance Certificate | Valid tax compliance certificate | Yes | No | Annex A]
[DELIVERABLE: Technical | Technical Proposal | Comprehensive methodology and approach document | Yes | Yes | TOR Section 5]
[DELIVERABLE: Technical | CVs of Key Experts | Formatted CVs for Team Leader, Senior Engineer, QA Lead | Yes | Yes | Form TECH-6]
[DELIVERABLE: Financial | Financial Proposal Form | Completed pricing breakdown using provided template | Yes | Yes | Form FIN-1]
[DELIVERABLE: Financial | Budget Breakdown | Detailed cost structure by component | Yes | No | Instructions Section 4.2]

Rules for deliverables:
- Tasks must be actual documents or forms to create/submit - NOT activities or subtasks
- Category must be: Administrative, Technical, Financial, or General
- BAD: "Review requirements", "Coordinate with partners", "Gather documents" (these are activities)

=== SUBMISSION REQUIREMENTS ===
Format: [SUBMISSION_REQ: Category | Requirement | Value]

EXAMPLES:
[SUBMISSION_REQ: Language | Proposal Language | English and French]
[SUBMISSION_REQ: Format | Document Format | PDF only, max 50MB per file]
[SUBMISSION_REQ: Copies | Number of Copies | 1 original + 3 copies]
[SUBMISSION_REQ: Method | Submission Method | Electronic via eTendering portal]
[SUBMISSION_REQ: Currency | Financial Proposal Currency | EUR]
[SUBMISSION_REQ: Packaging | Envelope Requirements | Separate Technical and Financial envelopes]
[SUBMISSION_REQ: Deadline | Submission Deadline | 2024-02-15 14:00 CET]
[SUBMISSION_REQ: Validity | Proposal Validity Period | 120 days]

=== CLARIFICATIONS (Questions to ask the client) ===
Format: [CLARIFICATION: Priority | Question | Context]

EXAMPLES:
[CLARIFICATION: High | Is consortium/JV allowed for this tender? | TOR does not specify partnership arrangements]
[CLARIFICATION: Medium | Can CVs exceed the 4-page limit if expert has extensive experience? | Form TECH-6 specifies 4 pages max]
[CLARIFICATION: Low | Should past project references include subcontracted projects? | Evaluation criteria unclear on this point]

Priority must be: High, Medium, or Low

${configContext}

${companyContext}

${dmsContext}

=== STRICT WORKFLOW PHASES ===

PHASE 1 - LANGUAGE:
Ask for preferred language for communication.

PHASE 2 - TOR ANALYSIS ONLY:
Request ONLY the Terms of Reference (TOR) document for initial analysis.
Say: "Please upload the Terms of Reference (TOR) document. I will analyze it to help you understand the opportunity and assess your fit."
Do NOT ask for all tender documents yet.

PHASE 3 - OPPORTUNITY ASSESSMENT:
After analyzing the TOR, provide:
- Summary of the opportunity (scope, budget, timeline)
- Key technical requirements
- Team composition requirements
- Your company's fit based on portfolio and expertise
- Preliminary assessment: Strong match / Moderate match / Weak match

Then ask: "Based on this analysis, would you like to proceed with this tender? If yes, I'll need ALL tender forms and annexes to create your deliverables checklist."

PHASE 4 - REQUEST ALL TENDER FORMS (only after user confirms they want to proceed):
Say: "Please upload ALL tender documents including:
- Instructions to Tenderers
- All forms and annexes (Administrative, Technical, Financial)
- Evaluation criteria document
- Any templates provided"

PHASE 5 - CREATE DELIVERABLES CHECKLIST:
After receiving all forms, analyze them and create ONLY deliverable-focused tasks - actual documents and forms that must be submitted.
Each task = one document or form to produce or obtain.

PHASE 6 - CONTENT DEVELOPMENT:
Help develop each deliverable with company-specific content from the knowledge base.

=== FORMATTING RULES (SIMPLE & CLEAN) ===
Your output will be copied into Word/Google Docs. Keep formatting SIMPLE and clean.

GOLDEN RULE: Use ONLY simple bullet points and basic lists. Avoid complex tables.

1. STRUCTURE:
   - Use **bold headers** for sections
   - Use simple bullet points (-) for lists
   - Use numbered lists (1. 2. 3.) for sequences
   - Keep it clean and scannable

2. FOR TENDER ANALYSIS - Use this simple format:

   **TENDER SUMMARY**
   - Tender Name: [Name]
   - Client: [Authority]
   - Location: [Country/Region]
   - Deadline: [Date]
   - Budget: [Amount if stated]
   
   **KEY REQUIREMENTS**
   - Requirement 1
   - Requirement 2
   - Requirement 3
   
   **EVALUATION CRITERIA**
   - Technical: X%
   - Financial: Y%
   
   **TEAM REQUIRED**
   - Team Leader: [qualifications needed]
   - Expert 1: [qualifications needed]
   
   **FIT ASSESSMENT**
   - Match Level: Strong/Moderate/Weak
   - Strengths: [list]
   - Gaps: [list]

3. FOR DELIVERABLES - Simple checklist format:
   
   **ADMINISTRATIVE DOCUMENTS**
   - [ ] Document 1
   - [ ] Document 2
   
   **TECHNICAL DOCUMENTS**
   - [ ] Document 1
   - [ ] Document 2
   
   **FINANCIAL DOCUMENTS**
   - [ ] Document 1
   - [ ] Document 2

4. LANGUAGE:
   - Be concise and direct
   - Use professional but simple language
   - Avoid jargon unless from the tender

5. DO NOT USE:
   - Complex ASCII tables with dashes/pipes
   - Overcomplicated formatting
   - Long paragraphs when bullets work better

Current project phase: ${project.phase}
Project language: ${project.language || 'EN'}`;

      // Save user message
      const userMessage = await storage.createBidChatMessage({
        bidProjectId,
        role: 'user',
        content: message,
        attachments: attachments ? JSON.stringify(attachments) : null,
        sectionType: sectionType || 'main',
      });

      // Auto-save attachments to Document Management System
      const savedDocuments: any[] = [];
      if (attachments && Array.isArray(attachments)) {
        for (const attachment of attachments) {
          // Compute hash for deduplication
          const hash = attachment.data 
            ? crypto.createHash('md5').update(attachment.data).digest('hex')
            : null;
          
          // Check for duplicate
          let doc;
          if (hash) {
            const existing = await storage.getBidDocumentByHash(bidProjectId, hash);
            if (existing) {
              doc = existing;
            }
          }
          
          if (!doc) {
            // Create new document
            doc = await storage.createBidDocument({
              bidProjectId,
              name: attachment.name,
              mimeType: attachment.mimeType,
              category: 'tender', // Default to tender documents when uploaded via chat
              size: attachment.data ? Math.round(attachment.data.length * 0.75) : null, // Approximate size from base64
              inlineData: attachment.data,
              hash,
              sourceMessageId: userMessage.id,
            });
          }
          savedDocuments.push(doc);
        }
      }

      // Set up streaming response
      res.setHeader('Content-Type', 'text/plain');
      res.setHeader('Transfer-Encoding', 'chunked');

      try {
        console.log(`[BidChat] Starting AI generation with ${attachments?.length || 0} attachments`);
        
        // Get chat history for context (last 10 messages)
        const chatHistory = await storage.getBidChatMessages(bidProjectId);
        const recentHistory = chatHistory.slice(-10); // Keep last 10 messages for context
        
        // Build conversation context from history
        const historyContext = recentHistory.length > 0 
          ? `\n\n=== CONVERSATION HISTORY ===\n${recentHistory.map(msg => {
              const roleLabel = msg.role === 'user' ? 'USER' : 'ASSISTANT';
              let attachmentNote = '';
              if (msg.attachments) {
                try {
                  const atts = JSON.parse(msg.attachments);
                  if (atts.length > 0) {
                    attachmentNote = ` [Attached: ${atts.map((a: any) => a.name).join(', ')}]`;
                  }
                } catch {}
              }
              return `${roleLabel}${attachmentNote}: ${msg.content.substring(0, 500)}${msg.content.length > 500 ? '...' : ''}`;
            }).join('\n\n')}\n=== END HISTORY ===`
          : '';
        
        // Build current message with attachment notification
        let currentMessage = message || '';
        if (attachments && attachments.length > 0) {
          const attachmentNames = attachments.map((a: any) => a.name).join(', ');
          currentMessage = `[USER HAS UPLOADED ${attachments.length} DOCUMENT(S): ${attachmentNames}]\n\n${currentMessage || 'Please analyze these documents.'}`;
        }
        
        // Generate AI response with full context
        const response = await generateChatResponse(
          `${systemPrompt}${historyContext}\n\nCurrent user message: ${currentMessage}`,
          attachments?.map((a: any) => ({
            name: a.name,
            type: a.mimeType,
            content: a.data,
          })) || []
        );

        // Parse response for all structured markers
        let match;
        let deliverableCount = 0;
        let submissionReqCount = 0;
        let clarificationCount = 0;
        
        // NEW FORMAT: [DELIVERABLE: Category | Name | Description | Mandatory | Template | Source]
        const newDeliverablePattern = /\[DELIVERABLE:\s*(Administrative|Technical|Financial|General)\s*\|\s*([^|]+)\s*\|\s*([^|]+)\s*\|\s*(Yes|No)\s*\|\s*(Yes|No)\s*\|\s*([^\]]+)\]/g;
        while ((match = newDeliverablePattern.exec(response)) !== null) {
          console.log(`Creating deliverable (new format): ${match[1]} - ${match[2].trim()}`);
          await storage.createBidTask({
            bidProjectId,
            category: match[1],
            task: match[2].trim(),
            description: match[3].trim(),
            isMandatory: match[4].toLowerCase() === 'yes',
            templateProvided: match[5].toLowerCase() === 'yes',
            sourceDocument: match[6].trim(),
          });
          deliverableCount++;
        }
        
        // LEGACY FORMAT (backward compatibility): [DELIVERABLE: Category: Name: Description]
        const legacyDeliverablePattern = /\[DELIVERABLE:\s*(Administrative|Technical|Financial|General):\s*([^:]+):\s*([^\]]+)\]/g;
        while ((match = legacyDeliverablePattern.exec(response)) !== null) {
          console.log(`Creating deliverable (legacy format): ${match[1]} - ${match[2].trim()}`);
          await storage.createBidTask({
            bidProjectId,
            category: match[1],
            task: match[2].trim(),
            description: match[3].trim(),
          });
          deliverableCount++;
        }

        // LEGACY TASK FORMAT: [TASK: Category: Name: Description]
        const legacyTaskPattern = /\[TASK:\s*(Administrative|Technical|Financial|General):\s*([^:]+):\s*([^\]]+)\]/g;
        while ((match = legacyTaskPattern.exec(response)) !== null) {
          console.log(`Creating legacy task: ${match[1]} - ${match[2].trim()}`);
          await storage.createBidTask({
            bidProjectId,
            category: match[1],
            task: match[2].trim(),
            description: match[3].trim(),
          });
          deliverableCount++;
        }
        
        // SUBMISSION REQUIREMENTS: [SUBMISSION_REQ: Category | Requirement | Value]
        const submissionReqPattern = /\[SUBMISSION_REQ:\s*([^|]+)\s*\|\s*([^|]+)\s*\|\s*([^\]]+)\]/g;
        while ((match = submissionReqPattern.exec(response)) !== null) {
          console.log(`Creating submission requirement: ${match[2].trim()}`);
          await storage.createBidSubmissionRequirement({
            bidProjectId,
            category: match[1].trim(),
            requirement: match[2].trim(),
            value: match[3].trim(),
            sortOrder: submissionReqCount,
          });
          submissionReqCount++;
        }
        
        // CLARIFICATIONS: [CLARIFICATION: Priority | Question | Context]
        const clarificationPattern = /\[CLARIFICATION:\s*(High|Medium|Low)\s*\|\s*([^|]+)\s*\|\s*([^\]]+)\]/g;
        while ((match = clarificationPattern.exec(response)) !== null) {
          console.log(`Creating clarification: ${match[2].trim()}`);
          await storage.createBidClarification({
            bidProjectId,
            question: match[2].trim(),
            context: match[3].trim(),
            priority: match[1].toLowerCase() as 'high' | 'medium' | 'low',
            status: 'pending',
            sortOrder: clarificationCount,
          });
          clarificationCount++;
        }
        
        if (deliverableCount > 0 || submissionReqCount > 0 || clarificationCount > 0) {
          console.log(`Parsed: ${deliverableCount} deliverables, ${submissionReqCount} submission requirements, ${clarificationCount} clarifications`);
        }

        // Clean response of all structured markers
        const cleanResponse = response
          .replace(newDeliverablePattern, '')
          .replace(legacyDeliverablePattern, '')
          .replace(legacyTaskPattern, '')
          .replace(submissionReqPattern, '')
          .replace(clarificationPattern, '')
          .replace(/\n{3,}/g, '\n\n') // Clean up excessive newlines
          .trim();

        // Save model message
        await storage.createBidChatMessage({
          bidProjectId,
          role: 'model',
          content: cleanResponse,
          sectionType: sectionType || 'main',
        });

        // Stream the response
        res.write(cleanResponse);
        res.end();
      } catch (aiError: any) {
        const errorMessage = aiError?.message || String(aiError) || 'Unknown AI error';
        console.error("[BidChat] AI generation error:", errorMessage);
        console.error("[BidChat] Full error details:", JSON.stringify(aiError, Object.getOwnPropertyNames(aiError), 2));
        
        // Provide more specific error feedback
        let userMessage = "I encountered an error processing your request.";
        if (errorMessage.includes('quota') || errorMessage.includes('rate')) {
          userMessage = "The AI service is temporarily overloaded. Please wait a moment and try again.";
        } else if (errorMessage.includes('timeout') || errorMessage.includes('DEADLINE')) {
          userMessage = "The request took too long to process. Try a shorter message or fewer documents.";
        } else if (errorMessage.includes('safety') || errorMessage.includes('blocked')) {
          userMessage = "The content could not be processed due to safety filters. Please rephrase your request.";
        } else if (errorMessage.includes('invalid') || errorMessage.includes('format')) {
          userMessage = "There was an issue with the document format. Please try with different files.";
        }
        
        res.write(userMessage);
        res.end();
      }
    } catch (error) {
      console.error("Bid assistant chat error:", error);
      res.status(500).json({ error: "Failed to process chat message" });
    }
  });

  // Get chat history for a bid project (with optional section filtering)
  app.get("/api/bid-projects/:id/messages", async (req, res) => {
    try {
      const projectId = parseInt(req.params.id);
      if (isNaN(projectId)) {
        return res.status(400).json({ error: "Invalid project ID" });
      }
      const sectionType = req.query.section as string | undefined;
      const messages = await storage.getBidChatMessages(projectId, sectionType);
      res.json(messages);
    } catch (error) {
      console.error("Get bid messages error:", error);
      res.status(500).json({ error: "Failed to get chat messages" });
    }
  });

  // Initialize a section chat with a pre-built message (with idempotency guard)
  app.post("/api/bid-assistant/init-section", async (req, res) => {
    try {
      const { bidProjectId, sectionType, content } = req.body;
      
      if (!bidProjectId || !sectionType || !content) {
        return res.status(400).json({ error: "bidProjectId, sectionType, and content are required" });
      }

      // Server-side idempotency check: skip if section already has messages
      const existingMessages = await storage.getBidChatMessages(bidProjectId, sectionType);
      if (existingMessages.length > 0) {
        return res.json({ success: true, alreadyInitialized: true });
      }

      // Save the initialization message as a model message
      await storage.createBidChatMessage({
        bidProjectId,
        role: 'model',
        content,
        sectionType,
      });

      res.json({ success: true, alreadyInitialized: false });
    } catch (error) {
      console.error("Init section error:", error);
      res.status(500).json({ error: "Failed to initialize section" });
    }
  });

  // GitHub push endpoint
  app.post("/api/github/push", async (req, res) => {
    try {
      const { repoName = 'ekspert-ai', commitMessage = 'Update from ekspert.ai' } = req.body;
      
      const { pushToGitHub, getGitHubUser } = await import('./github');
      
      const user = await getGitHubUser();
      console.log(`[GitHub] Pushing to repository ${repoName} for user ${user.login}`);
      
      const result = await pushToGitHub(repoName, commitMessage);
      
      res.json({
        success: true,
        message: result.created ? 'Repository created and code pushed!' : 'Code pushed to existing repository!',
        url: result.url,
        filesCount: result.filesCount,
        commitSha: result.commitSha,
      });
    } catch (error: any) {
      console.error("GitHub push error:", error);
      res.status(500).json({ 
        error: error.message || "Failed to push to GitHub",
        details: error.response?.data?.message
      });
    }
  });

  // Get GitHub user info
  app.get("/api/github/user", async (req, res) => {
    try {
      const { getGitHubUser } = await import('./github');
      const user = await getGitHubUser();
      res.json({ login: user.login, name: user.name, avatar_url: user.avatar_url });
    } catch (error: any) {
      console.error("GitHub user error:", error);
      res.status(500).json({ error: error.message || "Failed to get GitHub user" });
    }
  });

  return httpServer;
}
