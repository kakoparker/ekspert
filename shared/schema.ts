import { z } from "zod";
import { pgTable, text, integer, timestamp, boolean, jsonb, serial, varchar, index } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";

// ============================================================================
// DATABASE TABLES - Knowledge Graph Architecture
// ============================================================================

// Companies table - main entity
export const companies = pgTable("companies", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().default(""),
  legalName: text("legal_name").default(""),
  contactEmail: text("contact_email").default(""),
  phone: text("phone").default(""),
  address: text("address").default(""),
  countries: text("countries").default(""),
  taxId: text("tax_id").default(""),
  description: text("description").default(""),
  logoUrl: text("logo_url"),
  brandPrimary: text("brand_primary").default("#4f46e5"),
  brandSecondary: text("brand_secondary").default("#7c3aed"),
  brandText: text("brand_text").default("#1e293b"),
  brandBackground: text("brand_background").default("#ffffff"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Skills/Expertise areas - reusable across entities
export const skills = pgTable("skills", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  category: text("category"), // e.g., "technical", "domain", "soft"
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Industries - reusable across entities
export const industries = pgTable("industries", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  description: text("description"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Team members
export const teamMembers = pgTable("team_members", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  name: text("name").notNull(),
  role: text("role").notNull(),
  summary: text("summary").default(""),
  imageUrl: text("image_url"),
  cvUrl: text("cv_url"),
  email: text("email"),
  location: text("location"),
  yearsExperience: integer("years_experience"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Projects/Portfolio items
export const projects = pgTable("projects", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  title: text("title").notNull(),
  year: text("year"),
  country: text("country"),
  client: text("client"),
  summary: text("summary").default(""),
  detailedDescription: text("detailed_description"),
  imageUrl: text("image_url"),
  validationStatus: text("validation_status").default("not-validated"), // 'validated', 'semi-validated', 'not-validated'
  contractValue: text("contract_value"),
  duration: text("duration"),
  isPublic: boolean("is_public").default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  countryIdx: index("project_country_idx").on(table.country),
  statusIdx: index("project_status_idx").on(table.validationStatus),
}));

// Services/Products offered
export const services = pgTable("services", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  title: text("title").notNull(),
  description: text("description").default(""),
  type: text("type").default("service"), // 'service' or 'product'
  imageUrl: text("image_url"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Documents - central document store
export const documents = pgTable("documents", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  name: text("name").notNull(),
  type: text("type").notNull(), // 'pdf', 'docx', 'image', etc.
  category: text("category"), // 'legal', 'financial', 'marketing', 'technical', 'cv', 'project'
  url: text("url"),
  size: text("size"),
  content: text("content"), // Extracted text content for AI processing
  aiSummary: text("ai_summary"), // AI-generated summary
  metadata: jsonb("metadata"), // Flexible metadata storage
  isProcessed: boolean("is_processed").default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  categoryIdx: index("document_category_idx").on(table.category),
  typeIdx: index("document_type_idx").on(table.type),
}));

// Document chunks for vector search (will add embeddings later)
export const documentChunks = pgTable("document_chunks", {
  id: serial("id").primaryKey(),
  documentId: integer("document_id").references(() => documents.id).notNull(),
  chunkIndex: integer("chunk_index").notNull(),
  content: text("content").notNull(),
  tokenCount: integer("token_count"),
  // embedding column will be added when pgvector is set up
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Reference sections (for organizing documents in UI)
export const referenceSections = pgTable("reference_sections", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  title: text("title").notNull(),
  description: text("description"),
  sortOrder: integer("sort_order").default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Chat messages for ProfileGPT
export const chatMessages = pgTable("chat_messages", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id),
  role: text("role").notNull(), // 'user' or 'model'
  content: text("content").notNull(),
  attachments: jsonb("attachments"), // [{name, type, url}]
  contextUsed: jsonb("context_used"), // What context was provided to AI
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// ============================================================================
// JUNCTION TABLES - Knowledge Graph Relationships
// ============================================================================

// Company <-> Industry (many-to-many)
export const companyIndustries = pgTable("company_industries", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  industryId: integer("industry_id").references(() => industries.id).notNull(),
});

// Company <-> Skill (main expertise areas)
export const companySkills = pgTable("company_skills", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  skillId: integer("skill_id").references(() => skills.id).notNull(),
});

// Team Member <-> Skill (many-to-many)
export const teamMemberSkills = pgTable("team_member_skills", {
  id: serial("id").primaryKey(),
  teamMemberId: integer("team_member_id").references(() => teamMembers.id).notNull(),
  skillId: integer("skill_id").references(() => skills.id).notNull(),
  proficiencyLevel: text("proficiency_level"), // 'expert', 'advanced', 'intermediate'
});

// Team Member <-> Project (many-to-many - who worked on what)
export const projectTeamMembers = pgTable("project_team_members", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").references(() => projects.id).notNull(),
  teamMemberId: integer("team_member_id").references(() => teamMembers.id).notNull(),
  role: text("role"), // Role on this specific project
});

// Project <-> Skill (what skills were demonstrated)
export const projectSkills = pgTable("project_skills", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").references(() => projects.id).notNull(),
  skillId: integer("skill_id").references(() => skills.id).notNull(),
});

// Project <-> Document (supporting documents)
export const projectDocuments = pgTable("project_documents", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").references(() => projects.id).notNull(),
  documentId: integer("document_id").references(() => documents.id).notNull(),
});

// Team Member <-> Document (CVs, certifications, etc.)
export const teamMemberDocuments = pgTable("team_member_documents", {
  id: serial("id").primaryKey(),
  teamMemberId: integer("team_member_id").references(() => teamMembers.id).notNull(),
  documentId: integer("document_id").references(() => documents.id).notNull(),
});

// Reference Section <-> Document
export const sectionDocuments = pgTable("section_documents", {
  id: serial("id").primaryKey(),
  sectionId: integer("section_id").references(() => referenceSections.id).notNull(),
  documentId: integer("document_id").references(() => documents.id).notNull(),
});

// ============================================================================
// BID ASSISTANT TABLES - Tender Preparation Workflow
// ============================================================================

// Bid projects - main tender preparation projects
export const bidProjects = pgTable("bid_projects", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  name: text("name").notNull().default("New Tender Project"),
  assistantName: text("assistant_name").default("Bid Assistant"), // Customizable AI assistant name
  status: text("status").default("active"), // 'active', 'submitted', 'won', 'lost', 'archived'
  phase: text("phase").default("welcome"), // 'welcome', 'analysis', 'review', 'preparation', 'completion'
  language: text("language").default("EN"),
  isConsortium: boolean("is_consortium").default(false),
  consortiumPartners: jsonb("consortium_partners"), // [{name, profile, projects}]
  tenderName: text("tender_name"),
  tenderCountry: text("tender_country"),
  tenderBudget: text("tender_budget"),
  tenderDeadline: timestamp("tender_deadline"),
  tenderDonor: text("tender_donor"),
  sectionsInitialized: boolean("sections_initialized").default(false), // Whether section tabs have been created
  extractedAnalysis: jsonb("extracted_analysis"), // Analysis results from TOR documents
  overviewStatus: text("overview_status").default("pending"), // 'pending', 'processing', 'completed', 'failed'
  preparationStatus: text("preparation_status").default("pending"), // 'pending', 'processing', 'completed', 'failed'
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  statusIdx: index("bid_project_status_idx").on(table.status),
  phaseIdx: index("bid_project_phase_idx").on(table.phase),
}));

// Bid tasks - deliverables for the tender
export const bidTasks = pgTable("bid_tasks", {
  id: serial("id").primaryKey(),
  bidProjectId: integer("bid_project_id").references(() => bidProjects.id).notNull(),
  task: text("task").notNull(),
  description: text("description"),
  category: text("category").notNull().default("General"), // 'Administrative', 'Technical', 'Financial', 'General'
  status: text("status").default("Pending"), // 'Pending', 'In Progress', 'Review', 'Done'
  responsible: text("responsible").default("Unassigned"),
  documentId: integer("document_id").references(() => documents.id),
  sortOrder: integer("sort_order").default(0),
  isMandatory: boolean("is_mandatory").default(true),
  templateProvided: boolean("template_provided").default(false),
  sourceDocument: text("source_document"),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  projectIdx: index("bid_task_project_idx").on(table.bidProjectId),
  categoryIdx: index("bid_task_category_idx").on(table.category),
}));

// Bid submission requirements - submission guidelines from tender
export const bidSubmissionRequirements = pgTable("bid_submission_requirements", {
  id: serial("id").primaryKey(),
  bidProjectId: integer("bid_project_id").references(() => bidProjects.id).notNull(),
  requirement: text("requirement").notNull(),
  value: text("value"),
  category: text("category").default("general"), // 'deadline', 'format', 'language', 'method', 'general'
  sortOrder: integer("sort_order").default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  projectIdx: index("bid_submission_req_project_idx").on(table.bidProjectId),
}));

// Bid clarifications - questions/clarifications needed from tender
export const bidClarifications = pgTable("bid_clarifications", {
  id: serial("id").primaryKey(),
  bidProjectId: integer("bid_project_id").references(() => bidProjects.id).notNull(),
  question: text("question").notNull(),
  context: text("context"),
  status: text("status").default("pending"), // 'pending', 'submitted', 'answered', 'resolved'
  answer: text("answer"),
  priority: text("priority").default("medium"), // 'high', 'medium', 'low'
  sortOrder: integer("sort_order").default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  projectIdx: index("bid_clarification_project_idx").on(table.bidProjectId),
  statusIdx: index("bid_clarification_status_idx").on(table.status),
}));

// Bid analysis configs - customizable extraction templates
export const bidAnalysisConfigs = pgTable("bid_analysis_configs", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id).notNull(),
  unitOfAnalysis: text("unit_of_analysis").notNull(),
  description: text("description"),
  format: text("format"),
  isDefault: boolean("is_default").default(false),
  sortOrder: integer("sort_order").default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Bid chat messages - conversation history for each bid project
export const bidChatMessages = pgTable("bid_chat_messages", {
  id: serial("id").primaryKey(),
  bidProjectId: integer("bid_project_id").references(() => bidProjects.id).notNull(),
  role: text("role").notNull(), // 'user' or 'model'
  content: text("content").notNull(),
  attachments: jsonb("attachments"), // [{name, mimeType, data}]
  toolCalls: jsonb("tool_calls"), // Record of any tool calls made
  sectionType: text("section_type").default("main"), // 'main', 'administrative', 'technical', 'financial' - for multi-tab chat
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  projectSectionIdx: index("bid_chat_project_section_idx").on(table.bidProjectId, table.sectionType),
}));

// Bid documents - Document Management System for tender documents
export const bidDocuments = pgTable("bid_documents", {
  id: serial("id").primaryKey(),
  bidProjectId: integer("bid_project_id").references(() => bidProjects.id).notNull(),
  name: text("name").notNull(),
  mimeType: text("mime_type").notNull(),
  category: text("category").default("tender"), // 'tender', 'submission', 'evidence', 'template', 'reference'
  size: integer("size"),
  inlineData: text("inline_data"), // Base64 content for small files
  aiSummary: text("ai_summary"), // AI-generated summary for context
  hash: text("hash"), // For deduplication
  sourceMessageId: integer("source_message_id").references(() => bidChatMessages.id), // Which chat message uploaded this
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  projectIdx: index("bid_document_project_idx").on(table.bidProjectId),
  categoryIdx: index("bid_document_category_idx").on(table.category),
  hashIdx: index("bid_document_hash_idx").on(table.hash),
}));

// Bid task documents - Junction table for linking tasks to documents
export const bidTaskDocuments = pgTable("bid_task_documents", {
  id: serial("id").primaryKey(),
  bidTaskId: integer("bid_task_id").references(() => bidTasks.id).notNull(),
  bidDocumentId: integer("bid_document_id").references(() => bidDocuments.id).notNull(),
  relationType: text("relation_type").default("source"), // 'source' (TOR requirement), 'output' (generated doc), 'reference'
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  taskIdx: index("bid_task_doc_task_idx").on(table.bidTaskId),
  docIdx: index("bid_task_doc_doc_idx").on(table.bidDocumentId),
}));

// ============================================================================
// VALIDATION TABLES - Experience/Portfolio Validation
// ============================================================================

// Validation tokens for email testimonials
export const validationTokens = pgTable("validation_tokens", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").references(() => projects.id).notNull(),
  token: text("token").notNull().unique(), // Unique token for one-click validation
  clientEmail: text("client_email").notNull(),
  clientName: text("client_name").notNull(),
  status: text("status").default("pending"), // 'pending', 'validated', 'rejected', 'expired'
  sentAt: timestamp("sent_at").defaultNow().notNull(),
  respondedAt: timestamp("responded_at"),
  expiresAt: timestamp("expires_at").notNull(), // Token expiration (e.g., 30 days)
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => ({
  tokenIdx: index("validation_token_idx").on(table.token),
  projectIdx: index("validation_project_idx").on(table.projectId),
}));

// Validation documents - Evidence for portfolio validation
export const validationDocuments = pgTable("validation_documents", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").references(() => projects.id).notNull(),
  documentId: integer("document_id").references(() => documents.id).notNull(),
  documentType: text("document_type"), // 'contract', 'proposal', 'report', 'correspondence', 'other'
  aiAnalysisStatus: text("ai_analysis_status").default("pending"), // 'pending', 'analyzing', 'completed', 'failed'
  aiAnalysisResult: text("ai_analysis_result"), // AI assessment text
  isValidEvidence: boolean("is_valid_evidence").default(false), // AI determined if it's valid evidence
  confidenceScore: integer("confidence_score"), // 0-100 confidence in validity
  createdAt: timestamp("created_at").defaultNow().notNull(),
  analyzedAt: timestamp("analyzed_at"),
}, (table) => ({
  projectValidationIdx: index("validation_docs_project_idx").on(table.projectId),
}));

// ============================================================================
// AI SETTINGS - Multi-provider AI configuration
// ============================================================================

// Task types that can have different AI provider/model settings
export const AI_TASK_TYPES = [
  'profile_chat',      // ProfileGPT conversational AI
  'bid_chat',          // Bid Assistant chat
  'document_analysis', // Document analysis and summarization
  'portfolio_validation', // Portfolio evidence validation
  'knowledge_graph',   // Knowledge graph entity extraction
  'deliverable_extraction', // Tender deliverable extraction
  'company_extraction',    // Company info extraction from documents/webpages
  'cv_extraction',         // Team member extraction from CVs
  'project_extraction',    // Project extraction from documents
  'skills_extraction',     // Skills extraction from text
  'document_generation',   // Generating standardized documents
] as const;

export type AITaskType = typeof AI_TASK_TYPES[number];

// AI provider options
export const AI_PROVIDERS = ['openai', 'gemini'] as const;
export type AIProvider = typeof AI_PROVIDERS[number];

// Model pricing info (per 1M tokens)
export interface ModelPricing {
  inputPer1M: number;
  outputPer1M: number;
  description: string;
}

// Available models per provider with pricing
export const AI_MODELS = {
  openai: [
    'gpt-5.1', 'gpt-5', 'gpt-5-mini', 'gpt-5-nano',
    'gpt-4.1', 'gpt-4.1-mini', 'gpt-4.1-nano',
    'gpt-4o', 'gpt-4o-mini',
    'o3', 'o4-mini'
  ],
  gemini: [
    'gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.5-flash-lite',
    'gemini-2.0-flash',
    'gemini-1.5-pro', 'gemini-1.5-flash'
  ],
} as const;

// Pricing data for all models (per 1M tokens in USD) - Updated Dec 2025
// Note: Prices change frequently - verify at openai.com/pricing and ai.google.dev/pricing
export const MODEL_PRICING: Record<string, ModelPricing> = {
  // OpenAI GPT-5 series
  'gpt-5.1': { inputPer1M: 2.50, outputPer1M: 10.00, description: 'Flagship reasoning model' },
  'gpt-5': { inputPer1M: 1.25, outputPer1M: 10.00, description: 'Complex tasks & coding' },
  'gpt-5-mini': { inputPer1M: 0.25, outputPer1M: 2.00, description: 'Fast responses' },
  'gpt-5-nano': { inputPer1M: 0.10, outputPer1M: 0.40, description: 'Budget option' },
  // OpenAI GPT-4.1 series
  'gpt-4.1': { inputPer1M: 2.00, outputPer1M: 8.00, description: 'General purpose, 1M context' },
  'gpt-4.1-mini': { inputPer1M: 0.40, outputPer1M: 1.60, description: 'Balanced performance' },
  'gpt-4.1-nano': { inputPer1M: 0.10, outputPer1M: 0.40, description: 'Fast & affordable' },
  // OpenAI GPT-4o series
  'gpt-4o': { inputPer1M: 5.00, outputPer1M: 15.00, description: 'Multimodal' },
  'gpt-4o-mini': { inputPer1M: 0.15, outputPer1M: 0.60, description: 'Affordable multimodal' },
  // OpenAI o-series (reasoning)
  'o3': { inputPer1M: 0.40, outputPer1M: 1.60, description: 'Advanced reasoning' },
  'o4-mini': { inputPer1M: 0.10, outputPer1M: 0.40, description: 'Light reasoning' },
  // Google Gemini 2.5 series
  'gemini-2.5-pro': { inputPer1M: 1.25, outputPer1M: 10.00, description: 'Most capable' },
  'gemini-2.5-flash': { inputPer1M: 0.30, outputPer1M: 2.50, description: 'Balanced speed & quality' },
  'gemini-2.5-flash-lite': { inputPer1M: 0.10, outputPer1M: 0.40, description: 'Budget option' },
  // Google Gemini 2.0
  'gemini-2.0-flash': { inputPer1M: 0.10, outputPer1M: 0.40, description: 'Fast & efficient' },
  // Google Gemini 1.5 (previous gen)
  'gemini-1.5-pro': { inputPer1M: 1.25, outputPer1M: 5.00, description: 'Previous gen pro' },
  'gemini-1.5-flash': { inputPer1M: 0.075, outputPer1M: 0.30, description: 'Previous gen fast' },
};

// AI settings table - stores per-task provider/model preferences
export const aiSettings = pgTable("ai_settings", {
  id: serial("id").primaryKey(),
  taskType: text("task_type").notNull().unique(), // One of AI_TASK_TYPES
  provider: text("provider").notNull().default('gemini'), // 'openai' or 'gemini'
  model: text("model").notNull().default('gemini-2.5-flash'), // Model ID
  temperature: text("temperature").default('0.7'), // Stored as text for flexibility
  maxTokens: integer("max_tokens").default(4096),
  isEnabled: boolean("is_enabled").default(true), // Can disable AI for specific tasks
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => ({
  taskTypeIdx: index("ai_settings_task_type_idx").on(table.taskType),
}));

// Insert schema for AI settings
export const insertAiSettingsSchema = createInsertSchema(aiSettings).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertAiSettings = z.infer<typeof insertAiSettingsSchema>;
export type AiSettings = typeof aiSettings.$inferSelect;

// ============================================================================
// RELATIONS - For Drizzle ORM queries
// ============================================================================

export const companiesRelations = relations(companies, ({ many }) => ({
  teamMembers: many(teamMembers),
  projects: many(projects),
  services: many(services),
  documents: many(documents),
  referenceSections: many(referenceSections),
  chatMessages: many(chatMessages),
  companyIndustries: many(companyIndustries),
  companySkills: many(companySkills),
  bidProjects: many(bidProjects),
  bidAnalysisConfigs: many(bidAnalysisConfigs),
}));

export const teamMembersRelations = relations(teamMembers, ({ one, many }) => ({
  company: one(companies, {
    fields: [teamMembers.companyId],
    references: [companies.id],
  }),
  teamMemberSkills: many(teamMemberSkills),
  projectTeamMembers: many(projectTeamMembers),
  teamMemberDocuments: many(teamMemberDocuments),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  company: one(companies, {
    fields: [projects.companyId],
    references: [companies.id],
  }),
  projectSkills: many(projectSkills),
  projectTeamMembers: many(projectTeamMembers),
  projectDocuments: many(projectDocuments),
  validationTokens: many(validationTokens),
  validationDocuments: many(validationDocuments),
}));

export const validationTokensRelations = relations(validationTokens, ({ one }) => ({
  project: one(projects, {
    fields: [validationTokens.projectId],
    references: [projects.id],
  }),
}));

export const validationDocumentsRelations = relations(validationDocuments, ({ one }) => ({
  project: one(projects, {
    fields: [validationDocuments.projectId],
    references: [projects.id],
  }),
  document: one(documents, {
    fields: [validationDocuments.documentId],
    references: [documents.id],
  }),
}));

export const servicesRelations = relations(services, ({ one }) => ({
  company: one(companies, {
    fields: [services.companyId],
    references: [companies.id],
  }),
}));

export const documentsRelations = relations(documents, ({ one, many }) => ({
  company: one(companies, {
    fields: [documents.companyId],
    references: [companies.id],
  }),
  chunks: many(documentChunks),
  projectDocuments: many(projectDocuments),
  teamMemberDocuments: many(teamMemberDocuments),
  sectionDocuments: many(sectionDocuments),
}));

export const documentChunksRelations = relations(documentChunks, ({ one }) => ({
  document: one(documents, {
    fields: [documentChunks.documentId],
    references: [documents.id],
  }),
}));

export const referenceSectionsRelations = relations(referenceSections, ({ one, many }) => ({
  company: one(companies, {
    fields: [referenceSections.companyId],
    references: [companies.id],
  }),
  sectionDocuments: many(sectionDocuments),
}));

export const skillsRelations = relations(skills, ({ many }) => ({
  teamMemberSkills: many(teamMemberSkills),
  projectSkills: many(projectSkills),
  companySkills: many(companySkills),
}));

export const industriesRelations = relations(industries, ({ many }) => ({
  companyIndustries: many(companyIndustries),
}));

export const chatMessagesRelations = relations(chatMessages, ({ one }) => ({
  company: one(companies, {
    fields: [chatMessages.companyId],
    references: [companies.id],
  }),
}));

// Bid Assistant relations
export const bidProjectsRelations = relations(bidProjects, ({ one, many }) => ({
  company: one(companies, {
    fields: [bidProjects.companyId],
    references: [companies.id],
  }),
  tasks: many(bidTasks),
  messages: many(bidChatMessages),
  bidDocuments: many(bidDocuments),
  submissionRequirements: many(bidSubmissionRequirements),
  clarifications: many(bidClarifications),
}));

export const bidSubmissionRequirementsRelations = relations(bidSubmissionRequirements, ({ one }) => ({
  bidProject: one(bidProjects, {
    fields: [bidSubmissionRequirements.bidProjectId],
    references: [bidProjects.id],
  }),
}));

export const bidClarificationsRelations = relations(bidClarifications, ({ one }) => ({
  bidProject: one(bidProjects, {
    fields: [bidClarifications.bidProjectId],
    references: [bidProjects.id],
  }),
}));

export const bidTasksRelations = relations(bidTasks, ({ one, many }) => ({
  bidProject: one(bidProjects, {
    fields: [bidTasks.bidProjectId],
    references: [bidProjects.id],
  }),
  document: one(documents, {
    fields: [bidTasks.documentId],
    references: [documents.id],
  }),
  bidTaskDocuments: many(bidTaskDocuments),
}));

export const bidAnalysisConfigsRelations = relations(bidAnalysisConfigs, ({ one }) => ({
  company: one(companies, {
    fields: [bidAnalysisConfigs.companyId],
    references: [companies.id],
  }),
}));

export const bidChatMessagesRelations = relations(bidChatMessages, ({ one, many }) => ({
  bidProject: one(bidProjects, {
    fields: [bidChatMessages.bidProjectId],
    references: [bidProjects.id],
  }),
  uploadedDocuments: many(bidDocuments),
}));

export const bidDocumentsRelations = relations(bidDocuments, ({ one, many }) => ({
  bidProject: one(bidProjects, {
    fields: [bidDocuments.bidProjectId],
    references: [bidProjects.id],
  }),
  sourceMessage: one(bidChatMessages, {
    fields: [bidDocuments.sourceMessageId],
    references: [bidChatMessages.id],
  }),
  bidTaskDocuments: many(bidTaskDocuments),
}));

export const bidTaskDocumentsRelations = relations(bidTaskDocuments, ({ one }) => ({
  bidTask: one(bidTasks, {
    fields: [bidTaskDocuments.bidTaskId],
    references: [bidTasks.id],
  }),
  bidDocument: one(bidDocuments, {
    fields: [bidTaskDocuments.bidDocumentId],
    references: [bidDocuments.id],
  }),
}));

// Junction table relations
export const companyIndustriesRelations = relations(companyIndustries, ({ one }) => ({
  company: one(companies, {
    fields: [companyIndustries.companyId],
    references: [companies.id],
  }),
  industry: one(industries, {
    fields: [companyIndustries.industryId],
    references: [industries.id],
  }),
}));

export const companySkillsRelations = relations(companySkills, ({ one }) => ({
  company: one(companies, {
    fields: [companySkills.companyId],
    references: [companies.id],
  }),
  skill: one(skills, {
    fields: [companySkills.skillId],
    references: [skills.id],
  }),
}));

export const teamMemberSkillsRelations = relations(teamMemberSkills, ({ one }) => ({
  teamMember: one(teamMembers, {
    fields: [teamMemberSkills.teamMemberId],
    references: [teamMembers.id],
  }),
  skill: one(skills, {
    fields: [teamMemberSkills.skillId],
    references: [skills.id],
  }),
}));

export const projectTeamMembersRelations = relations(projectTeamMembers, ({ one }) => ({
  project: one(projects, {
    fields: [projectTeamMembers.projectId],
    references: [projects.id],
  }),
  teamMember: one(teamMembers, {
    fields: [projectTeamMembers.teamMemberId],
    references: [teamMembers.id],
  }),
}));

export const projectSkillsRelations = relations(projectSkills, ({ one }) => ({
  project: one(projects, {
    fields: [projectSkills.projectId],
    references: [projects.id],
  }),
  skill: one(skills, {
    fields: [projectSkills.skillId],
    references: [skills.id],
  }),
}));

export const projectDocumentsRelations = relations(projectDocuments, ({ one }) => ({
  project: one(projects, {
    fields: [projectDocuments.projectId],
    references: [projects.id],
  }),
  document: one(documents, {
    fields: [projectDocuments.documentId],
    references: [documents.id],
  }),
}));

export const teamMemberDocumentsRelations = relations(teamMemberDocuments, ({ one }) => ({
  teamMember: one(teamMembers, {
    fields: [teamMemberDocuments.teamMemberId],
    references: [teamMembers.id],
  }),
  document: one(documents, {
    fields: [teamMemberDocuments.documentId],
    references: [documents.id],
  }),
}));

export const sectionDocumentsRelations = relations(sectionDocuments, ({ one }) => ({
  section: one(referenceSections, {
    fields: [sectionDocuments.sectionId],
    references: [referenceSections.id],
  }),
  document: one(documents, {
    fields: [sectionDocuments.documentId],
    references: [documents.id],
  }),
}));

// ============================================================================
// INSERT SCHEMAS (Drizzle-Zod)
// ============================================================================

export const insertCompanySchema = createInsertSchema(companies).omit({ id: true, createdAt: true, updatedAt: true });
export const insertTeamMemberSchema = createInsertSchema(teamMembers).omit({ id: true, createdAt: true, updatedAt: true });
export const insertProjectSchema = createInsertSchema(projects).omit({ id: true, createdAt: true, updatedAt: true });
export const insertServiceSchema = createInsertSchema(services).omit({ id: true, createdAt: true, updatedAt: true });
export const insertDocumentSchema = createInsertSchema(documents).omit({ id: true, createdAt: true, updatedAt: true });
export const insertSkillSchema = createInsertSchema(skills).omit({ id: true, createdAt: true });
export const insertIndustrySchema = createInsertSchema(industries).omit({ id: true, createdAt: true });
export const insertChatMessageSchema = createInsertSchema(chatMessages).omit({ id: true, createdAt: true });
export const insertReferenceSectionSchema = createInsertSchema(referenceSections).omit({ id: true, createdAt: true });
export const insertValidationTokenSchema = createInsertSchema(validationTokens).omit({ id: true, createdAt: true, sentAt: true });
export const insertValidationDocumentSchema = createInsertSchema(validationDocuments).omit({ id: true, createdAt: true });

// Bid Assistant schemas
export const insertBidProjectSchema = createInsertSchema(bidProjects).omit({ id: true, createdAt: true, updatedAt: true });
export const insertBidTaskSchema = createInsertSchema(bidTasks).omit({ id: true, createdAt: true, updatedAt: true });
export const insertBidAnalysisConfigSchema = createInsertSchema(bidAnalysisConfigs).omit({ id: true, createdAt: true });
export const insertBidChatMessageSchema = createInsertSchema(bidChatMessages).omit({ id: true, createdAt: true });
export const insertBidDocumentSchema = createInsertSchema(bidDocuments).omit({ id: true, createdAt: true });
export const insertBidTaskDocumentSchema = createInsertSchema(bidTaskDocuments).omit({ id: true, createdAt: true });
export const insertBidSubmissionRequirementSchema = createInsertSchema(bidSubmissionRequirements).omit({ id: true, createdAt: true });
export const insertBidClarificationSchema = createInsertSchema(bidClarifications).omit({ id: true, createdAt: true, updatedAt: true });

// ============================================================================
// TYPES
// ============================================================================

export type Company = typeof companies.$inferSelect;
export type InsertCompany = z.infer<typeof insertCompanySchema>;
export type TeamMember = typeof teamMembers.$inferSelect;
export type InsertTeamMember = z.infer<typeof insertTeamMemberSchema>;
export type Project = typeof projects.$inferSelect;
export type InsertProject = z.infer<typeof insertProjectSchema>;
export type Service = typeof services.$inferSelect;
export type InsertService = z.infer<typeof insertServiceSchema>;
export type Document = typeof documents.$inferSelect;
export type InsertDocument = z.infer<typeof insertDocumentSchema>;
export type Skill = typeof skills.$inferSelect;
export type InsertSkill = z.infer<typeof insertSkillSchema>;
export type Industry = typeof industries.$inferSelect;
export type InsertIndustry = z.infer<typeof insertIndustrySchema>;
export type ChatMessage = typeof chatMessages.$inferSelect;
export type InsertChatMessage = z.infer<typeof insertChatMessageSchema>;
export type ReferenceSection = typeof referenceSections.$inferSelect;
export type InsertReferenceSection = z.infer<typeof insertReferenceSectionSchema>;
export type ValidationToken = typeof validationTokens.$inferSelect;
export type InsertValidationToken = z.infer<typeof insertValidationTokenSchema>;
export type ValidationDocument = typeof validationDocuments.$inferSelect;
export type InsertValidationDocument = z.infer<typeof insertValidationDocumentSchema>;

// Bid Assistant types
export type BidProject = typeof bidProjects.$inferSelect;
export type InsertBidProject = z.infer<typeof insertBidProjectSchema>;
export type BidTask = typeof bidTasks.$inferSelect;
export type InsertBidTask = z.infer<typeof insertBidTaskSchema>;
export type BidAnalysisConfig = typeof bidAnalysisConfigs.$inferSelect;
export type InsertBidAnalysisConfig = z.infer<typeof insertBidAnalysisConfigSchema>;
export type BidChatMessage = typeof bidChatMessages.$inferSelect;
export type InsertBidChatMessage = z.infer<typeof insertBidChatMessageSchema>;
export type BidDocument = typeof bidDocuments.$inferSelect;
export type InsertBidDocument = z.infer<typeof insertBidDocumentSchema>;
export type BidTaskDocument = typeof bidTaskDocuments.$inferSelect;
export type InsertBidTaskDocument = z.infer<typeof insertBidTaskDocumentSchema>;
export type BidSubmissionRequirement = typeof bidSubmissionRequirements.$inferSelect;
export type InsertBidSubmissionRequirement = z.infer<typeof insertBidSubmissionRequirementSchema>;
export type BidClarification = typeof bidClarifications.$inferSelect;
export type InsertBidClarification = z.infer<typeof insertBidClarificationSchema>;

// ============================================================================
// API VALIDATION SCHEMAS
// ============================================================================

const serviceProductSchema = z.object({
  id: z.string(),
  entityType: z.literal('service'),
  title: z.string(),
  description: z.string(),
  type: z.enum(['service', 'product']),
  imageUrl: z.string().optional(),
  tags: z.array(z.string()).optional(),
  createdAt: z.number().optional(),
  lastUpdated: z.number().optional(),
});

export const profileUpdateSchema = z.object({
  name: z.string().optional(),
  legalName: z.string().optional(),
  contactEmail: z.string().email().or(z.literal('')).optional(),
  phone: z.string().optional(),
  address: z.string().optional(),
  countries: z.string().optional(),
  mainExpertise: z.array(z.string()).optional(),
  industries: z.array(z.string()).optional(),
  taxId: z.string().optional(),
  description: z.string().optional(),
  logoUrl: z.string().optional(),
  brandPrimary: z.string().optional(),
  brandSecondary: z.string().optional(),
  brandText: z.string().optional(),
  brandBackground: z.string().optional(),
  services: z.array(serviceProductSchema).optional(),
});

export const chatRequestSchema = z.object({
  message: z.string().optional(),
  attachments: z.array(z.object({
    name: z.string(),
    type: z.string(),
    content: z.string().optional(),
  })).optional(),
  context: z.object({
    companyName: z.string().optional(),
    description: z.string().optional(),
    expertise: z.array(z.string()).optional(),
    industries: z.array(z.string()).optional(),
    teamCount: z.number().optional(),
    projectCount: z.number().optional(),
  }).optional(),
});

export const documentAnalysisSchema = z.object({
  content: z.string().min(1, "Document content is required"),
  fileName: z.string().min(1, "File name is required"),
});

export const contextQuerySchema = z.object({
  query: z.string().min(1),
  filters: z.object({
    skills: z.array(z.string()).optional(),
    industries: z.array(z.string()).optional(),
    countries: z.array(z.string()).optional(),
    validationStatus: z.array(z.string()).optional(),
    dateRange: z.object({
      start: z.string().optional(),
      end: z.string().optional(),
    }).optional(),
  }).optional(),
  include: z.array(z.enum(['projects', 'team', 'documents', 'skills'])).optional(),
  limit: z.number().min(1).max(100).optional(),
});

export type ProfileUpdate = z.infer<typeof profileUpdateSchema>;
export type ChatRequest = z.infer<typeof chatRequestSchema>;
export type DocumentAnalysisRequest = z.infer<typeof documentAnalysisSchema>;
export type ContextQuery = z.infer<typeof contextQuerySchema>;

// ============================================================================
// LEGACY TYPES (for backwards compatibility during migration)
// ============================================================================

export type EntityType = 'company' | 'service' | 'team_member' | 'project' | 'document' | 'section';
export type ValidationStatus = 'not-validated' | 'semi-validated' | 'validated';

export interface BrandColors {
  primary: string;
  secondary: string;
  text: string;
  background: string;
}

// Legacy CompanyProfile interface for frontend compatibility
export interface CompanyProfile {
  id: string;
  entityType: 'company';
  name: string;
  legalName: string;
  contactEmail: string;
  phone: string;
  address: string;
  countries: string;
  taxId: string;
  description: string;
  mainExpertise: string[];
  industries: string[];
  logoUrl?: string;
  services: LegacyService[];
  team: LegacyTeamMember[];
  portfolio: LegacyProject[];
  referenceHub: LegacyReferenceSection[];
  branding: BrandColors;
  lastUpdated: number;
}

export interface LegacyService {
  id: string;
  entityType: 'service';
  title: string;
  description: string;
  imageUrl?: string;
  type: 'service' | 'product';
  tags: string[];
  createdAt: number;
  lastUpdated: number;
}

// Type alias for backwards compatibility
export type ServiceProduct = LegacyService;

export interface LegacyTeamMember {
  id: string;
  entityType: 'team_member';
  name: string;
  role: string;
  summary: string;
  imageUrl?: string;
  cvUrl?: string;
  documents: LegacyDocument[];
  tags: string[];
  createdAt: number;
  lastUpdated: number;
}

export interface LegacyProject {
  id: string;
  entityType: 'project';
  title: string;
  year: string;
  country: string;
  summary: string;
  imageUrl?: string;
  validationStatus: ValidationStatus;
  documents: LegacyDocument[];
  tags: string[];
  createdAt: number;
  lastUpdated: number;
}

export interface LegacyDocument {
  id: string;
  entityType: 'document';
  name: string;
  type: string;
  url: string;
  size?: string;
  aiSummary?: string;
  parentId?: string;
  tags: string[];
  createdAt: number;
  lastUpdated: number;
}

export interface LegacyReferenceSection {
  id: string;
  entityType: 'section';
  title: string;
  documents: LegacyDocument[];
  tags: string[];
  createdAt: number;
  lastUpdated: number;
}

// Helper to create legacy node
export const createNode = (type: EntityType): { id: string; entityType: EntityType; tags: string[]; createdAt: number; lastUpdated: number } => ({
  id: crypto.randomUUID(),
  entityType: type,
  tags: [],
  createdAt: Date.now(),
  lastUpdated: Date.now(),
});

// Initial empty profile (legacy format for frontend)
export const INITIAL_PROFILE: CompanyProfile = {
  id: 'company-main',
  entityType: 'company',
  name: "",
  legalName: "",
  contactEmail: "",
  phone: "",
  address: "",
  countries: "",
  taxId: "",
  description: "",
  mainExpertise: [],
  industries: [],
  services: [],
  team: [],
  portfolio: [],
  referenceHub: [
    { ...createNode('section'), id: 'rs1', entityType: 'section', title: 'Legal Documents', documents: [] },
    { ...createNode('section'), id: 'rs2', entityType: 'section', title: 'Financial Reports', documents: [] },
    { ...createNode('section'), id: 'rs3', entityType: 'section', title: 'Marketing Assets', documents: [] },
  ],
  branding: {
    primary: '#4f46e5',
    secondary: '#7c3aed',
    text: '#1e293b',
    background: '#ffffff',
  },
  lastUpdated: Date.now(),
};

// Mock data for demo purposes
export const MOCK_COMPANY_INFO: Partial<CompanyProfile> = {
  name: "Arxia",
  legalName: "Arxia SRL",
  contactEmail: "contact@arxia.com",
  phone: "+40 744 399 015",
  address: "Str. Tipografiei 28, 400101, Cluj-Napoca, Romania",
  countries: "Romania, Chile, Rwanda, Senegal, Ethiopia, Uganda, Peru",
  taxId: "RO-12345678",
  description: "ARXIA is a Digital Transformation Company that aims to transform countries, governments and industries using technology. We provide expertise and solutions in Digital Government, Digital Development, Digital Public Infrastructure (DPI), and Digital Goods.",
  mainExpertise: [
    "Digital Government",
    "Digital Public Infrastructure",
    "Interoperability Frameworks",
    "Software Engineering",
    "Capacity Building",
    "Data Governance"
  ],
  industries: [
    "Public Sector & Governance",
    "Mining & Natural Resources",
    "Financial Sector",
    "Public Health",
    "Education",
    "Tech Diplomacy"
  ],
  services: [
    {
      ...createNode('service'),
      id: 's1',
      entityType: 'service',
      title: 'eGovernment Strategies & Implementation',
      description: 'Consultancy and technical implementation for eServices modeling, portal standardization, and digital government roadmaps.',
      type: 'service'
    },
    {
      ...createNode('service'),
      id: 's2',
      entityType: 'service',
      title: 'Digital Public Infrastructure (DPI)',
      description: 'Development and implementation of top-tier DPI solutions including e-Services, Government Communications, and e-Financial Systems.',
      type: 'service'
    },
    {
      ...createNode('service'),
      id: 's3',
      entityType: 'service',
      title: 'Mining & Natural Resources Traceability',
      description: 'Audits, standards development, and systems for mining data traceability and digitalization.',
      type: 'service'
    },
    {
      ...createNode('service'),
      id: 's4',
      entityType: 'service',
      title: 'AI for Government Services',
      description: 'AI agents, chatbots, and AI-powered e-services to improve citizen interaction and process automation.',
      type: 'service'
    }
  ],
  branding: {
    primary: '#dc2626',
    secondary: '#1e3a8a',
    text: '#0f172a',
    background: '#ffffff'
  }
};

export const MOCK_TEAM: LegacyTeamMember[] = [
  {
    ...createNode('team_member'),
    id: 't1',
    entityType: 'team_member',
    name: "Daniel Homorodean",
    role: "CEO",
    summary: "Daniel leads Arxia with a vision for global digital transformation. Based in Romania, he drives the company's strategic direction in Digital Government and international development.",
    documents: []
  },
  {
    ...createNode('team_member'),
    id: 't2',
    entityType: 'team_member',
    name: "Carlos Parker",
    role: "Head of International Growth",
    summary: "Based in Santiago, Chile, Carlos oversees Arxia's expansion into international markets, fostering partnerships across Latin America and beyond.",
    documents: []
  },
  {
    ...createNode('team_member'),
    id: 't3',
    entityType: 'team_member',
    name: "Grace Labong",
    role: "Business Development Manager - Africa",
    summary: "Grace manages business development and strategic relationships across the African continent, facilitating digital development projects in key nations.",
    documents: []
  }
];

export const MOCK_PROJECTS: LegacyProject[] = [
  {
    ...createNode('project'),
    id: 'p1',
    entityType: 'project',
    title: "National Institutional Services for Refugees",
    year: "2023-2024",
    country: "Romania",
    summary: "Created an interoperable platform integrating multiple public institutions to deliver services to Ukrainian refugees. The system features multilingual AI-powered access, developed in partnership with the World Bank.",
    tags: ["Interoperability", "AI", "Public Sector"],
    validationStatus: 'validated',
    documents: []
  },
  {
    ...createNode('project'),
    id: 'p2',
    entityType: 'project',
    title: "Mining Data Interoperability & Traceability",
    year: "2024-2025",
    country: "12 African Countries",
    summary: "Developed regional technical standards for the ICGLR to be applied by its 12 member states. The project focuses on reporting, auditing mining-related data, licensing, and export permits.",
    tags: ["Mining", "Standardization", "Africa"],
    validationStatus: 'semi-validated',
    documents: []
  },
  {
    ...createNode('project'),
    id: 'p3',
    entityType: 'project',
    title: "AI Virtual Health Assistant",
    year: "2020-2022",
    country: "Rwanda",
    summary: "Implemented a knowledge-based chatbot for multilingual public health information dissemination for the Government of Rwanda and GIZ. Includes Text-to-Speech (TTS) and Speech-to-Text (STT) in local languages.",
    tags: ["Health", "AI", "Chatbot"],
    validationStatus: 'validated',
    documents: []
  },
  {
    ...createNode('project'),
    id: 'p4',
    entityType: 'project',
    title: "Standardization of Government Websites",
    year: "2019-2025",
    country: "Rwanda, Somalia",
    summary: "Defined standards, provided training, and supported the full life-cycle standardization of public sector websites using open-source technologies to ensure consistency and accessibility.",
    tags: ["Web", "Standardization", "Open Source"],
    validationStatus: 'not-validated',
    documents: []
  }
];
