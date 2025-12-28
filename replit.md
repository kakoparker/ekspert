# ekspert.ai - AI-Powered Company Profile Builder

## Overview
ekspert.ai is an AI-powered platform designed to automatically build comprehensive company profiles, verified experience portfolios, and core team bios from various documents. It leverages Google's Gemini AI for intelligent document analysis and profile generation, featuring a knowledge graph architecture optimized for AI agent consumption. The platform aims to streamline the creation of professional company documentation, enhance tender preparation, and provide a centralized, semantically searchable knowledge base.

## User Preferences
I prefer iterative development with clear communication at each stage. Please ask before making significant architectural changes or adding new external dependencies. I value detailed explanations for complex features or decisions. Ensure all AI-generated content adheres to professional formatting standards and is ready for direct use.

## System Architecture
The application follows a client-server architecture.

**Frontend (Client):**
- **Frameworks:** React, TypeScript, Tailwind CSS, Shadcn UI for a modern and responsive user interface.
- **Routing:** Wouter for client-side navigation.
- **State Management:** TanStack Query and React Context for efficient data fetching and global state management.
- **UI/UX Decisions:** Utilizes Shadcn UI components for a consistent design system. Features include customizable branding colors for brochure previews and a dark/light theme toggle.
- **Key Pages:** Company Info, Team, Portfolio, Reference Hub, ProfileGPT (AI chat), Bid Assistant (AI-powered tender preparation), Knowledge Graph Explorer, and AI Settings.

**Backend (Server):**
- **Framework:** Express.js with TypeScript.
- **Database:** PostgreSQL, enhanced with the `pgvector` extension for efficient storage and retrieval of vector embeddings, enabling semantic search capabilities. Drizzle ORM is used for database interactions and migrations.
- **AI Integration:** Multi-provider AI architecture supporting both Google Gemini and OpenAI with per-task model configuration:
    - **Supported Providers:** Google Gemini (gemini-2.5-flash, gemini-2.5-pro, etc.) and OpenAI (gpt-4o, gpt-4o-mini, gpt-5, etc.)
    - **Per-Task Configuration:** Each AI task type (chat, document analysis, deliverable extraction, etc.) can be configured to use different providers and models via the AI Settings page
    - **AI Settings Page:** Located at `/settings`, allows configuring provider, model, and temperature per task type with connection testing
    - **Provider Abstraction:** `server/ai-provider.ts` implements Strategy pattern for seamless provider switching
- **Core Features:**
    - **Company Information Management:** Comprehensive details, expertise, industry tags.
    - **Team Profiles:** Detailed member cards with roles, summaries, and document attachments.
    - **Portfolio Projects:** Track validation status and filter by country.
    - **Reference Hub:** Organized sections for legal, marketing, and technical documents with AI-generated summaries.
    - **ProfileGPT:** AI chatbot for document analysis and profile generation.
    - **Bid Assistant:** AI-powered tender preparation, including document analysis, task management, submission requirement extraction, clarification tracking, and proposal generation with professionally formatted AI output.
    - **Knowledge Graph:** Entity relationship explorer with semantic search, powered by vector embeddings for context retrieval.
    - **Brochure Preview:** Customizable branding and print functionality.
    - **Portfolio Validation:** Email testimonial requests to clients and AI analysis of supporting document evidence.
    - **"Build with AI" features:** Automated profile, team member, and project extraction from documents or webpages.
- **API Design:** A comprehensive set of RESTful APIs for managing core profiles, AI interactions, semantic search, context retrieval (specifically for external AI agents), portfolio validation, and bid assistant functionalities. These APIs are designed for seamless integration and data access.
- **Security:** Includes measures for SQL injection prevention and Zod validation on all endpoints to ensure data integrity and security.

## External Dependencies
- **AI Providers:** 
    - Google Gemini AI (@google/genai) - Primary provider for document analysis, chat, and content generation
    - OpenAI (openai) - Alternative provider with GPT-4o and GPT-5 models, configurable per task type
- **PostgreSQL:** The primary database, extended with `pgvector` for vector embeddings and semantic search. AI settings stored in `ai_settings` table.
- **Cloud Storage (Implicit):** For storing uploaded documents.
- **Email Service (Implicit):** For sending portfolio validation request emails.

## Recent Changes
- **Streamlined Phase-Driven Bid Workflow (December 2025):** Implemented a structured 5-phase workflow for tender preparation:
    - **Phases:** welcome → analysis → review → preparation → completion
    - **Welcome Phase:** Single "Start preparing this tender" button opens bulk upload dialog
    - **Bulk Upload:** Upload ALL tender documents at once via modal; AI analyzes and auto-populates Tasks, Submissions, Clarifications, and Docs sections
    - **Review Phase:** User reviews AI-extracted data, edits as needed
    - **Preparation Phase:** "PREPARE BID" button creates section tabs (Admin/Tech/Financial) for document preparation with AI assistance
    - **Completion Tracking:** Progress indicator shows tasks with linked documents; "Ready to Submit" badge when all tasks have associated documents
    - **Document Linking:** TaskDocumentLinker component allows associating reference documents to each task
    - **API Endpoints:** `/api/bid-projects/:id/bulk-analyze` for document processing, `/api/bid-projects/:id/completion-status` for progress tracking
- **Multi-Tab Section Chat Interface (December 2025):** Added tabbed interface for parallel document preparation in Bid Assistant. Features:
    - **Section Tabs:** Main, Administrative, Technical, and Financial tabs (visible only when tasks exist)
    - **Prepare Documents Button:** One-click initialization creates task lists in each section tab
    - **Section-Specific State:** Each tab maintains independent chat history, messages persist across tab switches
    - **Server-Side Idempotency:** Prevents duplicate initialization across page refreshes or multiple clicks
    - **Database Support:** Added `section_type` column to `bid_chat_messages` table for section filtering
- **Fixed PDF Processing in Bid Assistant (December 2025):** Resolved issue where PDF attachments in Bid Assistant chat would return "I couldn't generate a response". Root cause: OpenAI's `max_completion_tokens` was set too low (4096), leaving no room for output after processing large PDF documents. Fixed by increasing `max_tokens` to 16384 for bid_chat and 8192+ for other AI tasks. Added better logging for input token estimation and response diagnostics.
- **Multi-AI Provider Support (December 2025):** Added support for switching between OpenAI and Google Gemini AI providers. Users can configure different providers and models for different task types via the AI Settings page (`/settings`).

## Known Configuration
- **AI Settings**: All task types now have `max_tokens` set to at least 8192 to prevent truncation issues with large document analysis. The `bid_chat` task has 16384 to handle extensive tender documents.