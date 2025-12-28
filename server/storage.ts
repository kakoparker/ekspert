import { db } from "./db";
import { eq, desc, and, ilike, inArray, sql, gte } from "drizzle-orm";
import {
  companies,
  teamMembers,
  projects,
  services,
  documents,
  skills,
  industries,
  chatMessages,
  referenceSections,
  companySkills,
  companyIndustries,
  teamMemberSkills,
  projectSkills,
  projectTeamMembers,
  projectDocuments,
  teamMemberDocuments,
  sectionDocuments,
  validationTokens,
  validationDocuments,
  bidProjects,
  bidTasks,
  bidAnalysisConfigs,
  bidChatMessages,
  bidDocuments,
  bidTaskDocuments,
  bidSubmissionRequirements,
  bidClarifications,
  aiSettings,
  AI_TASK_TYPES,
  type Company,
  type InsertCompany,
  type TeamMember,
  type InsertTeamMember,
  type Project,
  type InsertProject,
  type Service,
  type InsertService,
  type Document,
  type InsertDocument,
  type Skill,
  type InsertSkill,
  type Industry,
  type InsertIndustry,
  type ChatMessage,
  type InsertChatMessage,
  type ReferenceSection,
  type InsertReferenceSection,
  type ValidationToken,
  type InsertValidationToken,
  type ValidationDocument,
  type InsertValidationDocument,
  type BidProject,
  type InsertBidProject,
  type BidTask,
  type InsertBidTask,
  type BidAnalysisConfig,
  type InsertBidAnalysisConfig,
  type BidChatMessage,
  type InsertBidChatMessage,
  type BidDocument,
  type InsertBidDocument,
  type BidTaskDocument,
  type InsertBidTaskDocument,
  type BidSubmissionRequirement,
  type InsertBidSubmissionRequirement,
  type BidClarification,
  type InsertBidClarification,
  type CompanyProfile,
  type BrandColors,
  type AiSettings,
  type InsertAiSettings,
  type AITaskType,
  INITIAL_PROFILE,
} from "@shared/schema";

// Storage interface for the knowledge graph
export interface IStorage {
  // Company operations
  getCompany(id: number): Promise<Company | undefined>;
  getOrCreateDefaultCompany(): Promise<Company>;
  updateCompany(id: number, updates: Partial<InsertCompany>): Promise<Company>;
  
  // Team member operations
  getTeamMembers(companyId: number): Promise<TeamMember[]>;
  getTeamMember(id: number): Promise<TeamMember | undefined>;
  createTeamMember(data: InsertTeamMember): Promise<TeamMember>;
  updateTeamMember(id: number, updates: Partial<InsertTeamMember>): Promise<TeamMember>;
  deleteTeamMember(id: number): Promise<void>;
  
  // Project operations
  getProjects(companyId: number): Promise<Project[]>;
  getProject(id: number): Promise<Project | undefined>;
  createProject(data: InsertProject): Promise<Project>;
  updateProject(id: number, updates: Partial<InsertProject>): Promise<Project>;
  deleteProject(id: number): Promise<void>;
  
  // Service operations
  getServices(companyId: number): Promise<Service[]>;
  createService(data: InsertService): Promise<Service>;
  updateService(id: number, updates: Partial<InsertService>): Promise<Service>;
  deleteService(id: number): Promise<void>;
  
  // Document operations
  getDocuments(companyId: number): Promise<Document[]>;
  getDocument(id: number): Promise<Document | undefined>;
  createDocument(data: InsertDocument): Promise<Document>;
  updateDocument(id: number, updates: Partial<InsertDocument>): Promise<Document>;
  deleteDocument(id: number): Promise<void>;
  
  // Skills operations
  getSkills(): Promise<Skill[]>;
  getOrCreateSkill(name: string): Promise<Skill>;
  
  // Industry operations
  getIndustries(): Promise<Industry[]>;
  getOrCreateIndustry(name: string): Promise<Industry>;
  
  // Chat operations
  getChatHistory(companyId?: number): Promise<ChatMessage[]>;
  addChatMessage(message: InsertChatMessage): Promise<ChatMessage>;
  clearChatHistory(companyId?: number): Promise<void>;
  
  // Reference sections
  getReferenceSections(companyId: number): Promise<ReferenceSection[]>;
  createReferenceSection(data: InsertReferenceSection): Promise<ReferenceSection>;
  deleteReferenceSection(id: number): Promise<void>;
  
  // Document queries
  getDocumentsByCategory(companyId: number, category: string): Promise<Document[]>;
  getDocumentsBySection(sectionId: number): Promise<Document[]>;
  
  // Relationship operations
  linkSkillToCompany(companyId: number, skillId: number): Promise<void>;
  linkIndustryToCompany(companyId: number, industryId: number): Promise<void>;
  linkSkillToTeamMember(teamMemberId: number, skillId: number): Promise<void>;
  linkSkillToProject(projectId: number, skillId: number): Promise<void>;
  linkTeamMemberToProject(projectId: number, teamMemberId: number, role?: string): Promise<void>;
  linkDocumentToProject(projectId: number, documentId: number): Promise<void>;
  linkDocumentToTeamMember(teamMemberId: number, documentId: number): Promise<void>;
  linkDocumentToSection(sectionId: number, documentId: number): Promise<void>;
  
  // Get company skills/industries
  getCompanySkills(companyId: number): Promise<Skill[]>;
  getCompanyIndustries(companyId: number): Promise<Industry[]>;
  
  // Legacy interface for backwards compatibility
  getProfile(): Promise<CompanyProfile>;
  updateProfile(updates: Partial<CompanyProfile>): Promise<CompanyProfile>;
  
  // Validation operations
  createValidationToken(data: InsertValidationToken): Promise<ValidationToken>;
  getValidationTokenByToken(token: string): Promise<ValidationToken | undefined>;
  getValidationTokensByProject(projectId: number): Promise<ValidationToken[]>;
  updateValidationToken(id: number, updates: Partial<ValidationToken>): Promise<ValidationToken>;
  
  createValidationDocument(data: InsertValidationDocument): Promise<ValidationDocument>;
  getValidationDocumentsByProject(projectId: number): Promise<ValidationDocument[]>;
  updateValidationDocument(id: number, updates: Partial<ValidationDocument>): Promise<ValidationDocument>;
  countValidatedDocs(projectId: number): Promise<number>;
  
  // Bid Assistant operations
  getBidProjects(companyId: number): Promise<BidProject[]>;
  getBidProject(id: number): Promise<BidProject | undefined>;
  createBidProject(data: InsertBidProject): Promise<BidProject>;
  updateBidProject(id: number, updates: Partial<InsertBidProject>): Promise<BidProject>;
  deleteBidProject(id: number): Promise<void>;
  
  getBidTasks(bidProjectId: number): Promise<BidTask[]>;
  createBidTask(data: InsertBidTask): Promise<BidTask>;
  updateBidTask(id: number, updates: Partial<InsertBidTask>): Promise<BidTask>;
  deleteBidTask(id: number): Promise<void>;
  
  getBidChatMessages(bidProjectId: number, sectionType?: string): Promise<BidChatMessage[]>;
  createBidChatMessage(data: InsertBidChatMessage): Promise<BidChatMessage>;
  
  // Bid document operations
  getBidDocuments(bidProjectId: number): Promise<BidDocument[]>;
  getBidDocumentsByCategory(bidProjectId: number, category: string): Promise<BidDocument[]>;
  getBidDocument(id: number): Promise<BidDocument | undefined>;
  getBidDocumentByHash(bidProjectId: number, hash: string): Promise<BidDocument | undefined>;
  createBidDocument(data: InsertBidDocument): Promise<BidDocument>;
  updateBidDocument(id: number, updates: Partial<InsertBidDocument>): Promise<BidDocument>;
  deleteBidDocument(id: number): Promise<void>;
  
  // Bid task-document linking operations
  getBidTaskDocuments(bidTaskId: number): Promise<(BidTaskDocument & { document: BidDocument })[]>;
  linkBidDocumentToTask(bidTaskId: number, bidDocumentId: number, relationType?: string): Promise<BidTaskDocument>;
  unlinkBidDocumentFromTask(id: number): Promise<void>;
  getTasksForBidDocument(bidDocumentId: number): Promise<BidTask[]>;
  
  // Bid submission requirements operations
  getBidSubmissionRequirements(bidProjectId: number): Promise<BidSubmissionRequirement[]>;
  createBidSubmissionRequirement(data: InsertBidSubmissionRequirement): Promise<BidSubmissionRequirement>;
  updateBidSubmissionRequirement(id: number, updates: Partial<InsertBidSubmissionRequirement>): Promise<BidSubmissionRequirement>;
  deleteBidSubmissionRequirement(id: number): Promise<void>;
  deleteAllBidSubmissionRequirements(bidProjectId: number): Promise<void>;
  
  // Bid clarifications operations
  getBidClarifications(bidProjectId: number): Promise<BidClarification[]>;
  createBidClarification(data: InsertBidClarification): Promise<BidClarification>;
  updateBidClarification(id: number, updates: Partial<InsertBidClarification>): Promise<BidClarification>;
  deleteBidClarification(id: number): Promise<void>;
  deleteAllBidClarifications(bidProjectId: number): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  // Company operations
  async getCompany(id: number): Promise<Company | undefined> {
    const [company] = await db.select().from(companies).where(eq(companies.id, id));
    return company;
  }

  async getOrCreateDefaultCompany(): Promise<Company> {
    const [existing] = await db.select().from(companies).limit(1);
    if (existing) return existing;
    
    const [company] = await db.insert(companies).values({
      name: "",
      legalName: "",
      contactEmail: "",
      phone: "",
      address: "",
      countries: "",
      taxId: "",
      description: "",
    }).returning();
    
    // Create default reference sections
    await db.insert(referenceSections).values([
      { companyId: company.id, title: "Legal Documents", sortOrder: 0 },
      { companyId: company.id, title: "Financial Reports", sortOrder: 1 },
      { companyId: company.id, title: "Marketing Assets", sortOrder: 2 },
    ]);
    
    return company;
  }

  async updateCompany(id: number, updates: Partial<InsertCompany>): Promise<Company> {
    const [company] = await db
      .update(companies)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(companies.id, id))
      .returning();
    return company;
  }

  // Team member operations
  async getTeamMembers(companyId: number): Promise<TeamMember[]> {
    return db.select().from(teamMembers).where(eq(teamMembers.companyId, companyId));
  }

  async getTeamMember(id: number): Promise<TeamMember | undefined> {
    const [member] = await db.select().from(teamMembers).where(eq(teamMembers.id, id));
    return member;
  }

  async createTeamMember(data: InsertTeamMember): Promise<TeamMember> {
    const [member] = await db.insert(teamMembers).values(data).returning();
    return member;
  }

  async updateTeamMember(id: number, updates: Partial<InsertTeamMember>): Promise<TeamMember> {
    const [member] = await db
      .update(teamMembers)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(teamMembers.id, id))
      .returning();
    return member;
  }

  async deleteTeamMember(id: number): Promise<void> {
    await db.delete(teamMemberSkills).where(eq(teamMemberSkills.teamMemberId, id));
    await db.delete(projectTeamMembers).where(eq(projectTeamMembers.teamMemberId, id));
    await db.delete(teamMemberDocuments).where(eq(teamMemberDocuments.teamMemberId, id));
    await db.delete(teamMembers).where(eq(teamMembers.id, id));
  }

  // Project operations
  async getProjects(companyId: number): Promise<Project[]> {
    return db.select().from(projects).where(eq(projects.companyId, companyId));
  }

  async getProject(id: number): Promise<Project | undefined> {
    const [project] = await db.select().from(projects).where(eq(projects.id, id));
    return project;
  }

  async createProject(data: InsertProject): Promise<Project> {
    const [project] = await db.insert(projects).values(data).returning();
    return project;
  }

  async updateProject(id: number, updates: Partial<InsertProject>): Promise<Project> {
    const [project] = await db
      .update(projects)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(projects.id, id))
      .returning();
    return project;
  }

  async deleteProject(id: number): Promise<void> {
    await db.delete(projectSkills).where(eq(projectSkills.projectId, id));
    await db.delete(projectTeamMembers).where(eq(projectTeamMembers.projectId, id));
    await db.delete(projectDocuments).where(eq(projectDocuments.projectId, id));
    await db.delete(projects).where(eq(projects.id, id));
  }

  // Service operations
  async getServices(companyId: number): Promise<Service[]> {
    return db.select().from(services).where(eq(services.companyId, companyId));
  }

  async createService(data: InsertService): Promise<Service> {
    const [service] = await db.insert(services).values(data).returning();
    return service;
  }

  async updateService(id: number, updates: Partial<InsertService>): Promise<Service> {
    const [service] = await db
      .update(services)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(services.id, id))
      .returning();
    return service;
  }

  async deleteService(id: number): Promise<void> {
    await db.delete(services).where(eq(services.id, id));
  }

  // Document operations
  async getDocuments(companyId: number): Promise<Document[]> {
    return db.select().from(documents).where(eq(documents.companyId, companyId));
  }

  async getDocument(id: number): Promise<Document | undefined> {
    const [doc] = await db.select().from(documents).where(eq(documents.id, id));
    return doc;
  }

  async createDocument(data: InsertDocument): Promise<Document> {
    const [doc] = await db.insert(documents).values(data).returning();
    return doc;
  }

  async updateDocument(id: number, updates: Partial<InsertDocument>): Promise<Document> {
    const [doc] = await db
      .update(documents)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(documents.id, id))
      .returning();
    return doc;
  }

  async deleteDocument(id: number): Promise<void> {
    await db.delete(projectDocuments).where(eq(projectDocuments.documentId, id));
    await db.delete(teamMemberDocuments).where(eq(teamMemberDocuments.documentId, id));
    await db.delete(sectionDocuments).where(eq(sectionDocuments.documentId, id));
    await db.delete(documents).where(eq(documents.id, id));
  }

  // Skills operations
  async getSkills(): Promise<Skill[]> {
    return db.select().from(skills);
  }

  async getOrCreateSkill(name: string): Promise<Skill> {
    const [existing] = await db.select().from(skills).where(eq(skills.name, name));
    if (existing) return existing;
    
    const [skill] = await db.insert(skills).values({ name }).returning();
    return skill;
  }

  // Industry operations
  async getIndustries(): Promise<Industry[]> {
    return db.select().from(industries);
  }

  async getOrCreateIndustry(name: string): Promise<Industry> {
    const [existing] = await db.select().from(industries).where(eq(industries.name, name));
    if (existing) return existing;
    
    const [industry] = await db.insert(industries).values({ name }).returning();
    return industry;
  }

  // Chat operations
  async getChatHistory(companyId?: number): Promise<ChatMessage[]> {
    if (companyId) {
      return db.select().from(chatMessages)
        .where(eq(chatMessages.companyId, companyId))
        .orderBy(chatMessages.createdAt);
    }
    return db.select().from(chatMessages).orderBy(chatMessages.createdAt);
  }

  async addChatMessage(message: InsertChatMessage): Promise<ChatMessage> {
    const [msg] = await db.insert(chatMessages).values(message).returning();
    return msg;
  }

  async clearChatHistory(companyId?: number): Promise<void> {
    if (companyId) {
      await db.delete(chatMessages).where(eq(chatMessages.companyId, companyId));
    } else {
      await db.delete(chatMessages);
    }
  }

  // Reference sections
  async getReferenceSections(companyId: number): Promise<ReferenceSection[]> {
    return db.select().from(referenceSections)
      .where(eq(referenceSections.companyId, companyId))
      .orderBy(referenceSections.sortOrder);
  }

  async createReferenceSection(data: InsertReferenceSection): Promise<ReferenceSection> {
    const [section] = await db.insert(referenceSections).values(data).returning();
    return section;
  }

  async deleteReferenceSection(id: number): Promise<void> {
    await db.delete(referenceSections).where(eq(referenceSections.id, id));
  }

  // Document queries
  async getDocumentsByCategory(companyId: number, category: string): Promise<Document[]> {
    return db.select().from(documents)
      .where(and(
        eq(documents.companyId, companyId),
        eq(documents.category, category)
      ))
      .orderBy(desc(documents.createdAt));
  }

  async getDocumentsBySection(sectionId: number): Promise<Document[]> {
    const result = await db
      .select({ document: documents })
      .from(sectionDocuments)
      .innerJoin(documents, eq(sectionDocuments.documentId, documents.id))
      .where(eq(sectionDocuments.sectionId, sectionId))
      .orderBy(desc(documents.createdAt));
    return result.map(r => r.document);
  }

  // Relationship operations
  async linkSkillToCompany(companyId: number, skillId: number): Promise<void> {
    await db.insert(companySkills).values({ companyId, skillId }).onConflictDoNothing();
  }

  async linkIndustryToCompany(companyId: number, industryId: number): Promise<void> {
    await db.insert(companyIndustries).values({ companyId, industryId }).onConflictDoNothing();
  }

  async linkSkillToTeamMember(teamMemberId: number, skillId: number): Promise<void> {
    await db.insert(teamMemberSkills).values({ teamMemberId, skillId }).onConflictDoNothing();
  }

  async linkSkillToProject(projectId: number, skillId: number): Promise<void> {
    await db.insert(projectSkills).values({ projectId, skillId }).onConflictDoNothing();
  }

  async linkTeamMemberToProject(projectId: number, teamMemberId: number, role?: string): Promise<void> {
    await db.insert(projectTeamMembers).values({ projectId, teamMemberId, role }).onConflictDoNothing();
  }

  async linkDocumentToProject(projectId: number, documentId: number): Promise<void> {
    await db.insert(projectDocuments).values({ projectId, documentId }).onConflictDoNothing();
  }

  async linkDocumentToTeamMember(teamMemberId: number, documentId: number): Promise<void> {
    await db.insert(teamMemberDocuments).values({ teamMemberId, documentId }).onConflictDoNothing();
  }

  async linkDocumentToSection(sectionId: number, documentId: number): Promise<void> {
    await db.insert(sectionDocuments).values({ sectionId, documentId }).onConflictDoNothing();
  }

  // Get company skills/industries
  async getCompanySkills(companyId: number): Promise<Skill[]> {
    const result = await db
      .select({ skill: skills })
      .from(companySkills)
      .innerJoin(skills, eq(companySkills.skillId, skills.id))
      .where(eq(companySkills.companyId, companyId));
    return result.map(r => r.skill);
  }

  async getCompanyIndustries(companyId: number): Promise<Industry[]> {
    const result = await db
      .select({ industry: industries })
      .from(companyIndustries)
      .innerJoin(industries, eq(companyIndustries.industryId, industries.id))
      .where(eq(companyIndustries.companyId, companyId));
    return result.map(r => r.industry);
  }

  // Legacy interface for backwards compatibility with frontend
  async getProfile(): Promise<CompanyProfile> {
    const company = await this.getOrCreateDefaultCompany();
    const teamList = await this.getTeamMembers(company.id);
    const projectList = await this.getProjects(company.id);
    const serviceList = await this.getServices(company.id);
    const sectionList = await this.getReferenceSections(company.id);
    const companySkillsList = await this.getCompanySkills(company.id);
    const companyIndustriesList = await this.getCompanyIndustries(company.id);

    // Convert to legacy format
    return {
      id: `company-${company.id}`,
      entityType: 'company',
      name: company.name,
      legalName: company.legalName || "",
      contactEmail: company.contactEmail || "",
      phone: company.phone || "",
      address: company.address || "",
      countries: company.countries || "",
      taxId: company.taxId || "",
      description: company.description || "",
      mainExpertise: companySkillsList.map(s => s.name),
      industries: companyIndustriesList.map(i => i.name),
      logoUrl: company.logoUrl || undefined,
      services: serviceList.map(s => ({
        id: `s${s.id}`,
        entityType: 'service' as const,
        title: s.title,
        description: s.description || "",
        imageUrl: s.imageUrl || undefined,
        type: (s.type as 'service' | 'product') || 'service',
        tags: [],
        createdAt: s.createdAt.getTime(),
        lastUpdated: s.updatedAt.getTime(),
      })),
      team: teamList.map(t => ({
        id: `t${t.id}`,
        entityType: 'team_member' as const,
        name: t.name,
        role: t.role,
        summary: t.summary || "",
        imageUrl: t.imageUrl || undefined,
        cvUrl: t.cvUrl || undefined,
        documents: [],
        tags: [],
        createdAt: t.createdAt.getTime(),
        lastUpdated: t.updatedAt.getTime(),
      })),
      portfolio: projectList.map(p => ({
        id: `p${p.id}`,
        entityType: 'project' as const,
        title: p.title,
        year: p.year || "",
        country: p.country || "",
        summary: p.summary || "",
        imageUrl: p.imageUrl || undefined,
        validationStatus: (p.validationStatus as 'validated' | 'semi-validated' | 'not-validated') || 'not-validated',
        documents: [],
        tags: [],
        createdAt: p.createdAt.getTime(),
        lastUpdated: p.updatedAt.getTime(),
      })),
      referenceHub: sectionList.map(s => ({
        id: `rs${s.id}`,
        entityType: 'section' as const,
        title: s.title,
        documents: [],
        tags: [],
        createdAt: s.createdAt.getTime(),
        lastUpdated: s.createdAt.getTime(),
      })),
      branding: {
        primary: company.brandPrimary || '#4f46e5',
        secondary: company.brandSecondary || '#7c3aed',
        text: company.brandText || '#1e293b',
        background: company.brandBackground || '#ffffff',
      },
      lastUpdated: company.updatedAt.getTime(),
    };
  }

  async updateProfile(updates: Partial<CompanyProfile>): Promise<CompanyProfile> {
    const company = await this.getOrCreateDefaultCompany();
    
    // Update company fields
    const companyUpdates: Partial<InsertCompany> = {};
    if (updates.name !== undefined) companyUpdates.name = updates.name;
    if (updates.legalName !== undefined) companyUpdates.legalName = updates.legalName;
    if (updates.contactEmail !== undefined) companyUpdates.contactEmail = updates.contactEmail;
    if (updates.phone !== undefined) companyUpdates.phone = updates.phone;
    if (updates.address !== undefined) companyUpdates.address = updates.address;
    if (updates.countries !== undefined) companyUpdates.countries = updates.countries;
    if (updates.taxId !== undefined) companyUpdates.taxId = updates.taxId;
    if (updates.description !== undefined) companyUpdates.description = updates.description;
    if (updates.logoUrl !== undefined) companyUpdates.logoUrl = updates.logoUrl;
    if (updates.branding) {
      companyUpdates.brandPrimary = updates.branding.primary;
      companyUpdates.brandSecondary = updates.branding.secondary;
      companyUpdates.brandText = updates.branding.text;
      companyUpdates.brandBackground = updates.branding.background;
    }
    
    if (Object.keys(companyUpdates).length > 0) {
      await this.updateCompany(company.id, companyUpdates);
    }

    // Update expertise/skills
    if (updates.mainExpertise) {
      await db.delete(companySkills).where(eq(companySkills.companyId, company.id));
      for (const skillName of updates.mainExpertise) {
        const skill = await this.getOrCreateSkill(skillName);
        await this.linkSkillToCompany(company.id, skill.id);
      }
    }

    // Update industries
    if (updates.industries) {
      await db.delete(companyIndustries).where(eq(companyIndustries.companyId, company.id));
      for (const industryName of updates.industries) {
        const industry = await this.getOrCreateIndustry(industryName);
        await this.linkIndustryToCompany(company.id, industry.id);
      }
    }

    // Update team members
    if (updates.team) {
      // Delete existing team members
      const existingTeam = await this.getTeamMembers(company.id);
      for (const member of existingTeam) {
        await this.deleteTeamMember(member.id);
      }
      // Create new team members
      for (const member of updates.team) {
        await this.createTeamMember({
          companyId: company.id,
          name: member.name,
          role: member.role,
          summary: member.summary,
          imageUrl: member.imageUrl,
          cvUrl: member.cvUrl,
        });
      }
    }

    // Update projects
    if (updates.portfolio) {
      // Delete existing projects
      const existingProjects = await this.getProjects(company.id);
      for (const project of existingProjects) {
        await this.deleteProject(project.id);
      }
      // Create new projects
      for (const project of updates.portfolio) {
        await this.createProject({
          companyId: company.id,
          title: project.title,
          year: project.year,
          country: project.country,
          summary: project.summary,
          imageUrl: project.imageUrl,
          validationStatus: project.validationStatus,
        });
      }
    }

    // Update services
    if (updates.services) {
      // Delete existing services
      const existingServices = await this.getServices(company.id);
      for (const service of existingServices) {
        await this.deleteService(service.id);
      }
      // Create new services
      for (const service of updates.services) {
        await this.createService({
          companyId: company.id,
          title: service.title,
          description: service.description,
          type: service.type,
          imageUrl: service.imageUrl,
        });
      }
    }

    return this.getProfile();
  }

  // Validation operations
  async createValidationToken(data: InsertValidationToken): Promise<ValidationToken> {
    const [token] = await db.insert(validationTokens).values(data).returning();
    return token;
  }

  async getValidationTokenByToken(token: string): Promise<ValidationToken | undefined> {
    const [result] = await db.select().from(validationTokens).where(eq(validationTokens.token, token));
    return result;
  }

  async getValidationTokensByProject(projectId: number): Promise<ValidationToken[]> {
    return db.select().from(validationTokens)
      .where(eq(validationTokens.projectId, projectId))
      .orderBy(desc(validationTokens.createdAt));
  }

  async updateValidationToken(id: number, updates: Partial<ValidationToken>): Promise<ValidationToken> {
    const [updated] = await db.update(validationTokens)
      .set(updates)
      .where(eq(validationTokens.id, id))
      .returning();
    return updated;
  }

  async createValidationDocument(data: InsertValidationDocument): Promise<ValidationDocument> {
    const [doc] = await db.insert(validationDocuments).values(data).returning();
    return doc;
  }

  async getValidationDocumentsByProject(projectId: number): Promise<ValidationDocument[]> {
    return db.select().from(validationDocuments)
      .where(eq(validationDocuments.projectId, projectId))
      .orderBy(desc(validationDocuments.createdAt));
  }

  async updateValidationDocument(id: number, updates: Partial<ValidationDocument>): Promise<ValidationDocument> {
    const [updated] = await db.update(validationDocuments)
      .set(updates)
      .where(eq(validationDocuments.id, id))
      .returning();
    return updated;
  }

  async countValidatedDocs(projectId: number): Promise<number> {
    const result = await db.select({ count: sql<number>`count(*)` })
      .from(validationDocuments)
      .where(and(
        eq(validationDocuments.projectId, projectId),
        eq(validationDocuments.isValidEvidence, true)
      ));
    return Number(result[0]?.count || 0);
  }

  // Bid Assistant operations
  async getBidProjects(companyId: number): Promise<BidProject[]> {
    return db.select().from(bidProjects)
      .where(eq(bidProjects.companyId, companyId))
      .orderBy(desc(bidProjects.createdAt));
  }

  async getBidProject(id: number): Promise<BidProject | undefined> {
    const [project] = await db.select().from(bidProjects).where(eq(bidProjects.id, id));
    return project;
  }

  async createBidProject(data: InsertBidProject): Promise<BidProject> {
    const [project] = await db.insert(bidProjects).values(data).returning();
    return project;
  }

  async updateBidProject(id: number, updates: Partial<InsertBidProject>): Promise<BidProject> {
    const [project] = await db.update(bidProjects)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(bidProjects.id, id))
      .returning();
    return project;
  }

  async deleteBidProject(id: number): Promise<void> {
    await db.delete(bidTasks).where(eq(bidTasks.bidProjectId, id));
    await db.delete(bidChatMessages).where(eq(bidChatMessages.bidProjectId, id));
    await db.delete(bidProjects).where(eq(bidProjects.id, id));
  }

  async getBidTasks(bidProjectId: number): Promise<BidTask[]> {
    return db.select().from(bidTasks)
      .where(eq(bidTasks.bidProjectId, bidProjectId))
      .orderBy(bidTasks.sortOrder, bidTasks.createdAt);
  }

  async createBidTask(data: InsertBidTask): Promise<BidTask> {
    const [task] = await db.insert(bidTasks).values(data).returning();
    return task;
  }

  async updateBidTask(id: number, updates: Partial<InsertBidTask>): Promise<BidTask> {
    const [task] = await db.update(bidTasks)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(bidTasks.id, id))
      .returning();
    return task;
  }

  async deleteBidTask(id: number): Promise<void> {
    await db.delete(bidTasks).where(eq(bidTasks.id, id));
  }

  async getBidChatMessages(bidProjectId: number, sectionType?: string): Promise<BidChatMessage[]> {
    if (sectionType) {
      return db.select().from(bidChatMessages)
        .where(and(
          eq(bidChatMessages.bidProjectId, bidProjectId),
          eq(bidChatMessages.sectionType, sectionType)
        ))
        .orderBy(bidChatMessages.createdAt);
    }
    return db.select().from(bidChatMessages)
      .where(eq(bidChatMessages.bidProjectId, bidProjectId))
      .orderBy(bidChatMessages.createdAt);
  }

  async createBidChatMessage(data: InsertBidChatMessage): Promise<BidChatMessage> {
    const [message] = await db.insert(bidChatMessages).values(data).returning();
    return message;
  }

  // Bid document operations
  async getBidDocuments(bidProjectId: number): Promise<BidDocument[]> {
    return db.select().from(bidDocuments)
      .where(eq(bidDocuments.bidProjectId, bidProjectId))
      .orderBy(desc(bidDocuments.createdAt));
  }

  async getBidDocumentsByCategory(bidProjectId: number, category: string): Promise<BidDocument[]> {
    return db.select().from(bidDocuments)
      .where(and(
        eq(bidDocuments.bidProjectId, bidProjectId),
        eq(bidDocuments.category, category)
      ))
      .orderBy(desc(bidDocuments.createdAt));
  }

  async getBidDocument(id: number): Promise<BidDocument | undefined> {
    const [doc] = await db.select().from(bidDocuments).where(eq(bidDocuments.id, id));
    return doc;
  }

  async getBidDocumentByHash(bidProjectId: number, hash: string): Promise<BidDocument | undefined> {
    const [doc] = await db.select().from(bidDocuments)
      .where(and(
        eq(bidDocuments.bidProjectId, bidProjectId),
        eq(bidDocuments.hash, hash)
      ));
    return doc;
  }

  async createBidDocument(data: InsertBidDocument): Promise<BidDocument> {
    const [doc] = await db.insert(bidDocuments).values(data).returning();
    return doc;
  }

  async updateBidDocument(id: number, updates: Partial<InsertBidDocument>): Promise<BidDocument> {
    const [doc] = await db.update(bidDocuments)
      .set(updates)
      .where(eq(bidDocuments.id, id))
      .returning();
    return doc;
  }

  async deleteBidDocument(id: number): Promise<void> {
    // First delete any task-document links
    await db.delete(bidTaskDocuments).where(eq(bidTaskDocuments.bidDocumentId, id));
    // Then delete the document
    await db.delete(bidDocuments).where(eq(bidDocuments.id, id));
  }

  // Bid task-document linking operations
  async getBidTaskDocuments(bidTaskId: number): Promise<(BidTaskDocument & { document: BidDocument })[]> {
    const links = await db.select().from(bidTaskDocuments)
      .where(eq(bidTaskDocuments.bidTaskId, bidTaskId));
    
    const results: (BidTaskDocument & { document: BidDocument })[] = [];
    for (const link of links) {
      const [doc] = await db.select().from(bidDocuments)
        .where(eq(bidDocuments.id, link.bidDocumentId));
      if (doc) {
        results.push({ ...link, document: doc });
      }
    }
    return results;
  }

  async linkBidDocumentToTask(bidTaskId: number, bidDocumentId: number, relationType: string = 'source'): Promise<BidTaskDocument> {
    const [link] = await db.insert(bidTaskDocuments)
      .values({ bidTaskId, bidDocumentId, relationType })
      .returning();
    return link;
  }

  async unlinkBidDocumentFromTask(id: number): Promise<void> {
    await db.delete(bidTaskDocuments).where(eq(bidTaskDocuments.id, id));
  }

  async getTasksForBidDocument(bidDocumentId: number): Promise<BidTask[]> {
    const links = await db.select().from(bidTaskDocuments)
      .where(eq(bidTaskDocuments.bidDocumentId, bidDocumentId));
    
    if (links.length === 0) return [];
    
    const taskIds = links.map(l => l.bidTaskId);
    return db.select().from(bidTasks)
      .where(inArray(bidTasks.id, taskIds));
  }

  // Bid submission requirements operations
  async getBidSubmissionRequirements(bidProjectId: number): Promise<BidSubmissionRequirement[]> {
    return db.select().from(bidSubmissionRequirements)
      .where(eq(bidSubmissionRequirements.bidProjectId, bidProjectId))
      .orderBy(bidSubmissionRequirements.sortOrder);
  }

  async createBidSubmissionRequirement(data: InsertBidSubmissionRequirement): Promise<BidSubmissionRequirement> {
    const [req] = await db.insert(bidSubmissionRequirements).values(data).returning();
    return req;
  }

  async updateBidSubmissionRequirement(id: number, updates: Partial<InsertBidSubmissionRequirement>): Promise<BidSubmissionRequirement> {
    const [req] = await db.update(bidSubmissionRequirements)
      .set(updates)
      .where(eq(bidSubmissionRequirements.id, id))
      .returning();
    return req;
  }

  async deleteBidSubmissionRequirement(id: number): Promise<void> {
    await db.delete(bidSubmissionRequirements).where(eq(bidSubmissionRequirements.id, id));
  }

  async deleteAllBidSubmissionRequirements(bidProjectId: number): Promise<void> {
    await db.delete(bidSubmissionRequirements)
      .where(eq(bidSubmissionRequirements.bidProjectId, bidProjectId));
  }

  // Bid clarifications operations
  async getBidClarifications(bidProjectId: number): Promise<BidClarification[]> {
    return db.select().from(bidClarifications)
      .where(eq(bidClarifications.bidProjectId, bidProjectId))
      .orderBy(bidClarifications.sortOrder);
  }

  async createBidClarification(data: InsertBidClarification): Promise<BidClarification> {
    const [clarification] = await db.insert(bidClarifications).values(data).returning();
    return clarification;
  }

  async updateBidClarification(id: number, updates: Partial<InsertBidClarification>): Promise<BidClarification> {
    const [clarification] = await db.update(bidClarifications)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(bidClarifications.id, id))
      .returning();
    return clarification;
  }

  async deleteBidClarification(id: number): Promise<void> {
    await db.delete(bidClarifications).where(eq(bidClarifications.id, id));
  }

  async deleteAllBidClarifications(bidProjectId: number): Promise<void> {
    await db.delete(bidClarifications)
      .where(eq(bidClarifications.bidProjectId, bidProjectId));
  }

  // ============================================================================
  // AI SETTINGS OPERATIONS
  // ============================================================================

  async getAllAiSettings(): Promise<AiSettings[]> {
    return db.select().from(aiSettings);
  }

  async getAiSetting(taskType: AITaskType): Promise<AiSettings | undefined> {
    const [setting] = await db.select().from(aiSettings)
      .where(eq(aiSettings.taskType, taskType));
    return setting;
  }

  async upsertAiSetting(data: InsertAiSettings): Promise<AiSettings> {
    // Check if setting exists
    const existing = await this.getAiSetting(data.taskType as AITaskType);
    
    if (existing) {
      // Update existing
      const [updated] = await db.update(aiSettings)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(aiSettings.taskType, data.taskType))
        .returning();
      return updated;
    } else {
      // Insert new
      const [created] = await db.insert(aiSettings).values(data).returning();
      return created;
    }
  }

  async initializeDefaultAiSettings(): Promise<void> {
    // Initialize default settings for all task types if they don't exist
    for (const taskType of AI_TASK_TYPES) {
      const existing = await this.getAiSetting(taskType);
      if (!existing) {
        await db.insert(aiSettings).values({
          taskType,
          provider: 'gemini',
          model: 'gemini-2.5-flash',
          temperature: '0.7',
          maxTokens: 4096,
          isEnabled: true,
        });
      }
    }
  }
}

export const storage = new DatabaseStorage();
