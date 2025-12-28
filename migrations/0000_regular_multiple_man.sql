CREATE TABLE "ai_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"task_type" text NOT NULL,
	"provider" text DEFAULT 'gemini' NOT NULL,
	"model" text DEFAULT 'gemini-2.5-flash' NOT NULL,
	"temperature" text DEFAULT '0.7',
	"max_tokens" integer DEFAULT 4096,
	"is_enabled" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "ai_settings_task_type_unique" UNIQUE("task_type")
);
--> statement-breakpoint
CREATE TABLE "bid_analysis_configs" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"unit_of_analysis" text NOT NULL,
	"description" text,
	"format" text,
	"is_default" boolean DEFAULT false,
	"sort_order" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bid_chat_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"bid_project_id" integer NOT NULL,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"attachments" jsonb,
	"tool_calls" jsonb,
	"section_type" text DEFAULT 'main',
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bid_clarifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"bid_project_id" integer NOT NULL,
	"question" text NOT NULL,
	"context" text,
	"status" text DEFAULT 'pending',
	"answer" text,
	"priority" text DEFAULT 'medium',
	"sort_order" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bid_documents" (
	"id" serial PRIMARY KEY NOT NULL,
	"bid_project_id" integer NOT NULL,
	"name" text NOT NULL,
	"mime_type" text NOT NULL,
	"category" text DEFAULT 'tender',
	"size" integer,
	"inline_data" text,
	"ai_summary" text,
	"hash" text,
	"source_message_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bid_projects" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"name" text DEFAULT 'New Tender Project' NOT NULL,
	"assistant_name" text DEFAULT 'Bid Assistant',
	"status" text DEFAULT 'active',
	"phase" text DEFAULT 'welcome',
	"language" text DEFAULT 'EN',
	"is_consortium" boolean DEFAULT false,
	"consortium_partners" jsonb,
	"tender_name" text,
	"tender_country" text,
	"tender_budget" text,
	"tender_deadline" timestamp,
	"tender_donor" text,
	"sections_initialized" boolean DEFAULT false,
	"extracted_analysis" jsonb,
	"overview_status" text DEFAULT 'pending',
	"preparation_status" text DEFAULT 'pending',
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bid_submission_requirements" (
	"id" serial PRIMARY KEY NOT NULL,
	"bid_project_id" integer NOT NULL,
	"requirement" text NOT NULL,
	"value" text,
	"category" text DEFAULT 'general',
	"sort_order" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bid_task_documents" (
	"id" serial PRIMARY KEY NOT NULL,
	"bid_task_id" integer NOT NULL,
	"bid_document_id" integer NOT NULL,
	"relation_type" text DEFAULT 'source',
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bid_tasks" (
	"id" serial PRIMARY KEY NOT NULL,
	"bid_project_id" integer NOT NULL,
	"task" text NOT NULL,
	"description" text,
	"category" text DEFAULT 'General' NOT NULL,
	"status" text DEFAULT 'Pending',
	"responsible" text DEFAULT 'Unassigned',
	"document_id" integer,
	"sort_order" integer DEFAULT 0,
	"is_mandatory" boolean DEFAULT true,
	"template_provided" boolean DEFAULT false,
	"source_document" text,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "chat_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"attachments" jsonb,
	"context_used" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "companies" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text DEFAULT '' NOT NULL,
	"legal_name" text DEFAULT '',
	"contact_email" text DEFAULT '',
	"phone" text DEFAULT '',
	"address" text DEFAULT '',
	"countries" text DEFAULT '',
	"tax_id" text DEFAULT '',
	"description" text DEFAULT '',
	"logo_url" text,
	"brand_primary" text DEFAULT '#4f46e5',
	"brand_secondary" text DEFAULT '#7c3aed',
	"brand_text" text DEFAULT '#1e293b',
	"brand_background" text DEFAULT '#ffffff',
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "company_industries" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"industry_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "company_skills" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"skill_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "document_chunks" (
	"id" serial PRIMARY KEY NOT NULL,
	"document_id" integer NOT NULL,
	"chunk_index" integer NOT NULL,
	"content" text NOT NULL,
	"token_count" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"category" text,
	"url" text,
	"size" text,
	"content" text,
	"ai_summary" text,
	"metadata" jsonb,
	"is_processed" boolean DEFAULT false,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "industries" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "industries_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "project_documents" (
	"id" serial PRIMARY KEY NOT NULL,
	"project_id" integer NOT NULL,
	"document_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_skills" (
	"id" serial PRIMARY KEY NOT NULL,
	"project_id" integer NOT NULL,
	"skill_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "project_team_members" (
	"id" serial PRIMARY KEY NOT NULL,
	"project_id" integer NOT NULL,
	"team_member_id" integer NOT NULL,
	"role" text
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"title" text NOT NULL,
	"year" text,
	"country" text,
	"client" text,
	"summary" text DEFAULT '',
	"detailed_description" text,
	"image_url" text,
	"validation_status" text DEFAULT 'not-validated',
	"contract_value" text,
	"duration" text,
	"is_public" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reference_sections" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"sort_order" integer DEFAULT 0,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "section_documents" (
	"id" serial PRIMARY KEY NOT NULL,
	"section_id" integer NOT NULL,
	"document_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "services" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '',
	"type" text DEFAULT 'service',
	"image_url" text,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "skills" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"category" text,
	"description" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "skills_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "team_member_documents" (
	"id" serial PRIMARY KEY NOT NULL,
	"team_member_id" integer NOT NULL,
	"document_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "team_member_skills" (
	"id" serial PRIMARY KEY NOT NULL,
	"team_member_id" integer NOT NULL,
	"skill_id" integer NOT NULL,
	"proficiency_level" text
);
--> statement-breakpoint
CREATE TABLE "team_members" (
	"id" serial PRIMARY KEY NOT NULL,
	"company_id" integer NOT NULL,
	"name" text NOT NULL,
	"role" text NOT NULL,
	"summary" text DEFAULT '',
	"image_url" text,
	"cv_url" text,
	"email" text,
	"location" text,
	"years_experience" integer,
	"is_active" boolean DEFAULT true,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "validation_documents" (
	"id" serial PRIMARY KEY NOT NULL,
	"project_id" integer NOT NULL,
	"document_id" integer NOT NULL,
	"document_type" text,
	"ai_analysis_status" text DEFAULT 'pending',
	"ai_analysis_result" text,
	"is_valid_evidence" boolean DEFAULT false,
	"confidence_score" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"analyzed_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "validation_tokens" (
	"id" serial PRIMARY KEY NOT NULL,
	"project_id" integer NOT NULL,
	"token" text NOT NULL,
	"client_email" text NOT NULL,
	"client_name" text NOT NULL,
	"status" text DEFAULT 'pending',
	"sent_at" timestamp DEFAULT now() NOT NULL,
	"responded_at" timestamp,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "validation_tokens_token_unique" UNIQUE("token")
);
--> statement-breakpoint
ALTER TABLE "bid_analysis_configs" ADD CONSTRAINT "bid_analysis_configs_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bid_chat_messages" ADD CONSTRAINT "bid_chat_messages_bid_project_id_bid_projects_id_fk" FOREIGN KEY ("bid_project_id") REFERENCES "public"."bid_projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bid_clarifications" ADD CONSTRAINT "bid_clarifications_bid_project_id_bid_projects_id_fk" FOREIGN KEY ("bid_project_id") REFERENCES "public"."bid_projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bid_documents" ADD CONSTRAINT "bid_documents_bid_project_id_bid_projects_id_fk" FOREIGN KEY ("bid_project_id") REFERENCES "public"."bid_projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bid_documents" ADD CONSTRAINT "bid_documents_source_message_id_bid_chat_messages_id_fk" FOREIGN KEY ("source_message_id") REFERENCES "public"."bid_chat_messages"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bid_projects" ADD CONSTRAINT "bid_projects_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bid_submission_requirements" ADD CONSTRAINT "bid_submission_requirements_bid_project_id_bid_projects_id_fk" FOREIGN KEY ("bid_project_id") REFERENCES "public"."bid_projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bid_task_documents" ADD CONSTRAINT "bid_task_documents_bid_task_id_bid_tasks_id_fk" FOREIGN KEY ("bid_task_id") REFERENCES "public"."bid_tasks"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bid_task_documents" ADD CONSTRAINT "bid_task_documents_bid_document_id_bid_documents_id_fk" FOREIGN KEY ("bid_document_id") REFERENCES "public"."bid_documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bid_tasks" ADD CONSTRAINT "bid_tasks_bid_project_id_bid_projects_id_fk" FOREIGN KEY ("bid_project_id") REFERENCES "public"."bid_projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bid_tasks" ADD CONSTRAINT "bid_tasks_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_industries" ADD CONSTRAINT "company_industries_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_industries" ADD CONSTRAINT "company_industries_industry_id_industries_id_fk" FOREIGN KEY ("industry_id") REFERENCES "public"."industries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_skills" ADD CONSTRAINT "company_skills_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_skills" ADD CONSTRAINT "company_skills_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_chunks" ADD CONSTRAINT "document_chunks_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_documents" ADD CONSTRAINT "project_documents_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_documents" ADD CONSTRAINT "project_documents_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_skills" ADD CONSTRAINT "project_skills_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_skills" ADD CONSTRAINT "project_skills_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_team_members" ADD CONSTRAINT "project_team_members_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_team_members" ADD CONSTRAINT "project_team_members_team_member_id_team_members_id_fk" FOREIGN KEY ("team_member_id") REFERENCES "public"."team_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reference_sections" ADD CONSTRAINT "reference_sections_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "section_documents" ADD CONSTRAINT "section_documents_section_id_reference_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."reference_sections"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "section_documents" ADD CONSTRAINT "section_documents_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_member_documents" ADD CONSTRAINT "team_member_documents_team_member_id_team_members_id_fk" FOREIGN KEY ("team_member_id") REFERENCES "public"."team_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_member_documents" ADD CONSTRAINT "team_member_documents_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_member_skills" ADD CONSTRAINT "team_member_skills_team_member_id_team_members_id_fk" FOREIGN KEY ("team_member_id") REFERENCES "public"."team_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_member_skills" ADD CONSTRAINT "team_member_skills_skill_id_skills_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."skills"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "validation_documents" ADD CONSTRAINT "validation_documents_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "validation_documents" ADD CONSTRAINT "validation_documents_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "validation_tokens" ADD CONSTRAINT "validation_tokens_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_settings_task_type_idx" ON "ai_settings" USING btree ("task_type");--> statement-breakpoint
CREATE INDEX "bid_chat_project_section_idx" ON "bid_chat_messages" USING btree ("bid_project_id","section_type");--> statement-breakpoint
CREATE INDEX "bid_clarification_project_idx" ON "bid_clarifications" USING btree ("bid_project_id");--> statement-breakpoint
CREATE INDEX "bid_clarification_status_idx" ON "bid_clarifications" USING btree ("status");--> statement-breakpoint
CREATE INDEX "bid_document_project_idx" ON "bid_documents" USING btree ("bid_project_id");--> statement-breakpoint
CREATE INDEX "bid_document_category_idx" ON "bid_documents" USING btree ("category");--> statement-breakpoint
CREATE INDEX "bid_document_hash_idx" ON "bid_documents" USING btree ("hash");--> statement-breakpoint
CREATE INDEX "bid_project_status_idx" ON "bid_projects" USING btree ("status");--> statement-breakpoint
CREATE INDEX "bid_project_phase_idx" ON "bid_projects" USING btree ("phase");--> statement-breakpoint
CREATE INDEX "bid_submission_req_project_idx" ON "bid_submission_requirements" USING btree ("bid_project_id");--> statement-breakpoint
CREATE INDEX "bid_task_doc_task_idx" ON "bid_task_documents" USING btree ("bid_task_id");--> statement-breakpoint
CREATE INDEX "bid_task_doc_doc_idx" ON "bid_task_documents" USING btree ("bid_document_id");--> statement-breakpoint
CREATE INDEX "bid_task_project_idx" ON "bid_tasks" USING btree ("bid_project_id");--> statement-breakpoint
CREATE INDEX "bid_task_category_idx" ON "bid_tasks" USING btree ("category");--> statement-breakpoint
CREATE INDEX "document_category_idx" ON "documents" USING btree ("category");--> statement-breakpoint
CREATE INDEX "document_type_idx" ON "documents" USING btree ("type");--> statement-breakpoint
CREATE INDEX "project_country_idx" ON "projects" USING btree ("country");--> statement-breakpoint
CREATE INDEX "project_status_idx" ON "projects" USING btree ("validation_status");--> statement-breakpoint
CREATE INDEX "validation_docs_project_idx" ON "validation_documents" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "validation_token_idx" ON "validation_tokens" USING btree ("token");--> statement-breakpoint
CREATE INDEX "validation_project_idx" ON "validation_tokens" USING btree ("project_id");