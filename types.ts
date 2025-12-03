
export type EntityType = 'company' | 'service' | 'team_member' | 'project' | 'document' | 'section';
export type ValidationStatus = 'not-validated' | 'semi-validated' | 'validated';

// Base interface for the "Second Brain" architecture
export interface KnowledgeNode {
  id: string;
  entityType: EntityType;
  tags: string[];
  createdAt: number;
  lastUpdated: number;
  vectorStatus?: 'pending' | 'indexed' | 'error'; // For future Vector DB integration
}

export interface ReferenceDoc extends KnowledgeNode {
  entityType: 'document';
  name: string;
  type: string; // 'pdf', 'docx', 'image', etc.
  url: string;
  size?: string;
  aiSummary?: string; // Pre-processed summary for context injection
  parentId?: string; // ID of the Project, TeamMember, or Section this belongs to
}

export interface ServiceProduct extends KnowledgeNode {
  entityType: 'service';
  title: string;
  description: string;
  imageUrl?: string;
  type: 'service' | 'product';
}

export interface TeamMember extends KnowledgeNode {
  entityType: 'team_member';
  name: string;
  role: string;
  summary: string;
  imageUrl?: string;
  cvUrl?: string; 
  documents: ReferenceDoc[]; // Specific docs like Certifications, Full Bio
}

export interface Project extends KnowledgeNode {
  entityType: 'project';
  title: string;
  year: string;
  country: string;
  summary: string;
  imageUrl?: string;
  validationStatus?: ValidationStatus;
  documents: ReferenceDoc[]; // Specific docs like Contracts, Final Reports
}

export interface ReferenceSection extends KnowledgeNode {
  entityType: 'section';
  title: string;
  documents: ReferenceDoc[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: number;
  attachments?: { name: string; type: string; url: string }[];
}

export interface BrandColors {
  primary: string;
  secondary: string;
  text: string;
  background: string;
}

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
  services: ServiceProduct[];
  team: TeamMember[];
  portfolio: Project[];
  referenceHub: ReferenceSection[];
  branding?: BrandColors;
  lastUpdated: number;
}

// --- INITIALIZERS ---

const createNode = (type: EntityType): KnowledgeNode => ({
  id: crypto.randomUUID(),
  entityType: type,
  tags: [],
  createdAt: Date.now(),
  lastUpdated: Date.now()
});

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
    { ...createNode('section'), id: 'rs1', title: 'Legal Documents', documents: [] },
    { ...createNode('section'), id: 'rs2', title: 'Financial Reports', documents: [] },
    { ...createNode('section'), id: 'rs3', title: 'Marketing Assets', documents: [] }
  ] as ReferenceSection[],
  branding: {
    primary: '#4f46e5',
    secondary: '#7c3aed',
    text: '#1e293b',
    background: '#ffffff'
  },
  lastUpdated: Date.now()
};

// --- MOCK DATA ---

export const MOCK_COMPANY_INFO: Partial<CompanyProfile> = {
  name: "Arxia",
  legalName: "Arxia SRL",
  contactEmail: "daniel.homorodean@arxia.com",
  phone: "+40 744 399 015",
  address: "Str. Tipografiei 28, 400101, Cluj-Napoca, Romania",
  countries: "Romania, Chile, Rwanda, Senegal, Ethiopia, Uganda, Peru, Burundi, Somalia, Central African Republic, Zambia, Tunisia",
  taxId: "RO-12345678",
  description: "ARXIA is a Digital Transformation Company that aims to transform countries, governments and industries using technology. We provide expertise and solutions in Digital Government, Digital Development, Digital Public Infrastructure (DPI), and Digital Goods. We combine consulting, software engineering, and capacity building to help governments, international organizations, and national industries to build secure, scalable, interoperable, and standards-based solutions that improve service delivery and institutional efficiency in Europe, Africa, and Latin America.",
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
      title: 'eGovernment Strategies & Implementation', 
      description: 'Consultancy and technical implementation for eServices modeling, portal standardization, and digital government roadmaps.', 
      type: 'service' 
    } as ServiceProduct,
    { 
      ...createNode('service'),
      id: 's2', 
      title: 'Digital Public Infrastructure (DPI)', 
      description: 'Development and implementation of top-tier DPI solutions including e-Services, Government Communications, and e-Financial Systems.', 
      type: 'service' 
    } as ServiceProduct,
    { 
      ...createNode('service'),
      id: 's3', 
      title: 'Mining & Natural Resources Traceability', 
      description: 'Audits, standards development, and systems for mining data traceability and digitalization.', 
      type: 'service' 
    } as ServiceProduct,
    { 
      ...createNode('service'),
      id: 's4', 
      title: 'AI for Government Services', 
      description: 'AI agents, chatbots, and AI-powered e-services to improve citizen interaction and process automation.', 
      type: 'service' 
    } as ServiceProduct,
    { 
      ...createNode('service'),
      id: 's5', 
      title: 'Interoperability Frameworks', 
      description: 'Designing architectures and technical standards for secure data exchange between institutions.', 
      type: 'service' 
    } as ServiceProduct
  ],
  referenceHub: [
    { 
      ...createNode('section'),
      id: 'rs1', 
      title: 'Legal Documents', 
      documents: [
        { ...createNode('document'), id: 'd1', name: 'Incorporation Certificate.pdf', type: 'pdf', url: '#', size: '1.2 MB' },
        { ...createNode('document'), id: 'd2', name: 'Tax Compliance 2024.pdf', type: 'pdf', url: '#', size: '0.8 MB' }
      ] as ReferenceDoc[]
    } as ReferenceSection,
    { 
      ...createNode('section'),
      id: 'rs2', 
      title: 'Marketing Assets', 
      documents: [
        { ...createNode('document'), id: 'd3', name: 'Brand Guidelines v2.pdf', type: 'pdf', url: '#', size: '4.5 MB' },
        { ...createNode('document'), id: 'd4', name: 'Company Brochure EN.pdf', type: 'pdf', url: '#', size: '2.1 MB' }
      ] as ReferenceDoc[]
    } as ReferenceSection,
    {
      ...createNode('section'),
      id: 'rs3',
      title: 'Technical Specs',
      documents: []
    } as ReferenceSection
  ],
  branding: {
    primary: '#dc2626',
    secondary: '#1e3a8a',
    text: '#0f172a',
    background: '#ffffff'
  }
};

export const MOCK_TEAM: TeamMember[] = [
  { 
    ...createNode('team_member'),
    id: 't1', 
    name: "Daniel Homorodean", 
    role: "CEO", 
    summary: "Daniel leads Arxia with a vision for global digital transformation. Based in Romania, he drives the company's strategic direction in Digital Government and international development.",
    documents: []
  } as TeamMember,
  { 
    ...createNode('team_member'),
    id: 't2', 
    name: "Carlos Parker", 
    role: "Head of International Growth", 
    summary: "Based in Santiago, Chile, Carlos oversees Arxia's expansion into international markets, fostering partnerships across Latin America and beyond.",
    documents: []
  } as TeamMember,
  { 
    ...createNode('team_member'),
    id: 't3', 
    name: "Grace Labong", 
    role: "Business Development Manager - Africa", 
    summary: "Grace manages business development and strategic relationships across the African continent, facilitating digital development projects in key nations.",
    documents: []
  } as TeamMember
];

export const MOCK_PROJECTS: Project[] = [
  { 
    ...createNode('project'),
    id: 'p1', 
    title: "National Institutional Services for Refugees", 
    year: "2023-2024", 
    country: "Romania", 
    summary: "Created an interoperable platform integrating multiple public institutions to deliver services to Ukrainian refugees. The system features multilingual AI-powered access, developed in partnership with the World Bank.", 
    tags: ["Interoperability", "AI", "Public Sector"],
    validationStatus: 'validated',
    documents: []
  } as Project,
  { 
    ...createNode('project'),
    id: 'p2', 
    title: "Mining Data Interoperability & Traceability", 
    year: "2024-2025", 
    country: "12 African Countries", 
    summary: "Developed regional technical standards for the ICGLR to be applied by its 12 member states. The project focuses on reporting, auditing mining-related data, licensing, and export permits.", 
    tags: ["Mining", "Standardization", "Africa"],
    validationStatus: 'semi-validated',
    documents: []
  } as Project,
  { 
    ...createNode('project'),
    id: 'p3', 
    title: "AI Virtual Health Assistant", 
    year: "2020-2022", 
    country: "Rwanda", 
    summary: "Implemented a knowledge-based chatbot for multilingual public health information dissemination for the Government of Rwanda and GIZ. Includes Text-to-Speech (TTS) and Speech-to-Text (STT) in local languages.", 
    tags: ["Health", "AI", "Chatbot"],
    validationStatus: 'validated',
    documents: []
  } as Project,
  { 
    ...createNode('project'),
    id: 'p4', 
    title: "Standardization of Government Websites", 
    year: "2019-2025", 
    country: "Rwanda, Somalia", 
    summary: "Defined standards, provided training, and supported the full life-cycle standardization of public sector websites using open-source technologies to ensure consistency and accessibility.", 
    tags: ["Web", "Standardization", "Open Source"],
    validationStatus: 'not-validated',
    documents: []
  } as Project,
  { 
    ...createNode('project'),
    id: 'p5', 
    title: "National e-Government Framework", 
    year: "2019-2020", 
    country: "Romania", 
    summary: "Provided consultancy and training for 16 central institutions. Focused on process documentation, redesign for digitalization, and training on BPM & BPMN 2.0.", 
    tags: ["Consultancy", "BPMN", "Digital Strategy"],
    validationStatus: 'semi-validated',
    documents: []
  } as Project
];
