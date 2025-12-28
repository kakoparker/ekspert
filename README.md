# ekspert.ai

AI-Powered Company Profile Builder with Bid Assistant

## Overview

ekspert.ai is a comprehensive platform designed to automatically build company profiles, verified experience portfolios, and core team bios from various documents. It leverages Google's Gemini AI and OpenAI for intelligent document analysis, featuring a knowledge graph architecture optimized for AI agent consumption.

## Features

- **Company Profile Management**: Centralized company information with expertise tags and industry classification
- **Team Management**: Team member profiles with roles, summaries, and document attachments
- **Portfolio Projects**: Track projects with validation status, country filtering, and client testimonials
- **Reference Hub**: Organized document storage for legal, marketing, and technical materials with AI summaries
- **ProfileGPT**: AI chatbot for document analysis and profile generation
- **Bid Assistant**: AI-powered tender preparation with 2-step analysis workflow
- **Knowledge Graph**: Entity relationship explorer with semantic search (pgvector)
- **Brochure Preview**: Customizable company brochures with print functionality

## Tech Stack

- **Frontend**: React, TypeScript, Tailwind CSS, Shadcn UI, Wouter (routing)
- **Backend**: Express.js, TypeScript
- **Database**: PostgreSQL with pgvector extension (Drizzle ORM)
- **AI Providers**: Google Gemini, OpenAI (configurable per task)

## Prerequisites

- Node.js 20+
- PostgreSQL 15+ with pgvector extension
- API keys for AI providers (Gemini and/or OpenAI)

## Installation

1. Clone the repository:
```bash
git clone https://github.com/yourusername/ekspert-ai.git
cd ekspert-ai
```

2. Install dependencies:
```bash
npm install
```

3. Set up environment variables:
```bash
cp .env.example .env
# Edit .env with your configuration
```

4. Set up the database:
```bash
# Ensure PostgreSQL is running with pgvector extension
# Run database migrations
npm run db:push
```

5. Start the development server:
```bash
npm run dev
```

The application will be available at `http://localhost:5000`

## Environment Variables

See `.env.example` for all required environment variables. Key variables include:

- `DATABASE_URL`: PostgreSQL connection string
- `GEMINI_API_KEY`: Google Gemini API key
- `OPENAI_API_KEY`: OpenAI API key
- `SESSION_SECRET`: Secret for session encryption
- `RESEND_API_KEY`: (Optional) Resend API key for email functionality

## Project Structure

```
ekspert-ai/
├── client/                 # React frontend
│   └── src/
│       ├── components/     # Reusable UI components
│       ├── pages/          # Page components
│       ├── hooks/          # Custom React hooks
│       └── lib/            # Utilities and API client
├── server/                 # Express backend
│   ├── routes.ts           # API routes
│   ├── storage.ts          # Database operations (IStorage interface)
│   ├── gemini.ts           # Google Gemini AI integration
│   ├── ai-provider.ts      # Multi-provider AI abstraction
│   └── github.ts           # GitHub integration
├── shared/                 # Shared types and schemas
│   └── schema.ts           # Drizzle ORM schema definitions
├── migrations/             # Database migrations
└── attached_assets/        # Uploaded files (excluded from git)
```

## API Documentation

### Core Endpoints

- `GET/POST /api/company-info` - Company profile management
- `GET/POST/PATCH/DELETE /api/team-members` - Team member CRUD
- `GET/POST/PATCH/DELETE /api/portfolio-items` - Portfolio project CRUD
- `GET/POST/DELETE /api/documents` - Document management

### AI Endpoints

- `POST /api/chat` - ProfileGPT chat interface
- `POST /api/bid-projects/:id/overview` - Quick tender overview extraction
- `POST /api/bid-projects/:id/start-preparation` - Full tender preparation
- `GET /api/knowledge-graph` - Knowledge graph data
- `POST /api/semantic-search` - Vector-based semantic search

### Settings

- `GET/POST /api/ai-settings` - AI provider configuration per task type

## Bid Assistant Workflow

The Bid Assistant uses a 2-step tender analysis workflow:

1. **Quick Overview**: Analyzes top 3 priority documents (RFP, ToR, Instructions) to extract:
   - Tender name, budget, country, deadline
   - Contracting authority, evaluation criteria
   - Key requirements summary

2. **Full Preparation**: After user review, extracts:
   - Tasks and deliverables
   - Submission requirements
   - Clarification questions
   - Section-specific chat for document preparation

## Database Schema

The application uses PostgreSQL with the following main tables:

- `company_info` - Company profile data
- `team_members` - Team member profiles
- `portfolio_items` - Portfolio projects
- `documents` - Document metadata and content
- `knowledge_entities` / `knowledge_relations` - Knowledge graph
- `bid_projects` / `bid_documents` / `bid_chat_messages` - Bid Assistant data
- `ai_settings` - Per-task AI provider configuration

Vector embeddings are stored using pgvector for semantic search functionality.

## Scripts

- `npm run dev` - Start development server
- `npm run build` - Build for production
- `npm run db:push` - Push schema changes to database

## Deployment

The application is designed to run on any Node.js hosting platform:

1. Set all required environment variables
2. Ensure PostgreSQL with pgvector is accessible
3. Run `npm run build`
4. Start with `npm start` or configure your hosting platform

## License

MIT License

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request
