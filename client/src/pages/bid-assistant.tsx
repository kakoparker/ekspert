import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Bot,
  User,
  Send,
  Paperclip,
  Loader2,
  Plus,
  Settings,
  CheckCircle2,
  FileText,
  UserCircle,
  Upload,
  Trash2,
  Save,
  X,
  LayoutDashboard,
  ChevronRight,
  Briefcase,
  Users,
  FolderOpen,
  Building2,
  Sparkles,
  Copy,
  Check,
  PanelLeftClose,
  PanelRightClose,
  Columns,
  GripVertical,
  Pencil,
  Play,
} from "lucide-react";
import type { BidProject, BidTask, BidAnalysisConfig, BidChatMessage, Project, TeamMember, Document, BidDocument, BidTaskDocument, BidSubmissionRequirement, BidClarification } from "@shared/schema";

type TaskCategory = "Administrative" | "Technical" | "Financial" | "General";
type ChatSection = "main" | "administrative" | "technical" | "financial";

interface Attachment {
  name: string;
  mimeType: string;
  data: string;
}

interface ChatMessage {
  id: string;
  role: "user" | "model";
  content: string;
  attachments?: Attachment[];
  isStreaming?: boolean;
  richContent?: RichContent[];
}

interface RichContent {
  type: "project_card" | "team_card" | "document_card";
  data: Project | TeamMember | Document;
}

const DEFAULT_ANALYSIS_CONFIGS: Omit<BidAnalysisConfig, "id" | "companyId" | "createdAt">[] = [
  { unitOfAnalysis: "Name of the bid", description: "The name of the tender as presented in the tender documents", format: "Country-Type of bid (RFP, EOI, etc)-Donor name - Name of the tender", isDefault: true, sortOrder: 0 },
  { unitOfAnalysis: "Number of lots", description: "Indicate the number of lots of the tender", format: 'A single number: "2"', isDefault: true, sortOrder: 1 },
  { unitOfAnalysis: "Country or region", description: "Indicate what country or region is this project delivered", format: 'example: "CL-Chile", "RW-Rwanda"', isDefault: true, sortOrder: 2 },
  { unitOfAnalysis: "Budget", description: "Budget available for the project if available", format: 'Number in the shown currency or "N/A" if not available', isDefault: true, sortOrder: 3 },
  { unitOfAnalysis: "Language of Delivery", description: "What language is the tender should be delivered", format: 'ISO "EN", "ES"', isDefault: true, sortOrder: 4 },
  { unitOfAnalysis: "Deadline", description: "Deadline for the delivery of the tender", format: "ISO date standard", isDefault: true, sortOrder: 5 },
  { unitOfAnalysis: "Name of the donor", description: "Name the donor or the origin of funds", format: "Name string", isDefault: true, sortOrder: 6 },
  { unitOfAnalysis: "General Summary", description: "Describe what the client's documents are requesting in decent terms", format: "Maximum 2 paragraphs that cover the request of the tender", isDefault: true, sortOrder: 7 },
  { unitOfAnalysis: "Project Timeline", description: "The timeline established by the client for the delivery of the project", format: "Table as expressed in documents", isDefault: true, sortOrder: 8 },
  { unitOfAnalysis: "Technical Requirements", description: "Detailed but consistent description of the technical requirements described in the documents. (very important)", format: "Express important aspects of the request that are important to understand in order to qualify the opportunity", isDefault: true, sortOrder: 9 },
  { unitOfAnalysis: "Company requirements", description: "Describe what type of requirements are listed for the bidding companies or consortiums", format: "A list of requirements as bullet points (experience, revenue, etc)", isDefault: true, sortOrder: 10 },
  { unitOfAnalysis: "Evaluation criteria", description: "The evaluation criteria expressed in the documents", format: "Table as expressed precisely in the documents analyzed", isDefault: true, sortOrder: 11 },
  { unitOfAnalysis: "Administrative documents", description: "What administrative documents you are required to present according to the bid documents", format: "Bullet point list", isDefault: true, sortOrder: 12 },
  { unitOfAnalysis: "Team requirements", description: "Description of the team requested as expressed in the documents", format: "Table", isDefault: true, sortOrder: 13 },
];

const WELCOME_MESSAGE: ChatMessage = {
  id: "welcome",
  role: "model",
  content: `**Welcome to Bid Assistant.**

I am here to guide you through the entire tender preparation process, leveraging your company's knowledge base from ekspert.ai.

Click **"Start preparing this tender"** to upload your tender documents and begin the analysis.`,
};

const INITIAL_MESSAGE = WELCOME_MESSAGE; // Backward compatibility

interface TaskDocumentLinkerProps {
  task: BidTask;
  documents: BidDocument[];
  onLink: (docId: number) => void;
  onUnlink: (linkId: number) => void;
}

function TaskDocumentLinker({ task, documents, onLink, onUnlink }: TaskDocumentLinkerProps) {
  const [open, setOpen] = useState(false);

  // Fetch documents linked to this task
  const { data: linkedDocs = [] } = useQuery<(BidTaskDocument & { document: BidDocument })[]>({
    queryKey: [`/api/bid-tasks/${task.id}/documents`],
  });

  // Filter out already-linked documents from available options
  const linkedDocIds = new Set(linkedDocs.map(l => l.bidDocumentId));
  const availableDocs = documents.filter(d => !linkedDocIds.has(d.id));

  if (linkedDocs.length > 0) {
    return (
      <div className="space-y-1">
        {linkedDocs.map((link) => (
          <Badge key={link.id} variant="secondary" className="flex items-center gap-1 w-fit text-[10px] group">
            <FileText className="h-3 w-3" />
            <span className="truncate max-w-20">{link.document?.name || 'Document'}</span>
            <Button
              variant="ghost"
              size="icon"
              className="h-4 w-4 p-0 opacity-0 group-hover:opacity-100 hover-elevate"
              onClick={(e) => {
                e.stopPropagation();
                onUnlink(link.id);
              }}
              data-testid={`button-unlink-doc-${link.id}`}
            >
              <X className="h-3 w-3" />
            </Button>
          </Badge>
        ))}
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="sm" className="h-6 text-[10px] text-muted-foreground" data-testid={`button-add-more-docs-${task.id}`}>
              <Plus className="h-3 w-3 mr-1" />
              Add more
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-64 p-2" align="start">
            <div className="space-y-1 max-h-48 overflow-auto">
              {availableDocs.length === 0 ? (
                <p className="text-xs text-muted-foreground p-2">No more documents available</p>
              ) : (
                availableDocs.map((doc) => (
                  <Button
                    key={doc.id}
                    variant="ghost"
                    size="sm"
                    className="w-full justify-start text-xs h-8"
                    onClick={() => {
                      onLink(doc.id);
                      setOpen(false);
                    }}
                    data-testid={`button-link-doc-${doc.id}-to-${task.id}`}
                  >
                    <FileText className="h-3 w-3 mr-2" />
                    <span className="truncate">{doc.name}</span>
                  </Button>
                ))
              )}
            </div>
          </PopoverContent>
        </Popover>
      </div>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="text-xs"
          data-testid={`button-link-doc-${task.id}`}
        >
          <FileText className="h-3 w-3 mr-1" />
          Link
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-2" align="start">
        <p className="text-xs font-medium mb-2">Link a document</p>
        <div className="space-y-1 max-h-48 overflow-auto">
          {documents.length === 0 ? (
            <p className="text-xs text-muted-foreground p-2">No documents available. Upload documents in the Documents tab first.</p>
          ) : (
            documents.map((doc) => (
              <Button
                key={doc.id}
                variant="ghost"
                size="sm"
                className="w-full justify-start text-xs h-8"
                onClick={() => {
                  onLink(doc.id);
                  setOpen(false);
                }}
                data-testid={`button-link-doc-${doc.id}-to-${task.id}`}
              >
                <FileText className="h-3 w-3 mr-2" />
                <span className="truncate">{doc.name}</span>
              </Button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default function BidAssistant() {
  const { toast } = useToast();
  const [activeProject, setActiveProject] = useState<BidProject | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [localConfigs, setLocalConfigs] = useState<Omit<BidAnalysisConfig, "id" | "companyId" | "createdAt">[]>(DEFAULT_ANALYSIS_CONFIGS);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [rightPanelTab, setRightPanelTab] = useState<"deliverables" | "requirements" | "clarifications" | "documents">("deliverables");
  const [panelLayout, setPanelLayout] = useState<"split" | "chat-full" | "pm-full">("split");
  const [splitRatio, setSplitRatio] = useState(50); // Percentage for left panel
  const [isDragging, setIsDragging] = useState(false);
  const [isEditingAssistantName, setIsEditingAssistantName] = useState(false);
  const [editingAssistantName, setEditingAssistantName] = useState("");
  const [chatSection, setChatSection] = useState<ChatSection>("main");
  const [sectionMessages, setSectionMessages] = useState<Record<ChatSection, ChatMessage[]>>({
    main: [INITIAL_MESSAGE],
    administrative: [],
    technical: [],
    financial: [],
  });
  const [sectionInitialized, setSectionInitialized] = useState<Record<ChatSection, boolean>>({
    main: true,
    administrative: false,
    technical: false,
    financial: false,
  });
  const [isEditingProjectName, setIsEditingProjectName] = useState(false);
  const [editingProjectName, setEditingProjectName] = useState("");
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const currentJobIdRef = useRef<string | null>(null);
  const pollCancelledRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const docUploadRef = useRef<HTMLInputElement>(null);
  const bulkUploadRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const copyToClipboard = async (content: string, messageId: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMessageId(messageId);
      toast({ title: "Copied", description: "Content copied to clipboard" });
      setTimeout(() => setCopiedMessageId(null), 2000);
    } catch (error) {
      toast({ title: "Error", description: "Failed to copy to clipboard", variant: "destructive" });
    }
  };

  // Fetch bid projects
  const { data: bidProjects, isLoading: loadingProjects } = useQuery<BidProject[]>({
    queryKey: ["/api/bid-projects"],
  });

  // Fetch tasks for active project
  const { data: tasks = [], isLoading: loadingTasks } = useQuery<BidTask[]>({
    queryKey: ["/api/bid-projects", activeProject?.id, "tasks"],
    enabled: !!activeProject,
  });

  // Fetch documents for active project
  const { data: bidDocuments = [], isLoading: loadingDocs } = useQuery<BidDocument[]>({
    queryKey: ["/api/bid-projects", activeProject?.id, "documents"],
    enabled: !!activeProject,
  });

  // Fetch submission requirements for active project
  const { data: submissionRequirements = [] } = useQuery<BidSubmissionRequirement[]>({
    queryKey: ["/api/bid-projects", activeProject?.id, "submission-requirements"],
    enabled: !!activeProject,
  });

  // Fetch clarifications for active project
  const { data: clarifications = [] } = useQuery<BidClarification[]>({
    queryKey: ["/api/bid-projects", activeProject?.id, "clarifications"],
    enabled: !!activeProject,
  });

  // Fetch completion status for active project
  interface CompletionStatus {
    totalTasks: number;
    tasksWithDocs: number;
    tasksCompleted: number;
    progress: number;
    isComplete: boolean;
  }
  const { data: completionStatus } = useQuery<CompletionStatus>({
    queryKey: ["/api/bid-projects", activeProject?.id, "completion-status"],
    enabled: !!activeProject && (activeProject.phase === 'preparation' || activeProject.phase === 'completion'),
    refetchInterval: 5000, // Refetch every 5 seconds to keep progress updated
  });

  // Fetch chat messages for active project (filtered by section)
  const { data: savedMessages = [] } = useQuery<BidChatMessage[]>({
    queryKey: ["/api/bid-projects", activeProject?.id, "messages", chatSection],
    queryFn: async () => {
      const res = await fetch(`/api/bid-projects/${activeProject?.id}/messages?section=${chatSection}`);
      if (!res.ok) throw new Error("Failed to fetch messages");
      return res.json();
    },
    enabled: !!activeProject,
  });

  // Check section initialization status on project load
  useEffect(() => {
    const checkSectionInitialization = async () => {
      if (!activeProject) return;
      
      const sections: ChatSection[] = ["administrative", "technical", "financial"];
      const newInitialized: Record<ChatSection, boolean> = { 
        main: true, 
        administrative: false, 
        technical: false, 
        financial: false 
      };
      
      for (const section of sections) {
        try {
          const res = await fetch(`/api/bid-projects/${activeProject.id}/messages?section=${section}`);
          if (res.ok) {
            const messages = await res.json();
            newInitialized[section] = messages.length > 0;
          }
        } catch (error) {
          console.error(`Error checking section ${section}:`, error);
        }
      }
      
      setSectionInitialized(newInitialized);
    };
    
    checkSectionInitialization();
  }, [activeProject?.id]);

  // Load messages when project is selected or saved messages change
  useEffect(() => {
    if (savedMessages.length > 0) {
      const loadedMessages: ChatMessage[] = savedMessages.map((msg) => ({
        id: msg.id.toString(),
        role: msg.role as "user" | "model",
        content: msg.content,
        attachments: msg.attachments as Attachment[] | undefined,
      }));
      // For main section, include initial message; for section chats, just show saved messages
      const newMessages = chatSection === "main" ? [INITIAL_MESSAGE, ...loadedMessages] : loadedMessages;
      setMessages(newMessages);
      // Update section messages state
      setSectionMessages(prev => ({
        ...prev,
        [chatSection]: newMessages,
      }));
      // Mark section as initialized if it has messages
      if (chatSection !== "main" && loadedMessages.length > 0) {
        setSectionInitialized(prev => ({ ...prev, [chatSection]: true }));
      }
    } else if (activeProject) {
      const emptyMessages = chatSection === "main" ? [INITIAL_MESSAGE] : [];
      setMessages(emptyMessages);
      setSectionMessages(prev => ({
        ...prev,
        [chatSection]: emptyMessages,
      }));
    }
  }, [savedMessages, activeProject?.id, chatSection]);

  // Sync current messages back to sectionMessages whenever they change (preserves content when switching tabs)
  useEffect(() => {
    if (activeProject && messages.length > 0) {
      setSectionMessages(prev => {
        // Only update if different to avoid infinite loops
        const current = prev[chatSection];
        if (JSON.stringify(current) !== JSON.stringify(messages)) {
          return { ...prev, [chatSection]: messages };
        }
        return prev;
      });
    }
  }, [messages, chatSection, activeProject]);

  // When switching sections, load messages from sectionMessages state first (instant)
  const handleSectionChange = (section: ChatSection) => {
    // Save current messages to sectionMessages before switching
    setSectionMessages(prev => ({
      ...prev,
      [chatSection]: messages,
    }));
    // Load cached messages for new section
    const cachedMessages = sectionMessages[section];
    if (cachedMessages.length > 0) {
      setMessages(cachedMessages);
    } else if (section === "main") {
      setMessages([INITIAL_MESSAGE]);
    } else {
      setMessages([]);
    }
    setChatSection(section);
  };

  // Reset editing state when project changes to prevent stale data
  useEffect(() => {
    setIsEditingAssistantName(false);
    setEditingAssistantName("");
  }, [activeProject?.id]);

  // Create new project mutation
  const createProjectMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/bid-projects", { name: "New Tender Project" });
      return res.json();
    },
    onSuccess: (newProject: BidProject) => {
      console.log("Project created successfully:", newProject);
      queryClient.invalidateQueries({ queryKey: ["/api/bid-projects"] });
      setActiveProject(newProject);
      setMessages([INITIAL_MESSAGE]);
      toast({ title: "Project created", description: "New tender project started" });
    },
    onError: (error) => {
      console.error("Failed to create project:", error);
      toast({ title: "Error", description: "Failed to create project. Please try again.", variant: "destructive" });
    },
  });

  // Update project mutation (for assistant name)
  const updateProjectMutation = useMutation({
    mutationFn: async ({ projectId, updates }: { projectId: number; updates: Partial<BidProject> }) => {
      const res = await apiRequest("PATCH", `/api/bid-projects/${projectId}`, updates);
      return res.json();
    },
    onSuccess: (updatedProject: BidProject) => {
      queryClient.invalidateQueries({ queryKey: ["/api/bid-projects"] });
      setActiveProject(updatedProject);
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update project", variant: "destructive" });
    },
  });

  // Delete project mutation
  const deleteProjectMutation = useMutation({
    mutationFn: async (projectId: number) => {
      await apiRequest("DELETE", `/api/bid-projects/${projectId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/bid-projects"] });
      toast({ title: "Project deleted", description: "The project has been removed" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to delete project", variant: "destructive" });
    },
  });

  // Update task mutation
  const updateTaskMutation = useMutation({
    mutationFn: async ({ taskId, updates }: { taskId: number; updates: Partial<BidTask> }) => {
      const res = await apiRequest("PATCH", `/api/bid-tasks/${taskId}`, updates);
      return res.json();
    },
    onSuccess: () => {
      if (activeProject) {
        queryClient.invalidateQueries({ queryKey: ["/api/bid-projects", activeProject.id, "tasks"] });
      }
    },
  });

  // Add task mutation
  const addTaskMutation = useMutation({
    mutationFn: async (task: { task: string; description: string; category: TaskCategory }) => {
      if (!activeProject) throw new Error("No active project");
      const res = await apiRequest("POST", "/api/bid-tasks", {
        bidProjectId: activeProject.id,
        ...task,
      });
      return res.json();
    },
    onSuccess: () => {
      if (activeProject) {
        queryClient.invalidateQueries({ queryKey: ["/api/bid-projects", activeProject.id, "tasks"] });
      }
    },
  });

  // Upload document mutation
  const uploadDocumentMutation = useMutation({
    mutationFn: async (doc: { name: string; mimeType: string; category: string; inlineData: string; size: number }) => {
      if (!activeProject) throw new Error("No active project");
      const res = await apiRequest("POST", `/api/bid-projects/${activeProject.id}/documents`, doc);
      return res.json();
    },
    onSuccess: (data) => {
      if (activeProject) {
        queryClient.invalidateQueries({ queryKey: ["/api/bid-projects", activeProject.id, "documents"] });
        if (data.duplicate) {
          toast({ title: "Duplicate document", description: "This document already exists in your project" });
        } else {
          toast({ title: "Document uploaded", description: `${data.name} has been added` });
        }
      }
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to upload document", variant: "destructive" });
    },
  });

  // Delete document mutation
  const deleteDocumentMutation = useMutation({
    mutationFn: async (docId: number) => {
      await apiRequest("DELETE", `/api/bid-documents/${docId}`);
    },
    onSuccess: () => {
      if (activeProject) {
        queryClient.invalidateQueries({ queryKey: ["/api/bid-projects", activeProject.id, "documents"] });
        toast({ title: "Deleted", description: "Document removed from project" });
      }
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to delete document", variant: "destructive" });
    },
  });

  // Update document category mutation
  const updateDocumentMutation = useMutation({
    mutationFn: async ({ docId, updates }: { docId: number; updates: Partial<BidDocument> }) => {
      const res = await apiRequest("PATCH", `/api/bid-documents/${docId}`, updates);
      return res.json();
    },
    onSuccess: () => {
      if (activeProject) {
        queryClient.invalidateQueries({ queryKey: ["/api/bid-projects", activeProject.id, "documents"] });
      }
    },
  });

  // Link document to task mutation
  const linkDocumentMutation = useMutation({
    mutationFn: async ({ bidTaskId, bidDocumentId }: { bidTaskId: number; bidDocumentId: number }) => {
      const res = await apiRequest("POST", "/api/bid-task-documents", { bidTaskId, bidDocumentId, relationType: "source" });
      return { taskId: bidTaskId, link: await res.json() };
    },
    onSuccess: ({ taskId }) => {
      // Invalidate the specific task's documents query
      queryClient.invalidateQueries({ queryKey: [`/api/bid-tasks/${taskId}/documents`] });
      toast({ title: "Linked", description: "Document linked to task" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to link document", variant: "destructive" });
    },
  });

  // Unlink document from task mutation - needs taskId to invalidate correct query
  const unlinkDocumentMutation = useMutation({
    mutationFn: async ({ linkId, taskId }: { linkId: number; taskId: number }) => {
      await apiRequest("DELETE", `/api/bid-task-documents/${linkId}`);
      return { taskId };
    },
    onSuccess: ({ taskId }) => {
      queryClient.invalidateQueries({ queryKey: [`/api/bid-tasks/${taskId}/documents`] });
      toast({ title: "Unlinked", description: "Document unlinked from task" });
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to unlink document", variant: "destructive" });
    },
  });

  // Update clarification status mutation
  const updateClarificationMutation = useMutation({
    mutationFn: async ({ id, updates }: { id: number; updates: Partial<BidClarification> }) => {
      const res = await apiRequest("PATCH", `/api/bid-clarifications/${id}`, updates);
      return res.json();
    },
    onSuccess: () => {
      if (activeProject) {
        queryClient.invalidateQueries({ queryKey: ["/api/bid-projects", activeProject.id, "clarifications"] });
      }
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to update clarification", variant: "destructive" });
    },
  });

  // Delete clarification mutation
  const deleteClarificationMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/bid-clarifications/${id}`);
    },
    onSuccess: () => {
      if (activeProject) {
        queryClient.invalidateQueries({ queryKey: ["/api/bid-projects", activeProject.id, "clarifications"] });
        toast({ title: "Deleted", description: "Clarification removed" });
      }
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to delete clarification", variant: "destructive" });
    },
  });

  // Delete submission requirement mutation
  const deleteRequirementMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/bid-submission-requirements/${id}`);
    },
    onSuccess: () => {
      if (activeProject) {
        queryClient.invalidateQueries({ queryKey: ["/api/bid-projects", activeProject.id, "submission-requirements"] });
        toast({ title: "Deleted", description: "Requirement removed" });
      }
    },
    onError: () => {
      toast({ title: "Error", description: "Failed to delete requirement", variant: "destructive" });
    },
  });

  // Auto scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming]);

  // Cycle through panel layouts
  const cyclePanelLayout = () => {
    setPanelLayout((current) => {
      if (current === "split") return "pm-full";
      if (current === "pm-full") return "chat-full";
      return "split";
    });
  };

  // Get panel layout classes and icons
  const getPanelConfig = () => {
    switch (panelLayout) {
      case "chat-full":
        return {
          chatClass: "flex-1",
          pmClass: "hidden",
          icon: PanelRightClose,
          tooltip: "Show project management",
        };
      case "pm-full":
        return {
          chatClass: "hidden",
          pmClass: "flex-1",
          icon: PanelLeftClose,
          tooltip: "Show chat",
        };
      default: // split
        return {
          chatClass: "w-1/2",
          pmClass: "w-1/2",
          icon: Columns,
          tooltip: "Expand project management",
        };
    }
  };

  const panelConfig = getPanelConfig();

  // Drag handlers for resizable split
  const handleDragStart = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging || !containerRef.current) return;
      const container = containerRef.current;
      const rect = container.getBoundingClientRect();
      const newRatio = ((e.clientX - rect.left) / rect.width) * 100;
      // Clamp between 25% and 75%
      setSplitRatio(Math.min(75, Math.max(25, newRatio)));
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    if (isDragging) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
    }

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDragging]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const newAttachments: Attachment[] = [];
      for (let i = 0; i < e.target.files.length; i++) {
        const file = e.target.files[i];
        const reader = new FileReader();
        reader.readAsDataURL(file);
        await new Promise<void>((resolve) => {
          reader.onload = () => {
            const base64 = (reader.result as string).split(",")[1];
            newAttachments.push({
              name: file.name,
              mimeType: file.type,
              data: base64,
            });
            resolve();
          };
        });
      }
      setAttachments((prev) => [...prev, ...newAttachments]);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSend = async () => {
    if (!input.trim() && attachments.length === 0) return;
    if (!activeProject) {
      toast({ title: "No project selected", description: "Please create or select a project first", variant: "destructive" });
      return;
    }

    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      role: "user",
      content: input || (attachments.length > 0 ? `[Attached ${attachments.length} document(s)]` : ""),
      attachments: attachments.length > 0 ? attachments : undefined,
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setAttachments([]);
    setIsStreaming(true);

    const modelMsgId = (Date.now() + 1).toString();
    setMessages((prev) => [
      ...prev,
      { id: modelMsgId, role: "model", content: "", isStreaming: true },
    ]);

    try {
      const response = await fetch("/api/bid-assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bidProjectId: activeProject.id,
          message: userMessage.content,
          attachments: userMessage.attachments,
          analysisConfigs: localConfigs,
          sectionType: chatSection,
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to get response");
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (reader) {
        let accumulatedContent = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          accumulatedContent += chunk;

          setMessages((prev) =>
            prev.map((m) =>
              m.id === modelMsgId ? { ...m, content: accumulatedContent } : m
            )
          );
        }
      }

      // Refresh all project data in case AI updated them or attachments were saved
      queryClient.invalidateQueries({ queryKey: ["/api/bid-projects", activeProject.id, "tasks"] });
      queryClient.invalidateQueries({ queryKey: ["/api/bid-projects", activeProject.id, "documents"] });
      queryClient.invalidateQueries({ queryKey: ["/api/bid-projects", activeProject.id, "submission-requirements"] });
      queryClient.invalidateQueries({ queryKey: ["/api/bid-projects", activeProject.id, "clarifications"] });

    } catch (error) {
      console.error("Chat error:", error);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === modelMsgId
            ? { ...m, content: "I encountered an error processing your request. Please try again.", isStreaming: false }
            : m
        )
      );
    } finally {
      setIsStreaming(false);
      setMessages((prev) =>
        prev.map((m) => (m.id === modelMsgId ? { ...m, isStreaming: false } : m))
      );
    }
  };

  const handleAddTask = (category: TaskCategory) => {
    addTaskMutation.mutate({
      task: "",
      description: "",
      category,
    });
  };

  // Handle "Prepare Documents" - initialize section chats with task lists
  const handlePrepareDocuments = async () => {
    if (!activeProject) return;

    // Check if any section is already initialized - prevent duplicates
    if (sectionInitialized.administrative || sectionInitialized.technical || sectionInitialized.financial) {
      toast({
        title: "Already initialized",
        description: "Section chats have already been prepared. Switch tabs to continue working.",
      });
      return;
    }

    const sections: { section: ChatSection; category: TaskCategory }[] = [
      { section: "administrative", category: "Administrative" },
      { section: "technical", category: "Technical" },
      { section: "financial", category: "Financial" },
    ];

    for (const { section, category } of sections) {
      const sectionTasks = groupedTasks[category] || [];
      if (sectionTasks.length === 0) continue;

      // Create initial message with bullet-point list of tasks
      const taskList = sectionTasks.map(t => `- ${t.task}${t.description ? `: ${t.description}` : ""}`).join("\n");
      const initialContent = `**${category} Section Tasks**

Here are the ${category.toLowerCase()} documents you need to prepare for this tender:

${taskList}

---

**Document Types Guide:**
1. **Company Documents** - Upload only (tax certificates, legal documents, etc.)
2. **Forms** - I can help you fill these using your company knowledge
3. **Blank Documents** - I can help develop these from scratch (letters, proposals, etc.)

How would you like to start? You can:
- Ask me to help with a specific document
- Upload a document for analysis
- Request a draft for any blank document`;

      // Save the initial message for this section
      try {
        await apiRequest("POST", "/api/bid-assistant/init-section", {
          bidProjectId: activeProject.id,
          sectionType: section,
          content: initialContent,
        });
      } catch (error) {
        console.error(`Error initializing ${section} section:`, error);
      }
    }

    // Mark sections as initialized
    setSectionInitialized({
      main: true,
      administrative: true,
      technical: true,
      financial: true,
    });

    // Invalidate messages cache for all sections
    queryClient.invalidateQueries({ queryKey: ["/api/bid-projects", activeProject.id, "messages"] });

    toast({
      title: "Document preparation started",
      description: "Section chats have been initialized with your task lists. Switch between tabs to work on each section.",
    });

    // Update project phase to preparation and mark sections as initialized
    try {
      await apiRequest("PATCH", `/api/bid-projects/${activeProject.id}`, {
        phase: "preparation",
        sectionsInitialized: true,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/bid-projects"] });
      if (activeProject) {
        setActiveProject({ ...activeProject, phase: "preparation", sectionsInitialized: true });
      }
    } catch (error) {
      console.error("Error updating project phase:", error);
    }
  };

  // Stop the current analysis
  const handleStopAnalysis = async () => {
    // Stop polling
    pollCancelledRef.current = true;
    
    // Cancel the job on the server if we have a job ID
    if (currentJobIdRef.current) {
      try {
        await fetch(`/api/bulk-analyze-jobs/${currentJobIdRef.current}/cancel`, {
          method: "POST",
        });
      } catch (e) {
        console.error("Failed to cancel job:", e);
      }
      currentJobIdRef.current = null;
    }
    
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsAnalyzing(false);
    setMessages(prev =>
      prev.map(m => m.isStreaming ? { ...m, content: "Analysis stopped by user.", isStreaming: false } : m)
    );
    toast({
      title: "Analysis stopped",
      description: "The tender analysis was cancelled.",
    });
  };

  // Handle bulk upload of tender documents (async job pattern with polling)
  const handleBulkUpload = async (files: FileList) => {
    if (!activeProject || files.length === 0) return;

    // Reset polling cancellation flag
    pollCancelledRef.current = false;
    currentJobIdRef.current = null;
    abortControllerRef.current = new AbortController();

    setIsAnalyzing(true);
    setIsUploadDialogOpen(false);

    // Add a user message indicating upload
    const fileNames = Array.from(files).map(f => f.name).join(", ");
    const userMsg: ChatMessage = {
      id: `user-upload-${Date.now()}`,
      role: "user",
      content: `Uploading tender documents: ${fileNames}`,
    };
    setMessages(prev => [...prev, userMsg]);

    // Prepare attachments
    const attachmentPromises = Array.from(files).map(async (file) => {
      return new Promise<Attachment>((resolve) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => {
          const base64 = (reader.result as string).split(",")[1];
          resolve({
            name: file.name,
            mimeType: file.type,
            data: base64,
          });
        };
      });
    });

    const fileAttachments = await Promise.all(attachmentPromises);

    // Add a streaming model response
    const modelMsgId = `model-analysis-${Date.now()}`;
    setMessages(prev => [...prev, {
      id: modelMsgId,
      role: "model",
      content: "Starting analysis...",
      isStreaming: true,
    }]);

    try {
      // Step 1: Start overview extraction - returns immediately with job ID
      const response = await fetch(`/api/bid-projects/${activeProject.id}/overview`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          attachments: fileAttachments,
          analysisConfigs: localConfigs,
        }),
      });

      const startResult = await response.json();
      
      if (!response.ok) {
        throw new Error(startResult.error || "Failed to start overview extraction");
      }
      
      currentJobIdRef.current = startResult.jobId;
      console.log(`[BulkUpload] Started overview job ${currentJobIdRef.current}`);
      
      // Update message to show progress
      setMessages(prev =>
        prev.map(m => m.id === modelMsgId ? { ...m, content: "Extracting tender overview..." } : m)
      );

      // Poll for job status
      const pollInterval = 2000; // Poll every 2 seconds
      const maxPolls = 300; // Max 10 minutes (300 * 2s)
      let pollCount = 0;
      
      while (pollCount < maxPolls && !pollCancelledRef.current) {
        await new Promise(resolve => setTimeout(resolve, pollInterval));
        pollCount++;
        
        // Check if user cancelled
        if (pollCancelledRef.current) {
          console.log(`[BulkUpload] Polling cancelled by user`);
          break;
        }
        
        try {
          const statusResponse = await fetch(`/api/bulk-analyze-jobs/${currentJobIdRef.current}`);
          const status = await statusResponse.json();
          
          if (!statusResponse.ok) {
            console.error(`[BulkUpload] Status check failed:`, status);
            continue; // Keep polling even if one check fails
          }
          
          // Update progress message
          setMessages(prev =>
            prev.map(m => m.id === modelMsgId ? { ...m, content: `**Status:** ${status.progress || 'Processing...'}` } : m)
          );
          
          if (status.status === 'completed') {
            // Overview extraction completed - show results and prompt for next step
            const result = status.result;
            const extractedAnalysis = result?.extractedAnalysis || {};
            
            // Build overview section
            let overviewContent = '';
            const customFields = Object.entries(extractedAnalysis);
            if (customFields.length > 0) {
              overviewContent = customFields.map(([key, value]) => `- **${key}:** ${value}`).join('\n');
            } else {
              overviewContent = 'No specific fields were extracted. Try uploading documents with clearer information.';
            }
            
            const overviewMessage = `## Tender Overview

I've extracted the following information from **${fileAttachments.length}** document(s):

${overviewContent}

Please review the information above. When ready, click **"Start preparing this tender"** below to extract detailed tasks, requirements, and clarifications.`;

            setMessages(prev =>
              prev.map(m => m.id === modelMsgId ? { ...m, content: overviewMessage, isStreaming: false } : m)
            );

            // Update project to analysis phase with overview completed
            setActiveProject({ ...activeProject, phase: "analysis", overviewStatus: "completed" });

            // Refresh all data
            queryClient.invalidateQueries({ queryKey: ["/api/bid-projects"] });
            queryClient.invalidateQueries({ queryKey: ["/api/bid-projects", activeProject.id, "documents"] });
            queryClient.invalidateQueries({ queryKey: ["/api/bid-projects", activeProject.id, "messages"] });

            toast({
              title: "Overview extracted",
              description: "Review the tender information and click 'Start preparing' when ready.",
            });
            
            setIsAnalyzing(false);
            abortControllerRef.current = null;
            currentJobIdRef.current = null;
            return; // Exit polling loop
          }
          
          if (status.status === 'failed') {
            throw new Error(status.error || 'Analysis failed');
          }
          
          if (status.status === 'cancelled') {
            setMessages(prev =>
              prev.map(m => m.id === modelMsgId ? { ...m, content: "Analysis was cancelled.", isStreaming: false } : m)
            );
            setIsAnalyzing(false);
            abortControllerRef.current = null;
            currentJobIdRef.current = null;
            return;
          }
          
        } catch (pollError) {
          console.error(`[BulkUpload] Poll error:`, pollError);
          // Continue polling unless it's a fatal error
        }
      }
      
      // If we exited the loop without completing, show timeout message
      if (!pollCancelledRef.current && pollCount >= maxPolls) {
        throw new Error("Analysis timed out. Please try again.");
      }

    } catch (error) {
      console.error("Bulk upload error:", error);
      setMessages(prev =>
        prev.map(m => m.id === modelMsgId ? { 
          ...m, 
          content: `I encountered an error analyzing the documents: ${error instanceof Error ? error.message : 'Unknown error'}. Please try again.`, 
          isStreaming: false 
        } : m)
      );
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to analyze tender documents.",
        variant: "destructive",
      });
    } finally {
      abortControllerRef.current = null;
      currentJobIdRef.current = null;
      setIsAnalyzing(false);
      setMessages(prev =>
        prev.map(m => m.id === modelMsgId ? { ...m, isStreaming: false } : m)
      );
    }
  };

  // Handle Step 2: Start full preparation (extract tasks, submissions, clarifications)
  const handleStartPreparation = async () => {
    if (!activeProject) return;

    // Reset polling cancellation flag
    pollCancelledRef.current = false;
    currentJobIdRef.current = null;
    abortControllerRef.current = new AbortController();

    setIsAnalyzing(true);

    // Add a streaming model response
    const modelMsgId = `model-preparation-${Date.now()}`;
    setMessages(prev => [...prev, {
      id: modelMsgId,
      role: "model",
      content: "Starting full tender preparation...",
      isStreaming: true,
    }]);

    try {
      // Start preparation job
      const response = await fetch(`/api/bid-projects/${activeProject.id}/start-preparation`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      const startResult = await response.json();
      
      if (!response.ok) {
        throw new Error(startResult.error || "Failed to start preparation");
      }
      
      currentJobIdRef.current = startResult.jobId;
      console.log(`[Preparation] Started job ${currentJobIdRef.current}`);
      
      setMessages(prev =>
        prev.map(m => m.id === modelMsgId ? { ...m, content: "Extracting tasks, requirements, and clarifications..." } : m)
      );

      // Poll for job status
      const pollInterval = 2000;
      const maxPolls = 300;
      let pollCount = 0;
      
      while (pollCount < maxPolls && !pollCancelledRef.current) {
        await new Promise(resolve => setTimeout(resolve, pollInterval));
        pollCount++;
        
        if (pollCancelledRef.current) break;
        
        try {
          const statusResponse = await fetch(`/api/bulk-analyze-jobs/${currentJobIdRef.current}`);
          const status = await statusResponse.json();
          
          if (!statusResponse.ok) continue;
          
          setMessages(prev =>
            prev.map(m => m.id === modelMsgId ? { ...m, content: `**Status:** ${status.progress || 'Processing...'}` } : m)
          );
          
          if (status.status === 'completed') {
            const result = status.result;
            const deliverables = result?.deliverables ?? 0;
            const submissionReqs = result?.submissionRequirements ?? 0;
            const clarifications = result?.clarifications ?? 0;
            
            const prepMessage = `## Tender Preparation Complete

I've analyzed the tender documents and extracted:

- **${deliverables}** Tasks/Deliverables
- **${submissionReqs}** Submission Requirements
- **${clarifications}** Clarifications

Please review the extracted information in the tabs on the right. You can edit or add items as needed.

When ready, click **PREPARE BID** to start working on each section.`;

            setMessages(prev =>
              prev.map(m => m.id === modelMsgId ? { ...m, content: prepMessage, isStreaming: false } : m)
            );

            setActiveProject({ ...activeProject, phase: "review", preparationStatus: "completed" });

            // Refresh all data
            queryClient.invalidateQueries({ queryKey: ["/api/bid-projects"] });
            queryClient.invalidateQueries({ queryKey: ["/api/bid-projects", activeProject.id, "tasks"] });
            queryClient.invalidateQueries({ queryKey: ["/api/bid-projects", activeProject.id, "documents"] });
            queryClient.invalidateQueries({ queryKey: ["/api/bid-projects", activeProject.id, "submission-requirements"] });
            queryClient.invalidateQueries({ queryKey: ["/api/bid-projects", activeProject.id, "clarifications"] });
            queryClient.invalidateQueries({ queryKey: ["/api/bid-projects", activeProject.id, "messages"] });

            toast({
              title: "Preparation complete",
              description: "Review the extracted items and click 'PREPARE BID' when ready.",
            });
            
            setIsAnalyzing(false);
            abortControllerRef.current = null;
            currentJobIdRef.current = null;
            return;
          }
          
          if (status.status === 'failed') {
            throw new Error(status.error || 'Preparation failed');
          }
          
          if (status.status === 'cancelled') {
            setMessages(prev =>
              prev.map(m => m.id === modelMsgId ? { ...m, content: "Preparation was cancelled.", isStreaming: false } : m)
            );
            setIsAnalyzing(false);
            abortControllerRef.current = null;
            currentJobIdRef.current = null;
            return;
          }
          
        } catch (pollError) {
          console.error(`[Preparation] Poll error:`, pollError);
        }
      }
      
      if (!pollCancelledRef.current && pollCount >= maxPolls) {
        throw new Error("Preparation timed out. Please try again.");
      }

    } catch (error) {
      console.error("Preparation error:", error);
      setMessages(prev =>
        prev.map(m => m.id === modelMsgId ? { 
          ...m, 
          content: `I encountered an error: ${error instanceof Error ? error.message : 'Unknown error'}. Please try again.`, 
          isStreaming: false 
        } : m)
      );
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to prepare tender.",
        variant: "destructive",
      });
    } finally {
      abortControllerRef.current = null;
      currentJobIdRef.current = null;
      setIsAnalyzing(false);
      setMessages(prev =>
        prev.map(m => m.id === modelMsgId ? { ...m, isStreaming: false } : m)
      );
    }
  };

  const handleFileUpload = (taskId: number) => {
    toast({ title: "Coming soon", description: "Document upload for tasks will be available soon" });
  };

  // Handle document upload to DMS
  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>, category: string) => {
    if (e.target.files) {
      for (let i = 0; i < e.target.files.length; i++) {
        const file = e.target.files[i];
        const reader = new FileReader();
        reader.readAsDataURL(file);
        await new Promise<void>((resolve) => {
          reader.onload = () => {
            const base64 = (reader.result as string).split(",")[1];
            uploadDocumentMutation.mutate({
              name: file.name,
              mimeType: file.type,
              category,
              inlineData: base64,
              size: file.size,
            });
            resolve();
          };
        });
      }
    }
    if (docUploadRef.current) {
      docUploadRef.current.value = "";
    }
  };

  // Group documents by category
  const documentCategories = ["tender", "submission", "evidence"] as const;
  type DocumentCategory = typeof documentCategories[number];
  
  const groupedDocuments = bidDocuments.reduce(
    (acc, doc) => {
      const category = (doc.category as DocumentCategory) || "tender";
      if (!acc[category]) acc[category] = [];
      acc[category].push(doc);
      return acc;
    },
    {} as Record<DocumentCategory, BidDocument[]>
  );

  const documentCategoryLabels: Record<DocumentCategory, { label: string; icon: typeof FileText; description: string }> = {
    tender: { label: "Tender Documents", icon: FileText, description: "ToR, RFP, forms, and requirements received from the client" },
    submission: { label: "Our Submissions", icon: Upload, description: "Technical and financial proposals we submit" },
    evidence: { label: "Supporting Evidence", icon: FolderOpen, description: "CVs, certificates, reference letters, and past project docs" },
  };

  const groupedTasks = tasks.reduce(
    (acc, task) => {
      const category = (task.category as TaskCategory) || "General";
      if (!acc[category]) acc[category] = [];
      acc[category].push(task);
      return acc;
    },
    {} as Record<TaskCategory, BidTask[]>
  );

  const categories: TaskCategory[] = ["Administrative", "Technical", "Financial"];

  // Landing page when no project is active
  if (!activeProject) {
    return (
      <div className="h-full flex items-center justify-center bg-gradient-to-br from-background to-muted/30 p-8">
        <Card className="max-w-lg w-full">
          <CardHeader className="text-center">
            <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <LayoutDashboard className="h-10 w-10 text-primary" />
            </div>
            <CardTitle className="text-2xl">Bid Assistant</CardTitle>
            <CardDescription className="text-base">
              Automate your tender process. From analysis to proposal generation, powered by Gemini AI and your ekspert.ai knowledge base.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button
              onClick={() => createProjectMutation.mutate()}
              disabled={createProjectMutation.isPending}
              className="w-full"
              size="lg"
              data-testid="button-create-project"
            >
              {createProjectMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Plus className="h-4 w-4 mr-2" />
              )}
              Create New Project
            </Button>

            {loadingProjects ? (
              <div className="space-y-2">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : bidProjects && bidProjects.length > 0 ? (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground text-center">Or continue with an existing project:</p>
                <ScrollArea className="h-48">
                  <div className="space-y-2">
                    {bidProjects.map((project) => (
                      <div key={project.id} className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          className="flex-1 justify-start"
                          onClick={() => setActiveProject(project)}
                          data-testid={`button-project-${project.id}`}
                        >
                          <Briefcase className="h-4 w-4 mr-2" />
                          {project.name}
                          <Badge variant="secondary" className="ml-auto">
                            {project.phase}
                          </Badge>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteProjectMutation.mutate(project.id);
                          }}
                          disabled={deleteProjectMutation.isPending}
                          data-testid={`button-delete-project-${project.id}`}
                        >
                          <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <header className="h-14 border-b flex items-center justify-between px-4 bg-background shrink-0">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setActiveProject(null)}
            data-testid="button-back"
          >
            <ChevronRight className="h-4 w-4 rotate-180" />
          </Button>
          <div className="flex items-center gap-2">
            <div className="bg-primary text-primary-foreground p-1.5 rounded-md">
              <LayoutDashboard className="h-4 w-4" />
            </div>
            {isEditingProjectName ? (
              <Input
                value={editingProjectName}
                onChange={(e) => setEditingProjectName(e.target.value)}
                onBlur={() => {
                  const newName = editingProjectName.trim() || "New Tender Project";
                  if (activeProject && newName !== activeProject.name) {
                    updateProjectMutation.mutate({
                      projectId: activeProject.id,
                      updates: { name: newName },
                    });
                  }
                  setIsEditingProjectName(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    const newName = editingProjectName.trim() || "New Tender Project";
                    if (activeProject && newName !== activeProject.name) {
                      updateProjectMutation.mutate({
                        projectId: activeProject.id,
                        updates: { name: newName },
                      });
                    }
                    setIsEditingProjectName(false);
                  } else if (e.key === "Escape") {
                    setIsEditingProjectName(false);
                  }
                }}
                className="h-8 w-64 font-semibold"
                autoFocus
                data-testid="input-project-name"
              />
            ) : (
              <span
                className="font-semibold cursor-pointer hover:text-primary transition-colors"
                onClick={() => {
                  setEditingProjectName(activeProject.name);
                  setIsEditingProjectName(true);
                }}
                title="Click to rename"
                data-testid="text-project-name"
              >
                {activeProject.name}
              </span>
            )}
            <Badge variant="secondary">{activeProject.phase}</Badge>
            {/* Completion Progress Indicator */}
            {completionStatus && (activeProject.phase === 'preparation' || activeProject.phase === 'completion') && (
              <div className="flex items-center gap-2 ml-2">
                <Progress value={completionStatus.progress} className="w-24 h-2" />
                <span className="text-xs text-muted-foreground">
                  {completionStatus.tasksWithDocs}/{completionStatus.totalTasks} tasks with docs
                </span>
                {completionStatus.isComplete && (
                  <Badge variant="default" className="bg-green-600 text-white">
                    <CheckCircle2 className="h-3 w-3 mr-1" />
                    Ready to Submit
                  </Badge>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsConfigOpen(true)}
            data-testid="button-config"
          >
            <Settings className="h-4 w-4 mr-2" />
            Analysis Config
          </Button>
        </div>
      </header>

      {/* Main content */}
      <div ref={containerRef} className={`flex-1 flex overflow-hidden relative ${isDragging ? "select-none" : ""}`}>
        {/* Left: Chat Interface */}
        <div 
          className={`${panelLayout === "split" ? "" : panelConfig.chatClass} flex flex-col transition-all duration-300`}
          style={panelLayout === "split" ? { width: `${splitRatio}%` } : undefined}
        >
          {/* Chat header */}
          <div className="p-4 border-b flex items-center gap-3">
            {/* Toggle button - only visible in chat-full mode */}
            {panelLayout === "chat-full" && (
              <Button
                variant="outline"
                size="icon"
                onClick={cyclePanelLayout}
                className="shrink-0"
                title="Show split view"
                data-testid="button-panel-toggle-chat"
              >
                <Columns className="h-4 w-4" />
              </Button>
            )}
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
              <Bot className="h-5 w-5" />
            </div>
            <div className="flex-1">
              {isEditingAssistantName ? (
                <Input
                  value={editingAssistantName}
                  onChange={(e) => setEditingAssistantName(e.target.value)}
                  onBlur={() => {
                    const newName = editingAssistantName.trim() || "Bid Assistant";
                    if (activeProject && newName !== activeProject.assistantName) {
                      updateProjectMutation.mutate({
                        projectId: activeProject.id,
                        updates: { assistantName: newName },
                      });
                    }
                    setIsEditingAssistantName(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const newName = editingAssistantName.trim() || "Bid Assistant";
                      if (activeProject && newName !== activeProject.assistantName) {
                        updateProjectMutation.mutate({
                          projectId: activeProject.id,
                          updates: { assistantName: newName },
                        });
                      }
                      setIsEditingAssistantName(false);
                    }
                    if (e.key === "Escape") {
                      setEditingAssistantName(activeProject?.assistantName || "Bid Assistant");
                      setIsEditingAssistantName(false);
                    }
                  }}
                  className="h-7 text-sm font-semibold w-48"
                  autoFocus
                  data-testid="input-assistant-name"
                />
              ) : (
                <button
                  onClick={() => {
                    setEditingAssistantName(activeProject?.assistantName || "Bid Assistant");
                    setIsEditingAssistantName(true);
                  }}
                  className="group flex items-center gap-1.5 hover:text-primary transition-colors"
                  data-testid="button-edit-assistant-name"
                >
                  <h2 className="font-semibold">{activeProject?.assistantName || "Bid Assistant"}</h2>
                  <Pencil className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                </button>
              )}
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                <span className="text-xs text-muted-foreground">Gemini 2.5 Active</span>
              </div>
            </div>
          </div>

          {/* Section Tabs - only show when tasks exist */}
          {tasks.length > 0 && (
            <div className="px-4 pb-2 border-b">
              <div className="flex items-center gap-2">
                <Tabs value={chatSection} onValueChange={(v) => handleSectionChange(v as ChatSection)} className="flex-1">
                  <TabsList className="h-8">
                    <TabsTrigger value="main" className="text-xs h-7 px-3" data-testid="tab-chat-main">
                      Main
                    </TabsTrigger>
                    <TabsTrigger value="administrative" className="text-xs h-7 px-3" data-testid="tab-chat-admin">
                      <Briefcase className="h-3 w-3 mr-1" />
                      Admin
                      <Badge variant="secondary" className="ml-1 text-[9px] h-4 px-1">
                        {(groupedTasks.Administrative || []).length}
                      </Badge>
                    </TabsTrigger>
                    <TabsTrigger value="technical" className="text-xs h-7 px-3" data-testid="tab-chat-tech">
                      <FileText className="h-3 w-3 mr-1" />
                      Technical
                      <Badge variant="secondary" className="ml-1 text-[9px] h-4 px-1">
                        {(groupedTasks.Technical || []).length}
                      </Badge>
                    </TabsTrigger>
                    <TabsTrigger value="financial" className="text-xs h-7 px-3" data-testid="tab-chat-financial">
                      <Building2 className="h-3 w-3 mr-1" />
                      Financial
                      <Badge variant="secondary" className="ml-1 text-[9px] h-4 px-1">
                        {(groupedTasks.Financial || []).length}
                      </Badge>
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
                {chatSection === "main" && 
                  activeProject?.phase === "review" &&
                  !sectionInitialized.administrative && 
                  !sectionInitialized.technical && 
                  !sectionInitialized.financial && (
                  <Button
                    size="sm"
                    onClick={handlePrepareDocuments}
                    className="h-7 text-xs bg-green-600 hover:bg-green-700"
                    data-testid="button-prepare-bid"
                  >
                    <Sparkles className="h-3 w-3 mr-1" />
                    PREPARE BID
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Messages */}
          <ScrollArea className="flex-1 p-4">
            <div className="space-y-6">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-4 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}
                >
                  <div
                    className={`w-8 h-8 rounded-full flex-shrink-0 flex items-center justify-center ${
                      msg.role === "user"
                        ? "bg-secondary text-secondary-foreground"
                        : "bg-primary text-primary-foreground"
                    }`}
                  >
                    {msg.role === "user" ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                  </div>

                  <div className={`flex flex-col max-w-[85%] ${msg.role === "user" ? "items-end" : "items-start"}`}>
                    <div
                      className={`px-4 py-3 rounded-2xl text-sm leading-relaxed ${
                        msg.role === "user"
                          ? "bg-secondary text-secondary-foreground rounded-tr-sm"
                          : "bg-card border rounded-tl-sm"
                      }`}
                    >
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="mb-2 space-y-1">
                          {msg.attachments.map((att, idx) => (
                            <div key={idx} className="text-xs flex items-center gap-1 bg-muted px-2 py-1 rounded">
                              <Paperclip className="h-3 w-3" />
                              {att.name}
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="prose prose-sm dark:prose-invert max-w-none prose-headings:mt-4 prose-headings:mb-2 prose-headings:font-bold prose-h1:text-xl prose-h2:text-lg prose-h3:text-base prose-p:mb-2 prose-ul:my-2 prose-ol:my-2 prose-li:my-0.5 prose-table:my-3 prose-table:text-sm prose-th:bg-muted prose-th:px-3 prose-th:py-2 prose-th:text-left prose-th:font-semibold prose-th:border prose-th:border-border prose-td:px-3 prose-td:py-2 prose-td:border prose-td:border-border prose-blockquote:border-l-4 prose-blockquote:border-primary prose-blockquote:bg-muted/50 prose-blockquote:px-4 prose-blockquote:py-2 prose-blockquote:my-3 prose-blockquote:not-italic prose-strong:font-semibold prose-code:bg-muted prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:text-xs prose-code:before:content-none prose-code:after:content-none">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {msg.content}
                        </ReactMarkdown>
                      </div>
                      {/* Start preparing button - only show on welcome message in welcome phase */}
                      {msg.id === "welcome" && (activeProject?.phase === "welcome" || !savedMessages.length) && !isAnalyzing && (
                        <Button
                          className="mt-4 bg-primary hover:bg-primary/90"
                          onClick={() => setIsUploadDialogOpen(true)}
                          data-testid="button-start-preparing"
                        >
                          <Upload className="h-4 w-4 mr-2" />
                          Start preparing this tender
                        </Button>
                      )}
                      {/* Show analyzing indicator */}
                      {msg.id === "welcome" && isAnalyzing && (
                        <div className="mt-4 flex items-center gap-3 text-sm text-muted-foreground">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Analyzing tender documents...</span>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleStopAnalysis}
                            className="h-7 px-2 text-xs"
                            data-testid="button-stop-analysis"
                          >
                            <X className="h-3 w-3 mr-1" />
                            Stop
                          </Button>
                        </div>
                      )}
                      {/* Step 2 button - Show after overview is complete */}
                      {msg.role === "model" && 
                       activeProject?.phase === "analysis" && 
                       activeProject?.overviewStatus === "completed" && 
                       activeProject?.preparationStatus !== "processing" &&
                       activeProject?.preparationStatus !== "completed" &&
                       !isAnalyzing && (
                        <Button
                          className="mt-4 bg-primary hover:bg-primary/90"
                          onClick={handleStartPreparation}
                          data-testid="button-start-full-preparation"
                        >
                          <Play className="h-4 w-4 mr-2" />
                          Start preparing this tender
                        </Button>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      {msg.isStreaming && (
                        <span className="text-xs text-primary animate-pulse">Thinking...</span>
                      )}
                      {msg.role === "model" && !msg.isStreaming && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                          onClick={() => copyToClipboard(msg.content, msg.id)}
                          data-testid={`button-copy-${msg.id}`}
                        >
                          {copiedMessageId === msg.id ? (
                            <>
                              <Check className="h-3 w-3 mr-1 text-green-500" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3 mr-1" />
                              Copy
                            </>
                          )}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>
          </ScrollArea>

          {/* Input area */}
          <div className="p-4 border-t">
            {attachments.length > 0 && (
              <div className="flex gap-2 mb-2 overflow-x-auto pb-2">
                {attachments.map((att, idx) => (
                  <Badge key={idx} variant="secondary" className="flex items-center gap-1">
                    <Paperclip className="h-3 w-3" />
                    <span className="truncate max-w-24">{att.name}</span>
                    <button
                      onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                      className="ml-1 hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}

            <div className="flex items-end gap-2 bg-muted/50 border rounded-xl p-2">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => fileInputRef.current?.click()}
                className="shrink-0"
                data-testid="button-attach"
              >
                <Paperclip className="h-4 w-4" />
              </Button>
              <input
                type="file"
                multiple
                ref={fileInputRef}
                className="hidden"
                onChange={handleFileChange}
                accept=".pdf,.doc,.docx,.txt,.xls,.xlsx"
              />

              <Textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Type your message..."
                className="flex-1 min-h-[40px] max-h-32 border-0 bg-transparent focus-visible:ring-0 resize-none"
                rows={1}
                data-testid="input-message"
              />

              <Button
                onClick={handleSend}
                disabled={isStreaming || (!input.trim() && attachments.length === 0)}
                size="icon"
                className="shrink-0"
                data-testid="button-send"
              >
                {isStreaming ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </div>
            <p className="text-[10px] text-center text-muted-foreground mt-2">
              Bid Assistant can make mistakes. Review generated documents carefully.
            </p>
          </div>
        </div>

        {/* Draggable Divider - visible only in split mode */}
        {panelLayout === "split" && (
          <div 
            className={`w-2 bg-border hover:bg-primary/30 transition-colors relative flex items-center justify-center group ${isDragging ? "bg-primary/30" : ""}`}
            onMouseDown={handleDragStart}
            style={{ cursor: "col-resize" }}
            data-testid="divider-resize"
          >
            <div className="flex flex-col items-center gap-1 opacity-50 group-hover:opacity-100 transition-opacity">
              <GripVertical className="h-4 w-4 text-muted-foreground" />
            </div>
            <Button
              variant="outline"
              size="icon"
              onClick={(e) => {
                e.stopPropagation();
                cyclePanelLayout();
              }}
              className="absolute h-8 w-8 rounded-full shadow-md bg-background hover:bg-muted z-10 -translate-y-8"
              title="Expand project management"
              data-testid="button-panel-toggle"
            >
              <PanelLeftClose className="h-3 w-3" />
            </Button>
          </div>
        )}

        {/* Right: Tabbed Panel */}
        <div 
          className={`${panelLayout === "split" ? "border-l" : panelConfig.pmClass} flex flex-col bg-muted/30 transition-all duration-300`}
          style={panelLayout === "split" ? { width: `${100 - splitRatio}%` } : undefined}
        >
          {/* PM Header with toggle in pm-full mode */}
          {panelLayout === "pm-full" && (
            <div className="p-4 border-b flex items-center gap-3">
              <Button
                variant="outline"
                size="icon"
                onClick={cyclePanelLayout}
                className="shrink-0"
                title="Show chat"
                data-testid="button-panel-toggle-pm"
              >
                <Columns className="h-4 w-4" />
              </Button>
              <h2 className="font-semibold">Project Management</h2>
            </div>
          )}
          <Tabs value={rightPanelTab} onValueChange={(v) => setRightPanelTab(v as "deliverables" | "requirements" | "clarifications" | "documents")} className="flex flex-col h-full">
            <div className="p-6 pb-2">
              <TabsList className="grid w-full grid-cols-4">
                <TabsTrigger value="deliverables" className="flex items-center gap-1 text-xs" data-testid="tab-deliverables">
                  <Briefcase className="h-3 w-3" />
                  Tasks
                  <Badge variant="secondary" className="text-[10px]">{tasks.length}</Badge>
                </TabsTrigger>
                <TabsTrigger value="requirements" className="flex items-center gap-1 text-xs" data-testid="tab-requirements">
                  <FileText className="h-3 w-3" />
                  Submission
                  <Badge variant="secondary" className="text-[10px]">{submissionRequirements.length}</Badge>
                </TabsTrigger>
                <TabsTrigger value="clarifications" className="flex items-center gap-1 text-xs" data-testid="tab-clarifications">
                  <Users className="h-3 w-3" />
                  Clarify
                  <Badge variant="secondary" className="text-[10px]">{clarifications.length}</Badge>
                </TabsTrigger>
                <TabsTrigger value="documents" className="flex items-center gap-1 text-xs" data-testid="tab-documents">
                  <FolderOpen className="h-3 w-3" />
                  Docs
                  <Badge variant="secondary" className="text-[10px]">{bidDocuments.length}</Badge>
                </TabsTrigger>
              </TabsList>
            </div>

            {/* Deliverables Tab */}
            <TabsContent value="deliverables" className="flex-1 flex flex-col mt-0 overflow-hidden">
              <div className="px-6 pb-2">
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-lg font-semibold">Project Tasks</h2>
                  <div className="text-sm text-muted-foreground">
                    {tasks.filter((t) => t.status === "Done").length} / {tasks.length} Completed
                  </div>
                </div>
                <p className="text-muted-foreground text-xs">
                  Tasks generated by AI or added manually. Check off when complete.
                </p>
              </div>

              <ScrollArea className="flex-1 px-6 pb-6">
                <div className="space-y-4">
                  {categories.map((category) => {
                    const categoryTasks = groupedTasks[category] || [];

                    return (
                      <Card key={category}>
                        <CardHeader className="py-3 px-4 bg-muted/50">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <ChevronRight className="h-4 w-4 text-muted-foreground" />
                              <CardTitle className="text-base">{category}</CardTitle>
                              <Badge variant="outline">{categoryTasks.length}</Badge>
                            </div>
                          </div>
                        </CardHeader>
                        <CardContent className="p-0 overflow-x-auto">
                          <table className="w-full text-sm min-w-[900px]">
                            <thead className="border-b">
                              <tr className="text-muted-foreground">
                                <th className="px-4 py-2 text-left w-[25%] min-w-[220px]">Task</th>
                                <th className="px-4 py-2 text-left w-[40%] min-w-[300px]">Description</th>
                                <th className="px-4 py-2 text-left w-[20%] min-w-[180px]">Document</th>
                                <th className="px-4 py-2 text-left w-[15%] min-w-[140px]">Responsible</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y">
                              {categoryTasks.length === 0 ? (
                                <tr>
                                  <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground text-xs italic">
                                    No tasks yet. Wait for the AI to generate them or add one manually.
                                  </td>
                                </tr>
                              ) : (
                                categoryTasks.map((task) => (
                                  <tr key={task.id} className="hover:bg-muted/30">
                                    <td className="px-4 py-3 align-top">
                                      <div className="flex items-start gap-2">
                                        <button
                                          onClick={() =>
                                            updateTaskMutation.mutate({
                                              taskId: task.id,
                                              updates: { status: task.status === "Done" ? "Pending" : "Done" },
                                            })
                                          }
                                          className={task.status === "Done" ? "text-green-500" : "text-muted-foreground hover:text-primary"}
                                          data-testid={`button-toggle-task-${task.id}`}
                                        >
                                          {task.status === "Done" ? (
                                            <CheckCircle2 className="h-4 w-4" />
                                          ) : (
                                            <div className="w-4 h-4 rounded-full border-2" />
                                          )}
                                        </button>
                                        <div className="flex-1">
                                          <Input
                                            value={task.task}
                                            onChange={(e) =>
                                              updateTaskMutation.mutate({
                                                taskId: task.id,
                                                updates: { task: e.target.value },
                                              })
                                            }
                                            placeholder="Task Name"
                                            className={`border-0 p-0 h-auto text-sm bg-transparent ${
                                              task.status === "Done" ? "text-muted-foreground line-through" : ""
                                            }`}
                                            data-testid={`input-task-name-${task.id}`}
                                          />
                                          <Badge variant="outline" className="mt-1 text-[10px]">
                                            {task.category}
                                          </Badge>
                                        </div>
                                      </div>
                                    </td>
                                    <td className="px-4 py-3 align-top">
                                      <Textarea
                                        value={task.description || ""}
                                        onChange={(e) =>
                                          updateTaskMutation.mutate({
                                            taskId: task.id,
                                            updates: { description: e.target.value },
                                          })
                                        }
                                        placeholder="Description..."
                                        className="border-0 p-0 min-h-0 h-auto text-xs bg-transparent resize-none"
                                        rows={2}
                                        data-testid={`input-task-desc-${task.id}`}
                                      />
                                    </td>
                                    <td className="px-4 py-3 align-top">
                                      <TaskDocumentLinker
                                        task={task}
                                        documents={bidDocuments}
                                        onLink={(docId) => linkDocumentMutation.mutate({ bidTaskId: task.id, bidDocumentId: docId })}
                                        onUnlink={(linkId) => unlinkDocumentMutation.mutate({ linkId, taskId: task.id })}
                                      />
                                    </td>
                                    <td className="px-4 py-3 align-top">
                                      <div className="flex items-center gap-1">
                                        <UserCircle className="h-4 w-4 text-muted-foreground" />
                                        <Input
                                          value={task.responsible || ""}
                                          onChange={(e) =>
                                            updateTaskMutation.mutate({
                                              taskId: task.id,
                                              updates: { responsible: e.target.value },
                                            })
                                          }
                                          placeholder="Assignee"
                                          className="border-0 p-0 h-auto text-xs bg-transparent w-full"
                                          data-testid={`input-task-responsible-${task.id}`}
                                        />
                                      </div>
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                            <tfoot className="border-t">
                              <tr>
                                <td colSpan={4}>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleAddTask(category)}
                                    className="w-full text-xs text-muted-foreground hover:text-primary"
                                    data-testid={`button-add-task-${category}`}
                                  >
                                    <Plus className="h-3 w-3 mr-1" />
                                    Add Item
                                  </Button>
                                </td>
                              </tr>
                            </tfoot>
                          </table>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </ScrollArea>
            </TabsContent>

            {/* Submission Requirements Tab */}
            <TabsContent value="requirements" className="flex-1 flex flex-col mt-0 overflow-hidden">
              <div className="px-6 pb-2">
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-lg font-semibold">Submission Requirements</h2>
                  <div className="text-sm text-muted-foreground">
                    {submissionRequirements.length} Requirements
                  </div>
                </div>
                <p className="text-muted-foreground text-xs">
                  Format, packaging, and deadline requirements extracted from tender documents.
                </p>
              </div>

              <ScrollArea className="flex-1 px-6 pb-6">
                <Card>
                  <CardContent className="p-0">
                    {submissionRequirements.length === 0 ? (
                      <div className="px-4 py-10 text-center text-muted-foreground text-sm">
                        <FileText className="h-10 w-10 mx-auto mb-3 opacity-40" />
                        <p className="font-medium">No submission requirements yet</p>
                        <p className="text-xs mt-1">Upload tender documents and ask the AI to analyze them.</p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm min-w-[800px]">
                          <thead className="border-b bg-muted/50">
                            <tr className="text-muted-foreground">
                              <th className="px-4 py-3 text-left w-[15%] min-w-[140px]">Category</th>
                              <th className="px-4 py-3 text-left w-[35%] min-w-[250px]">Requirement</th>
                              <th className="px-4 py-3 text-left w-[45%] min-w-[350px]">Value</th>
                              <th className="px-4 py-3 text-left w-[5%] min-w-[60px]"></th>
                            </tr>
                          </thead>
                        <tbody className="divide-y">
                          {submissionRequirements.map((req) => (
                            <tr key={req.id} className="hover:bg-muted/30">
                              <td className="px-4 py-3">
                                <Badge variant="outline" className="capitalize text-xs">
                                  {req.category}
                                </Badge>
                              </td>
                              <td className="px-4 py-3 font-medium">{req.requirement}</td>
                              <td className="px-4 py-3 text-muted-foreground">{req.value}</td>
                              <td className="px-4 py-3">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-muted-foreground hover:text-destructive"
                                  onClick={() => deleteRequirementMutation.mutate(req.id)}
                                  data-testid={`button-delete-req-${req.id}`}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              </td>
                            </tr>
                          ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </ScrollArea>
            </TabsContent>

            {/* Clarifications Tab */}
            <TabsContent value="clarifications" className="flex-1 flex flex-col mt-0 overflow-hidden">
              <div className="px-6 pb-2">
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-lg font-semibold">Clarification Questions</h2>
                  <div className="text-sm text-muted-foreground">
                    {clarifications.filter(c => c.status === 'pending').length} Pending
                  </div>
                </div>
                <p className="text-muted-foreground text-xs">
                  Questions to ask the client for tender clarification. Update status as you get answers.
                </p>
              </div>

              <ScrollArea className="flex-1 px-6 pb-6">
                <Card>
                  <CardContent className="p-0">
                    {clarifications.length === 0 ? (
                      <div className="px-4 py-10 text-center text-muted-foreground text-sm">
                        <Users className="h-10 w-10 mx-auto mb-3 opacity-40" />
                        <p className="font-medium">No clarification questions yet</p>
                        <p className="text-xs mt-1">The AI will identify questions during document analysis.</p>
                      </div>
                    ) : (
                      <div className="divide-y">
                        {clarifications.map((q) => (
                          <div key={q.id} className="px-4 py-4 hover:bg-muted/30">
                            <div className="flex items-start gap-3">
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1">
                                  <Badge 
                                    variant={q.priority === 'high' ? 'destructive' : q.priority === 'medium' ? 'default' : 'secondary'}
                                    className="text-[10px] capitalize"
                                  >
                                    {q.priority}
                                  </Badge>
                                  <Select
                                    value={q.status || 'pending'}
                                    onValueChange={(value) => updateClarificationMutation.mutate({ id: q.id, updates: { status: value } })}
                                  >
                                    <SelectTrigger className="h-6 w-28 text-xs" data-testid={`select-clarification-status-${q.id}`}>
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="pending">Pending</SelectItem>
                                      <SelectItem value="submitted">Submitted</SelectItem>
                                      <SelectItem value="answered">Answered</SelectItem>
                                    </SelectContent>
                                  </Select>
                                </div>
                                <p className="font-medium text-sm">{q.question}</p>
                                {q.context && (
                                  <p className="text-xs text-muted-foreground mt-1">{q.context}</p>
                                )}
                                {q.answer && (
                                  <div className="mt-2 p-2 bg-muted/50 rounded text-xs">
                                    <span className="font-medium">Answer:</span> {q.answer}
                                  </div>
                                )}
                              </div>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                                onClick={() => deleteClarificationMutation.mutate(q.id)}
                                data-testid={`button-delete-clarification-${q.id}`}
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </ScrollArea>
            </TabsContent>

            {/* Documents Tab */}
            <TabsContent value="documents" className="flex-1 flex flex-col mt-0 overflow-hidden">
              <div className="px-6 pb-2">
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-lg font-semibold">Document Management</h2>
                  <div className="text-sm text-muted-foreground">
                    {bidDocuments.length} Documents
                  </div>
                </div>
                <p className="text-muted-foreground text-xs">
                  Documents are auto-captured from chat uploads. Organize by category for easy access.
                </p>
              </div>

              <ScrollArea className="flex-1 px-6 pb-6">
                <div className="space-y-4">
                  {documentCategories.map((category) => {
                    const categoryDocs = groupedDocuments[category] || [];
                    const categoryInfo = documentCategoryLabels[category];
                    const CategoryIcon = categoryInfo.icon;

                    return (
                      <Card key={category}>
                        <CardHeader className="py-3 px-4 bg-muted/50">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <CategoryIcon className="h-4 w-4 text-primary" />
                              <CardTitle className="text-base">{categoryInfo.label}</CardTitle>
                              <Badge variant="outline">{categoryDocs.length}</Badge>
                            </div>
                            <input
                              type="file"
                              multiple
                              className="hidden"
                              id={`upload-${category}`}
                              onChange={(e) => handleDocumentUpload(e, category)}
                              accept=".pdf,.doc,.docx,.txt,.xls,.xlsx"
                            />
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => document.getElementById(`upload-${category}`)?.click()}
                              className="text-xs"
                              data-testid={`button-upload-doc-${category}`}
                            >
                              <Plus className="h-3 w-3 mr-1" />
                              Add
                            </Button>
                          </div>
                          <CardDescription className="text-xs mt-1">
                            {categoryInfo.description}
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="p-0">
                          {categoryDocs.length === 0 ? (
                            <div className="px-4 py-6 text-center text-muted-foreground text-xs italic">
                              No documents yet. Upload or share in chat to auto-capture.
                            </div>
                          ) : (
                            <div className="divide-y">
                              {categoryDocs.map((doc) => (
                                <div key={doc.id} className="px-4 py-3 flex items-center justify-between hover:bg-muted/30">
                                  <div className="flex items-center gap-3 flex-1 min-w-0">
                                    <FileText className="h-5 w-5 text-muted-foreground shrink-0" />
                                    <div className="min-w-0 flex-1">
                                      <p className="text-sm font-medium truncate" data-testid={`text-doc-name-${doc.id}`}>
                                        {doc.name}
                                      </p>
                                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                        <span>{doc.mimeType.split('/')[1]?.toUpperCase() || 'FILE'}</span>
                                        {doc.size && <span>{Math.round(doc.size / 1024)}KB</span>}
                                        <span>{new Date(doc.createdAt || Date.now()).toLocaleDateString()}</span>
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    {doc.aiSummary && (
                                      <Badge variant="secondary" className="text-[10px]">
                                        <Sparkles className="h-2 w-2 mr-1" />
                                        Analyzed
                                      </Badge>
                                    )}
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                                      onClick={() => deleteDocumentMutation.mutate(doc.id)}
                                      data-testid={`button-delete-doc-${doc.id}`}
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </ScrollArea>
            </TabsContent>
          </Tabs>
        </div>
      </div>

      {/* Analysis Config Modal */}
      {/* Bulk Upload Dialog */}
      <Dialog open={isUploadDialogOpen} onOpenChange={setIsUploadDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Upload Tender Documents</DialogTitle>
            <DialogDescription>
              Upload all your tender documents at once - TORs, instructions, annexes, forms, etc. 
              The AI will analyze everything and extract the deliverables, requirements, and clarifications.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div 
              className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer hover:border-primary hover:bg-primary/5 transition-colors"
              onClick={() => bulkUploadRef.current?.click()}
            >
              <Upload className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
              <p className="text-sm font-medium">Click to select files</p>
              <p className="text-xs text-muted-foreground mt-1">
                PDF, DOC, DOCX, XLS, XLSX files supported
              </p>
            </div>
            <input
              type="file"
              multiple
              ref={bulkUploadRef}
              className="hidden"
              accept=".pdf,.doc,.docx,.txt,.xls,.xlsx"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  handleBulkUpload(e.target.files);
                }
              }}
            />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsUploadDialogOpen(false)}>
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={isConfigOpen} onOpenChange={setIsConfigOpen}>
        <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Analysis Configuration</DialogTitle>
            <DialogDescription>
              Define what information the AI should extract from tender documents.
            </DialogDescription>
          </DialogHeader>

          <ScrollArea className="flex-1 pr-4">
            <div className="space-y-3">
              {localConfigs.map((config, index) => (
                <div key={index} className="grid grid-cols-12 gap-3 p-3 border rounded-lg bg-muted/30">
                  <div className="col-span-3">
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Unit of Analysis</label>
                    <Input
                      value={config.unitOfAnalysis}
                      onChange={(e) => {
                        const updated = [...localConfigs];
                        updated[index] = { ...config, unitOfAnalysis: e.target.value };
                        setLocalConfigs(updated);
                      }}
                      placeholder="e.g. Budget"
                      className="text-sm"
                    />
                  </div>
                  <div className="col-span-4">
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Description</label>
                    <Textarea
                      value={config.description || ""}
                      onChange={(e) => {
                        const updated = [...localConfigs];
                        updated[index] = { ...config, description: e.target.value };
                        setLocalConfigs(updated);
                      }}
                      placeholder="What is this?"
                      className="text-sm resize-none"
                      rows={2}
                    />
                  </div>
                  <div className="col-span-4">
                    <label className="block text-xs font-medium text-muted-foreground mb-1">Format</label>
                    <Textarea
                      value={config.format || ""}
                      onChange={(e) => {
                        const updated = [...localConfigs];
                        updated[index] = { ...config, format: e.target.value };
                        setLocalConfigs(updated);
                      }}
                      placeholder="Desired output format"
                      className="text-sm resize-none"
                      rows={2}
                    />
                  </div>
                  <div className="col-span-1 flex items-center justify-center">
                    {!config.isDefault && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setLocalConfigs((prev) => prev.filter((_, i) => i !== index))}
                        className="text-destructive hover:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}

              <Button
                variant="outline"
                onClick={() =>
                  setLocalConfigs((prev) => [
                    ...prev,
                    { unitOfAnalysis: "New Unit", description: "", format: "", isDefault: false, sortOrder: prev.length },
                  ])
                }
                className="w-full border-dashed"
              >
                <Plus className="h-4 w-4 mr-2" />
                Add New Analysis Unit
              </Button>
            </div>
          </ScrollArea>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsConfigOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => setIsConfigOpen(false)}>
              <Save className="h-4 w-4 mr-2" />
              Save Configuration
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
