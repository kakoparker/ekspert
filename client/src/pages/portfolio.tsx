import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogClose,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Briefcase,
  Plus,
  Edit,
  Trash2,
  Save,
  FileText,
  Sparkles,
  Loader2,
  Upload,
  Wand2,
  Download,
  CheckCircle2,
  Globe,
  Calendar,
  Building,
  Shield,
  ShieldCheck,
  ShieldOff,
  Filter,
  X,
  FlaskConical,
  Mail,
  FileCheck,
  Clock,
  CheckCircle,
  XCircle,
  Send,
  AlertCircle,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface Project {
  id: number;
  title: string;
  year: string | null;
  country: string | null;
  client: string | null;
  summary: string | null;
  detailedDescription: string | null;
  contractValue: string | null;
  duration: string | null;
  validationStatus: 'validated' | 'semi-validated' | 'not-validated' | null;
  imageUrl: string | null;
}

interface ExtractedProject {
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

interface ValidationTestimonial {
  id: number;
  clientEmail: string;
  clientName: string;
  status: 'pending' | 'validated' | 'rejected' | 'expired';
  sentAt: string;
  respondedAt: string | null;
  expiresAt: string;
}

interface ValidationDocItem {
  id: number;
  documentId: number;
  documentType: string | null;
  analysisStatus: string;
  isValidEvidence: boolean;
  confidenceScore: number | null;
  analysisResult: string | null;
  createdAt: string;
  analyzedAt: string | null;
}

interface ValidationStatus {
  projectId: number;
  testimonials: ValidationTestimonial[];
  documents: ValidationDocItem[];
  summary: {
    hasApprovedTestimonial: boolean;
    validDocumentCount: number;
    pendingTestimonials: number;
    totalDocuments: number;
  };
}

const validationColors = {
  validated: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
  "semi-validated": "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
  "not-validated": "bg-gray-100 text-gray-800 dark:bg-gray-800/50 dark:text-gray-400",
};

const validationIcons = {
  validated: ShieldCheck,
  "semi-validated": Shield,
  "not-validated": ShieldOff,
};

const SAMPLE_PROJECT_DATA = [
  {
    title: "Digital interoperability of national institutional services for refugees",
    year: "2023-2024",
    country: "Romania",
    client: "World Bank",
    summary: "Interoperable platform integrating multiple public institutions delivering services to Ukrainian refugees, with multilingual AI-powered access.",
    validationStatus: "validated" as const,
  },
  {
    title: "Regional technical standard for interoperability and traceability of mining data",
    year: "2024-2025",
    country: "12 African Countries",
    client: "ICGLR",
    summary: "Developed technical standards for ICGLR to be applied by its 12 member states for reporting and auditing mining-related data, licensing and exports permits.",
    validationStatus: "validated" as const,
  },
  {
    title: "Standardization of websites of the government and public sector",
    year: "2019-2025",
    country: "Rwanda, Somalia",
    client: "Rwanda Information Society Authority",
    summary: "Define, train and support full life cycle standardization of public sector websites using open source technologies.",
    validationStatus: "semi-validated" as const,
  },
  {
    title: "Consultancy & Training for National e-Government Framework",
    year: "2019-2020",
    country: "Romania",
    client: "Government of Romania",
    summary: "Supported 16 central institutions in process documentation and redesign for digitalisation, including training on BPM & BPMN 2.0 and direct on-the-job assistance.",
    validationStatus: "validated" as const,
  },
  {
    title: "AI Virtual Health Assistant",
    year: "2020-2022",
    country: "Rwanda",
    client: "GIZ / Government of Rwanda",
    summary: "Knowledge-based chatbot for multilingual public health information dissemination. Includes TTS and STT in local language.",
    validationStatus: "validated" as const,
  },
  {
    title: "Digital management of tax deduction on import of raw materials",
    year: "2025",
    country: "Ethiopia",
    client: "Ministry of Industry",
    summary: "Technical implementation of the management mechanisms for Input-Output Coefficients used in producing exportable goods.",
    validationStatus: "not-validated" as const,
  },
];

export default function Portfolio() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [generatedDocument, setGeneratedDocument] = useState<string | null>(null);
  const [projectForm, setProjectForm] = useState({
    title: "",
    year: "",
    country: "",
    client: "",
    summary: "",
    detailedDescription: "",
    contractValue: "",
    duration: "",
    validationStatus: "not-validated" as Project["validationStatus"],
  });
  
  const [isBuildWithAIOpen, setIsBuildWithAIOpen] = useState(false);
  const [uploadedDocs, setUploadedDocs] = useState<Array<{ fileName: string; content: string }>>([]);
  const [extractedProjects, setExtractedProjects] = useState<Array<{
    extracted: ExtractedProject;
    project: Project;
    documentId: number;
  }>>([]);
  
  const [filterCountry, setFilterCountry] = useState<string>("");
  const [filterStatus, setFilterStatus] = useState<string>("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<number | null>(null);
  
  // Validation dialog state
  const [validationProject, setValidationProject] = useState<Project | null>(null);
  const [testimonialForm, setTestimonialForm] = useState({ clientEmail: "", clientName: "" });
  const [validationStatus, setValidationStatus] = useState<ValidationStatus | null>(null);
  const [selectedDocumentId, setSelectedDocumentId] = useState<string>("");
  const [selectedDocumentType, setSelectedDocumentType] = useState<string>("contract");

  // Fetch all documents for linking as evidence
  const { data: allDocuments = [] } = useQuery<Array<{ id: number; name: string; type: string }>>({
    queryKey: ["/api/documents"],
  });

  const { data: projects = [], isLoading } = useQuery<Project[]>({
    queryKey: ["/api/projects"],
  });

  const createProjectMutation = useMutation({
    mutationFn: async (data: Partial<Project>) => {
      const response = await apiRequest("POST", "/api/projects", data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      toast({ title: "Project added" });
      resetForm();
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const updateProjectMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Partial<Project> }) => {
      const response = await apiRequest("PATCH", `/api/projects/${id}`, data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      toast({ title: "Project updated" });
      resetForm();
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const deleteProjectMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/projects/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      toast({ title: "Project removed" });
      if (selectedProject) setSelectedProject(null);
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const extractProjectsMutation = useMutation({
    mutationFn: async (documents: Array<{ fileName: string; content: string }>) => {
      const response = await apiRequest("POST", "/api/ai/extract-projects", { documents });
      return response.json();
    },
    onSuccess: (data) => {
      setExtractedProjects(data.projects);
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      toast({ 
        title: `${data.projects.length} project(s) extracted`, 
        description: "Projects have been added to your portfolio" 
      });
    },
    onError: (error: Error) => {
      toast({ title: "Extraction failed", description: error.message, variant: "destructive" });
    },
  });

  const generateDocMutation = useMutation({
    mutationFn: async (projectId: number) => {
      const response = await apiRequest("POST", `/api/ai/generate-project-doc/${projectId}`, {});
      return response.json();
    },
    onSuccess: (data) => {
      setGeneratedDocument(data.document);
      toast({ title: "Document generated" });
    },
    onError: (error: Error) => {
      toast({ title: "Generation failed", description: error.message, variant: "destructive" });
    },
  });

  const handleSubmit = () => {
    if (!projectForm.title.trim()) {
      toast({
        title: "Required field missing",
        description: "Please enter a project title.",
        variant: "destructive",
      });
      return;
    }

    const data = {
      title: projectForm.title,
      year: projectForm.year || undefined,
      country: projectForm.country || undefined,
      client: projectForm.client || undefined,
      summary: projectForm.summary || undefined,
      detailedDescription: projectForm.detailedDescription || undefined,
      contractValue: projectForm.contractValue || undefined,
      duration: projectForm.duration || undefined,
      validationStatus: projectForm.validationStatus,
    };

    if (editingProject) {
      updateProjectMutation.mutate({ id: editingProject.id, data });
    } else {
      createProjectMutation.mutate(data);
    }
  };

  const resetForm = () => {
    setProjectForm({
      title: "",
      year: "",
      country: "",
      client: "",
      summary: "",
      detailedDescription: "",
      contractValue: "",
      duration: "",
      validationStatus: "not-validated",
    });
    setEditingProject(null);
    setIsDialogOpen(false);
  };

  const editProject = (project: Project) => {
    setEditingProject(project);
    setProjectForm({
      title: project.title,
      year: project.year || "",
      country: project.country || "",
      client: project.client || "",
      summary: project.summary || "",
      detailedDescription: project.detailedDescription || "",
      contractValue: project.contractValue || "",
      duration: project.duration || "",
      validationStatus: project.validationStatus || "not-validated",
    });
    setIsDialogOpen(true);
  };

  const deleteProject = (projectId: number) => {
    deleteProjectMutation.mutate(projectId);
    setShowDeleteConfirm(null);
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) return;

    const docs: Array<{ fileName: string; content: string }> = [];
    for (const file of Array.from(files)) {
      const content = await file.text();
      docs.push({ fileName: file.name, content });
    }
    setUploadedDocs([...uploadedDocs, ...docs]);
    
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const processDocuments = () => {
    if (uploadedDocs.length === 0) {
      toast({ title: "No documents to process", variant: "destructive" });
      return;
    }
    extractProjectsMutation.mutate(uploadedDocs);
  };

  const clearUpload = () => {
    setUploadedDocs([]);
    setExtractedProjects([]);
  };

  const downloadDocument = () => {
    if (!generatedDocument || !selectedProject) return;
    
    const blob = new Blob([generatedDocument], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${selectedProject.title.replace(/\s+/g, "_")}_project_sheet.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Validation mutations
  const requestTestimonialMutation = useMutation({
    mutationFn: async ({ projectId, clientEmail, clientName }: { projectId: number; clientEmail: string; clientName: string }) => {
      const response = await apiRequest("POST", `/api/projects/${projectId}/request-testimonial`, {
        clientEmail,
        clientName,
      });
      return response.json();
    },
    onSuccess: (data) => {
      toast({ title: "Validation email sent", description: data.message });
      setTestimonialForm({ clientEmail: "", clientName: "" });
      if (validationProject) {
        fetchValidationStatus(validationProject.id);
      }
    },
    onError: (error: Error) => {
      toast({ title: "Failed to send email", description: error.message, variant: "destructive" });
    },
  });

  const fetchValidationStatus = async (projectId: number) => {
    try {
      const response = await fetch(`/api/projects/${projectId}/validation-status`);
      if (response.ok) {
        const data = await response.json();
        setValidationStatus(data);
      } else {
        console.error("Failed to fetch validation status:", response.status);
        toast({ 
          title: "Unable to load validation status", 
          description: "Please try again later.",
          variant: "destructive" 
        });
      }
    } catch (error) {
      console.error("Failed to fetch validation status:", error);
      toast({ 
        title: "Unable to load validation status", 
        description: "Network error occurred.",
        variant: "destructive" 
      });
    }
  };

  const openValidationDialog = (project: Project) => {
    setValidationProject(project);
    setValidationStatus(null);
    fetchValidationStatus(project.id);
  };

  const closeValidationDialog = () => {
    setValidationProject(null);
    setValidationStatus(null);
    setTestimonialForm({ clientEmail: "", clientName: "" });
    setSelectedDocumentId("");
    setSelectedDocumentType("contract");
  };

  // Add validation document mutation
  const addValidationDocMutation = useMutation({
    mutationFn: async ({ projectId, documentId, documentType }: { projectId: number; documentId: number; documentType: string }) => {
      const response = await apiRequest("POST", `/api/projects/${projectId}/validation-documents`, {
        documentId,
        documentType,
      });
      return response.json();
    },
    onSuccess: (data) => {
      toast({ title: "Document linked", description: "Document added as validation evidence. Starting AI analysis..." });
      setSelectedDocumentId("");
      if (validationProject) {
        // Trigger analysis
        if (data.validationDocument?.id) {
          analyzeValidationDocMutation.mutate({
            projectId: validationProject.id,
            validationDocId: data.validationDocument.id,
          });
        }
        fetchValidationStatus(validationProject.id);
      }
    },
    onError: (error: Error) => {
      toast({ title: "Failed to add document", description: error.message, variant: "destructive" });
    },
  });

  // Analyze validation document mutation
  const analyzeValidationDocMutation = useMutation({
    mutationFn: async ({ projectId, validationDocId }: { projectId: number; validationDocId: number }) => {
      const response = await apiRequest("POST", `/api/projects/${projectId}/validation-documents/${validationDocId}/analyze`, {});
      return response.json();
    },
    onSuccess: () => {
      toast({ title: "Analysis complete", description: "Document has been analyzed by AI." });
      if (validationProject) {
        fetchValidationStatus(validationProject.id);
        queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      }
    },
    onError: (error: Error) => {
      toast({ title: "Analysis failed", description: error.message, variant: "destructive" });
      if (validationProject) {
        fetchValidationStatus(validationProject.id);
      }
    },
  });

  const filteredProjects = projects.filter((project) => {
    if (filterCountry && project.country !== filterCountry) return false;
    if (filterStatus && project.validationStatus !== filterStatus) return false;
    return true;
  });

  const uniqueCountries = Array.from(new Set(projects.map((p) => p.country).filter(Boolean))) as string[];

  const loadSampleData = async () => {
    try {
      for (const project of SAMPLE_PROJECT_DATA) {
        await createProjectMutation.mutateAsync(project);
      }
      toast({ title: "Sample data loaded", description: "Arxia project portfolio has been added for testing" });
    } catch (error) {
      toast({ title: "Error loading sample data", variant: "destructive" });
    }
  };

  if (isLoading) {
    return (
      <ScrollArea className="h-full">
        <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-2">
              <Skeleton className="h-8 w-48" />
              <Skeleton className="h-4 w-64" />
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-10 w-28" />
              <Skeleton className="h-10 w-32" />
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-48" />
            ))}
          </div>
        </div>
      </ScrollArea>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".txt,.pdf,.doc,.docx"
          onChange={handleFileUpload}
          className="hidden"
          data-testid="input-project-files"
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold text-foreground" data-testid="text-page-title">
              Portfolio
            </h1>
            <p className="text-sm text-muted-foreground mt-1" data-testid="text-page-description">
              Showcase your verified project experiences
            </p>
          </div>
          <div className="flex gap-2 items-center flex-wrap">
            {(createProjectMutation.isPending || updateProjectMutation.isPending) && (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            )}
            
            <Button
              variant="outline"
              className="gap-2"
              onClick={loadSampleData}
              disabled={createProjectMutation.isPending}
              data-testid="button-load-sample-data"
            >
              <FlaskConical className="h-4 w-4" />
              Load Sample Data
            </Button>
            
            <Dialog open={isBuildWithAIOpen} onOpenChange={(open) => {
              setIsBuildWithAIOpen(open);
              if (!open) clearUpload();
            }}>
              <DialogTrigger asChild>
                <Button variant="outline" className="gap-2" data-testid="button-build-with-ai">
                  <Wand2 className="h-4 w-4" />
                  Build with AI
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-primary" />
                    Extract Projects from Documents
                  </DialogTitle>
                  <DialogDescription>
                    Upload project descriptions, case studies, or experience documents. The AI will extract project details and create portfolio entries.
                  </DialogDescription>
                </DialogHeader>
                
                <div className="space-y-4 py-4">
                  <div
                    className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-8 text-center cursor-pointer hover:border-primary/50 transition-colors"
                    onClick={() => fileInputRef.current?.click()}
                    data-testid="dropzone-projects"
                  >
                    <Upload className="h-10 w-10 mx-auto mb-3 text-muted-foreground/50" />
                    <p className="font-medium">Click to upload documents</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Case studies, project sheets, proposals, or experience documents
                    </p>
                  </div>
                  
                  {uploadedDocs.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label>Uploaded Documents ({uploadedDocs.length})</Label>
                        <Button variant="ghost" size="sm" onClick={clearUpload}>
                          Clear All
                        </Button>
                      </div>
                      <div className="max-h-32 overflow-y-auto space-y-2">
                        {uploadedDocs.map((doc, index) => (
                          <div key={index} className="flex items-center justify-between p-2 bg-muted/50 rounded-md">
                            <div className="flex items-center gap-2">
                              <FileText className="h-4 w-4 text-muted-foreground" />
                              <span className="text-sm truncate">{doc.fileName}</span>
                            </div>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => setUploadedDocs(uploadedDocs.filter((_, i) => i !== index))}
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  {extractedProjects.length > 0 && (
                    <div className="space-y-2">
                      <Label className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-green-500" />
                        Extracted Projects ({extractedProjects.length})
                      </Label>
                      <div className="max-h-40 overflow-y-auto space-y-2">
                        {extractedProjects.map((result, index) => (
                          <div key={index} className="flex items-center justify-between p-2 bg-green-50 dark:bg-green-950/30 rounded-md">
                            <div className="flex items-center gap-2 flex-1 min-w-0">
                              <Briefcase className="h-4 w-4 text-green-500 shrink-0" />
                              <span className="text-sm truncate">{result.extracted.title}</span>
                            </div>
                            <Badge variant="outline" className="text-xs shrink-0 ml-2">
                              {result.extracted.year || 'N/A'}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  <Button
                    onClick={processDocuments}
                    disabled={uploadedDocs.length === 0 || extractProjectsMutation.isPending}
                    className="w-full gap-2"
                    data-testid="button-extract-projects"
                  >
                    {extractProjectsMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    Extract Projects
                  </Button>
                </div>
                
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="outline">Close</Button>
                  </DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button
                  className="gap-2"
                  onClick={() => {
                    setEditingProject(null);
                    resetForm();
                  }}
                  data-testid="button-add-project"
                >
                  <Plus className="h-4 w-4" />
                  Add Project
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle data-testid="text-project-dialog-title">
                    {editingProject ? "Edit Project" : "Add New Project"}
                  </DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="projectTitle">Project Title *</Label>
                    <Input
                      id="projectTitle"
                      placeholder="Project name or title"
                      value={projectForm.title}
                      onChange={(e) =>
                        setProjectForm({ ...projectForm, title: e.target.value })
                      }
                      data-testid="input-project-title"
                    />
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="projectYear" className="flex items-center gap-2">
                        <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                        Year
                      </Label>
                      <Input
                        id="projectYear"
                        placeholder="e.g., 2023"
                        value={projectForm.year}
                        onChange={(e) =>
                          setProjectForm({ ...projectForm, year: e.target.value })
                        }
                        data-testid="input-project-year"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="projectCountry" className="flex items-center gap-2">
                        <Globe className="h-3.5 w-3.5 text-muted-foreground" />
                        Country
                      </Label>
                      <Input
                        id="projectCountry"
                        placeholder="e.g., United States"
                        value={projectForm.country}
                        onChange={(e) =>
                          setProjectForm({ ...projectForm, country: e.target.value })
                        }
                        data-testid="input-project-country"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="projectClient" className="flex items-center gap-2">
                        <Building className="h-3.5 w-3.5 text-muted-foreground" />
                        Client
                      </Label>
                      <Input
                        id="projectClient"
                        placeholder="Client name"
                        value={projectForm.client}
                        onChange={(e) =>
                          setProjectForm({ ...projectForm, client: e.target.value })
                        }
                        data-testid="input-project-client"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="projectDuration">Duration</Label>
                      <Input
                        id="projectDuration"
                        placeholder="e.g., 6 months"
                        value={projectForm.duration}
                        onChange={(e) =>
                          setProjectForm({ ...projectForm, duration: e.target.value })
                        }
                        data-testid="input-project-duration"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="projectValue">Contract Value</Label>
                      <Input
                        id="projectValue"
                        placeholder="e.g., $100,000"
                        value={projectForm.contractValue}
                        onChange={(e) =>
                          setProjectForm({ ...projectForm, contractValue: e.target.value })
                        }
                        data-testid="input-project-value"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="projectStatus" className="flex items-center gap-2">
                        <Shield className="h-3.5 w-3.5 text-muted-foreground" />
                        Validation Status
                      </Label>
                      <Select
                        value={projectForm.validationStatus || "not-validated"}
                        onValueChange={(value) =>
                          setProjectForm({ ...projectForm, validationStatus: value as Project["validationStatus"] })
                        }
                      >
                        <SelectTrigger data-testid="select-project-status">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="validated">Validated</SelectItem>
                          <SelectItem value="semi-validated">Semi-Validated</SelectItem>
                          <SelectItem value="not-validated">Not Validated</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="projectSummary">Summary</Label>
                    <Textarea
                      id="projectSummary"
                      placeholder="Brief project summary..."
                      value={projectForm.summary}
                      onChange={(e) =>
                        setProjectForm({ ...projectForm, summary: e.target.value })
                      }
                      className="min-h-[80px] resize-none"
                      data-testid="input-project-summary"
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="projectDescription">Detailed Description</Label>
                    <Textarea
                      id="projectDescription"
                      placeholder="Detailed project description, scope, and outcomes..."
                      value={projectForm.detailedDescription}
                      onChange={(e) =>
                        setProjectForm({ ...projectForm, detailedDescription: e.target.value })
                      }
                      className="min-h-[120px] resize-none"
                      data-testid="input-project-description"
                    />
                  </div>
                </div>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="outline" data-testid="button-cancel-project">Cancel</Button>
                  </DialogClose>
                  <Button 
                    onClick={handleSubmit} 
                    disabled={createProjectMutation.isPending || updateProjectMutation.isPending}
                    data-testid="button-save-project"
                  >
                    {(createProjectMutation.isPending || updateProjectMutation.isPending) ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4 mr-2" />
                    )}
                    {editingProject ? "Update" : "Add"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {projects.length > 0 && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm text-muted-foreground">Filters:</span>
            </div>
            
            <Select value={filterCountry || "all"} onValueChange={(v) => setFilterCountry(v === "all" ? "" : v)}>
              <SelectTrigger className="w-40" data-testid="select-filter-country">
                <SelectValue placeholder="All Countries" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Countries</SelectItem>
                {uniqueCountries.map((country) => (
                  <SelectItem key={country} value={country}>
                    {country}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            
            <Select value={filterStatus || "all"} onValueChange={(v) => setFilterStatus(v === "all" ? "" : v)}>
              <SelectTrigger className="w-40" data-testid="select-filter-status">
                <SelectValue placeholder="All Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="validated">Validated</SelectItem>
                <SelectItem value="semi-validated">Semi-Validated</SelectItem>
                <SelectItem value="not-validated">Not Validated</SelectItem>
              </SelectContent>
            </Select>
            
            {(filterCountry || filterStatus) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFilterCountry("");
                  setFilterStatus("");
                }}
                data-testid="button-clear-filters"
              >
                Clear Filters
              </Button>
            )}
            
            <Badge variant="outline" className="ml-auto">
              {filteredProjects.length} project{filteredProjects.length !== 1 ? 's' : ''}
            </Badge>
          </div>
        )}

        {projects.length === 0 ? (
          <Card className="text-center py-16" data-testid="empty-portfolio">
            <CardContent>
              <Briefcase className="h-16 w-16 mx-auto mb-4 text-muted-foreground/50" />
              <h3 className="text-lg font-medium mb-2">No projects yet</h3>
              <p className="text-sm text-muted-foreground mb-6">
                Add your verified project experiences to build your portfolio
              </p>
              <div className="flex gap-2 justify-center flex-wrap">
                <Button
                  variant="outline"
                  onClick={() => setIsBuildWithAIOpen(true)}
                  className="gap-2"
                  data-testid="button-build-ai-empty"
                >
                  <Wand2 className="h-4 w-4" />
                  Build with AI
                </Button>
                <Button
                  onClick={() => setIsDialogOpen(true)}
                  className="gap-2"
                  data-testid="button-add-first-project"
                >
                  <Plus className="h-4 w-4" />
                  Add Manually
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" data-testid="list-projects">
            {filteredProjects.map((project) => {
              const ValidationIcon = validationIcons[project.validationStatus || "not-validated"];
              return (
                <Card
                  key={project.id}
                  className="group cursor-pointer hover-elevate transition-all"
                  onClick={() => setSelectedProject(project)}
                  data-testid={`card-project-${project.id}`}
                >
                  <CardContent className="p-5">
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="flex-1 min-w-0">
                        <Badge
                          className={`${validationColors[project.validationStatus || "not-validated"]} gap-1 mb-2`}
                        >
                          <ValidationIcon className="h-3 w-3" />
                          {project.validationStatus?.replace("-", " ") || "not validated"}
                        </Badge>
                        <h3 className="font-semibold text-base line-clamp-2" data-testid={`text-project-title-${project.id}`}>
                          {project.title}
                        </h3>
                      </div>
                      <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            editProject(project);
                          }}
                          data-testid={`button-edit-project-${project.id}`}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowDeleteConfirm(project.id);
                          }}
                          data-testid={`button-delete-project-${project.id}`}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </div>
                    
                    <div className="space-y-2 text-sm text-muted-foreground">
                      <div className="flex flex-wrap gap-2">
                        {project.year && (
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" />
                            {project.year}
                          </span>
                        )}
                        {project.country && (
                          <span className="flex items-center gap-1">
                            <Globe className="h-3.5 w-3.5" />
                            {project.country}
                          </span>
                        )}
                      </div>
                      {project.client && (
                        <p className="flex items-center gap-1">
                          <Building className="h-3.5 w-3.5" />
                          {project.client}
                        </p>
                      )}
                    </div>
                    
                    {project.summary && (
                      <p className="text-sm text-muted-foreground mt-3 line-clamp-2" data-testid={`text-project-summary-${project.id}`}>
                        {project.summary}
                      </p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        <Dialog open={!!selectedProject} onOpenChange={() => {
          setSelectedProject(null);
          setGeneratedDocument(null);
        }}>
          <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
            {selectedProject && (
              <>
                <DialogHeader>
                  <DialogTitle className="text-xl" data-testid="text-selected-project-title">
                    {selectedProject.title}
                  </DialogTitle>
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <Badge
                      className={validationColors[selectedProject.validationStatus || "not-validated"]}
                    >
                      {selectedProject.validationStatus?.replace("-", " ") || "not validated"}
                    </Badge>
                    {selectedProject.year && (
                      <Badge variant="outline" className="gap-1">
                        <Calendar className="h-3 w-3" />
                        {selectedProject.year}
                      </Badge>
                    )}
                    {selectedProject.country && (
                      <Badge variant="outline" className="gap-1">
                        <Globe className="h-3 w-3" />
                        {selectedProject.country}
                      </Badge>
                    )}
                  </div>
                </DialogHeader>
                
                <div className="space-y-4 py-4">
                  {selectedProject.client && (
                    <div>
                      <h4 className="text-sm font-medium mb-1">Client</h4>
                      <p className="text-sm text-muted-foreground">{selectedProject.client}</p>
                    </div>
                  )}
                  
                  <div className="flex flex-wrap gap-4 text-sm">
                    {selectedProject.duration && (
                      <div>
                        <span className="text-muted-foreground">Duration:</span>{" "}
                        <span className="font-medium">{selectedProject.duration}</span>
                      </div>
                    )}
                    {selectedProject.contractValue && (
                      <div>
                        <span className="text-muted-foreground">Value:</span>{" "}
                        <span className="font-medium">{selectedProject.contractValue}</span>
                      </div>
                    )}
                  </div>
                  
                  {selectedProject.summary && (
                    <div>
                      <h4 className="text-sm font-medium mb-1">Summary</h4>
                      <p className="text-sm text-muted-foreground" data-testid="text-selected-project-summary">
                        {selectedProject.summary}
                      </p>
                    </div>
                  )}
                  
                  {selectedProject.detailedDescription && (
                    <div>
                      <h4 className="text-sm font-medium mb-1">Detailed Description</h4>
                      <p className="text-sm text-muted-foreground whitespace-pre-wrap">
                        {selectedProject.detailedDescription}
                      </p>
                    </div>
                  )}
                  
                  <div className="pt-4 border-t">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="text-sm font-medium flex items-center gap-2">
                        <FileText className="h-4 w-4" />
                        Standardized Project Document
                      </h4>
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-2"
                        onClick={() => generateDocMutation.mutate(selectedProject.id)}
                        disabled={generateDocMutation.isPending}
                        data-testid="button-generate-doc"
                      >
                        {generateDocMutation.isPending ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        Generate
                      </Button>
                    </div>
                    
                    {generatedDocument && (
                      <div className="space-y-2">
                        <pre className="text-xs bg-muted/50 p-3 rounded-lg overflow-auto max-h-60 whitespace-pre-wrap">
                          {generatedDocument}
                        </pre>
                        <Button variant="secondary" size="sm" className="gap-2" onClick={downloadDocument}>
                          <Download className="h-3.5 w-3.5" />
                          Download Document
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
                
                <DialogFooter className="flex-wrap gap-2">
                  <Button variant="outline" onClick={() => setSelectedProject(null)}>
                    Close
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setSelectedProject(null);
                      openValidationDialog(selectedProject);
                    }}
                    data-testid="button-validate-experience"
                  >
                    <Shield className="h-4 w-4 mr-2" />
                    Validate Experience
                  </Button>
                  <Button onClick={() => editProject(selectedProject)}>
                    <Edit className="h-4 w-4 mr-2" />
                    Edit Project
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>

        <AlertDialog open={showDeleteConfirm !== null} onOpenChange={() => setShowDeleteConfirm(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Project</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to remove this project from your portfolio? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => showDeleteConfirm && deleteProject(showDeleteConfirm)}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Validation Dialog */}
        <Dialog open={!!validationProject} onOpenChange={() => closeValidationDialog()}>
          <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
            {validationProject && (
              <>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <Shield className="h-5 w-5" />
                    Validate Experience
                  </DialogTitle>
                  <DialogDescription>
                    Validate "{validationProject.title}" by requesting a testimonial from your client or uploading supporting documents.
                  </DialogDescription>
                </DialogHeader>

                {/* Validation Status Summary */}
                {validationStatus && (
                  <div className="flex flex-wrap gap-2 py-2 border-b">
                    <Badge
                      className={validationColors[validationProject.validationStatus || "not-validated"]}
                    >
                      {validationProject.validationStatus?.replace("-", " ") || "not validated"}
                    </Badge>
                    {validationStatus.summary.hasApprovedTestimonial && (
                      <Badge variant="outline" className="gap-1 text-green-600 border-green-300">
                        <CheckCircle className="h-3 w-3" />
                        Testimonial Approved
                      </Badge>
                    )}
                    {validationStatus.summary.validDocumentCount > 0 && (
                      <Badge variant="outline" className="gap-1">
                        <FileCheck className="h-3 w-3" />
                        {validationStatus.summary.validDocumentCount} valid doc(s)
                      </Badge>
                    )}
                    {validationStatus.summary.pendingTestimonials > 0 && (
                      <Badge variant="outline" className="gap-1 text-amber-600 border-amber-300">
                        <Clock className="h-3 w-3" />
                        {validationStatus.summary.pendingTestimonials} pending
                      </Badge>
                    )}
                  </div>
                )}

                <Tabs defaultValue="testimonial" className="mt-2">
                  <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="testimonial" className="gap-2">
                      <Mail className="h-4 w-4" />
                      Testimonial
                    </TabsTrigger>
                    <TabsTrigger value="documents" className="gap-2">
                      <FileCheck className="h-4 w-4" />
                      Document Evidence
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="testimonial" className="space-y-4 mt-4">
                    <div className="bg-muted/50 p-4 rounded-lg">
                      <h4 className="font-medium text-sm mb-2 flex items-center gap-2">
                        <Mail className="h-4 w-4" />
                        Request Testimonial
                      </h4>
                      <p className="text-sm text-muted-foreground mb-4">
                        Enter your client's email and name. They will receive an email with a one-click validation button.
                      </p>
                      <div className="space-y-3">
                        <div>
                          <Label htmlFor="clientName">Client Contact Name</Label>
                          <Input
                            id="clientName"
                            placeholder="John Smith"
                            value={testimonialForm.clientName}
                            onChange={(e) => setTestimonialForm({ ...testimonialForm, clientName: e.target.value })}
                            data-testid="input-client-name"
                          />
                        </div>
                        <div>
                          <Label htmlFor="clientEmail">Client Email (institutional/corporate)</Label>
                          <Input
                            id="clientEmail"
                            type="email"
                            placeholder="john@organization.org"
                            value={testimonialForm.clientEmail}
                            onChange={(e) => setTestimonialForm({ ...testimonialForm, clientEmail: e.target.value })}
                            data-testid="input-client-email"
                          />
                          <p className="text-xs text-muted-foreground mt-1">
                            Use an institutional, corporate, or university email for higher credibility.
                          </p>
                        </div>
                        <Button
                          onClick={() => {
                            if (!testimonialForm.clientEmail || !testimonialForm.clientName) {
                              toast({ title: "Please fill in all fields", variant: "destructive" });
                              return;
                            }
                            requestTestimonialMutation.mutate({
                              projectId: validationProject.id,
                              clientEmail: testimonialForm.clientEmail,
                              clientName: testimonialForm.clientName,
                            });
                          }}
                          disabled={requestTestimonialMutation.isPending}
                          className="w-full gap-2"
                          data-testid="button-send-testimonial-request"
                        >
                          {requestTestimonialMutation.isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Send className="h-4 w-4" />
                          )}
                          Send Validation Request
                        </Button>
                      </div>
                    </div>

                    {/* Testimonial History */}
                    {validationStatus && validationStatus.testimonials.length > 0 && (
                      <div className="space-y-2">
                        <h4 className="font-medium text-sm">Testimonial Requests</h4>
                        {validationStatus.testimonials.map((t) => (
                          <div
                            key={t.id}
                            className="flex items-center justify-between p-3 bg-muted/30 rounded-lg text-sm"
                          >
                            <div>
                              <p className="font-medium">{t.clientName}</p>
                              <p className="text-muted-foreground text-xs">{t.clientEmail}</p>
                            </div>
                            <Badge
                              variant="outline"
                              className={
                                t.status === 'validated'
                                  ? 'text-green-600 border-green-300'
                                  : t.status === 'rejected'
                                  ? 'text-red-600 border-red-300'
                                  : t.status === 'pending'
                                  ? 'text-amber-600 border-amber-300'
                                  : 'text-gray-600 border-gray-300'
                              }
                            >
                              {t.status === 'validated' && <CheckCircle className="h-3 w-3 mr-1" />}
                              {t.status === 'rejected' && <XCircle className="h-3 w-3 mr-1" />}
                              {t.status === 'pending' && <Clock className="h-3 w-3 mr-1" />}
                              {t.status}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="documents" className="space-y-4 mt-4">
                    <div className="bg-muted/50 p-4 rounded-lg">
                      <h4 className="font-medium text-sm mb-2 flex items-center gap-2">
                        <FileCheck className="h-4 w-4" />
                        Link Document Evidence
                      </h4>
                      <p className="text-sm text-muted-foreground mb-4">
                        Select a document from your Reference Hub to link as validation evidence.
                        AI will analyze each document for validity.
                      </p>
                      {allDocuments.length > 0 ? (
                        <div className="space-y-3">
                          <div>
                            <Label htmlFor="selectDocument">Select Document</Label>
                            <Select value={selectedDocumentId} onValueChange={setSelectedDocumentId}>
                              <SelectTrigger id="selectDocument" data-testid="select-validation-document">
                                <SelectValue placeholder="Choose a document..." />
                              </SelectTrigger>
                              <SelectContent>
                                {allDocuments.map((doc) => (
                                  <SelectItem key={doc.id} value={doc.id.toString()}>
                                    {doc.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div>
                            <Label htmlFor="documentType">Document Type</Label>
                            <Select value={selectedDocumentType} onValueChange={setSelectedDocumentType}>
                              <SelectTrigger id="documentType" data-testid="select-document-type">
                                <SelectValue placeholder="Select type..." />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="contract">Contract</SelectItem>
                                <SelectItem value="proposal">Proposal</SelectItem>
                                <SelectItem value="report">Report</SelectItem>
                                <SelectItem value="correspondence">Correspondence</SelectItem>
                                <SelectItem value="other">Other</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <Button
                            onClick={() => {
                              if (!selectedDocumentId) {
                                toast({ title: "Please select a document", variant: "destructive" });
                                return;
                              }
                              addValidationDocMutation.mutate({
                                projectId: validationProject.id,
                                documentId: parseInt(selectedDocumentId),
                                documentType: selectedDocumentType,
                              });
                            }}
                            disabled={addValidationDocMutation.isPending || analyzeValidationDocMutation.isPending || !selectedDocumentId}
                            className="w-full gap-2"
                            data-testid="button-add-validation-document"
                          >
                            {addValidationDocMutation.isPending || analyzeValidationDocMutation.isPending ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Plus className="h-4 w-4" />
                            )}
                            Link Document & Analyze
                          </Button>
                        </div>
                      ) : (
                        <div className="p-6 border-2 border-dashed rounded-lg text-center">
                          <AlertCircle className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                          <p className="text-sm text-muted-foreground">
                            No documents available.
                          </p>
                          <p className="text-xs text-muted-foreground mt-1">
                            Upload documents in the Reference Hub first, then link them here.
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <h4 className="font-medium text-sm flex items-center gap-2">
                        Validation Levels
                      </h4>
                      <div className="grid gap-2 text-sm">
                        <div className="flex items-center gap-2 p-2 bg-green-50 dark:bg-green-900/20 rounded">
                          <ShieldCheck className="h-4 w-4 text-green-600" />
                          <span className="font-medium text-green-700 dark:text-green-400">Validated:</span>
                          <span className="text-muted-foreground">Email testimonial OR 3+ valid documents</span>
                        </div>
                        <div className="flex items-center gap-2 p-2 bg-amber-50 dark:bg-amber-900/20 rounded">
                          <Shield className="h-4 w-4 text-amber-600" />
                          <span className="font-medium text-amber-700 dark:text-amber-400">Semi-Validated:</span>
                          <span className="text-muted-foreground">1-2 valid documents</span>
                        </div>
                        <div className="flex items-center gap-2 p-2 bg-gray-50 dark:bg-gray-800/50 rounded">
                          <ShieldOff className="h-4 w-4 text-gray-500" />
                          <span className="font-medium text-gray-600 dark:text-gray-400">Not Validated:</span>
                          <span className="text-muted-foreground">No evidence provided</span>
                        </div>
                      </div>
                    </div>

                    {/* Document Evidence History */}
                    {validationStatus && validationStatus.documents.length > 0 && (
                      <div className="space-y-2">
                        <h4 className="font-medium text-sm">Uploaded Evidence</h4>
                        {validationStatus.documents.map((d) => (
                          <div
                            key={d.id}
                            className="flex items-center justify-between p-3 bg-muted/30 rounded-lg text-sm"
                          >
                            <div className="flex items-center gap-2">
                              <FileText className="h-4 w-4" />
                              <span>{d.documentType || 'Document'}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              {d.analysisStatus === 'completed' && (
                                <Badge
                                  variant="outline"
                                  className={d.isValidEvidence ? 'text-green-600 border-green-300' : 'text-red-600 border-red-300'}
                                >
                                  {d.isValidEvidence ? 'Valid' : 'Invalid'}
                                  {d.confidenceScore && ` (${d.confidenceScore}%)`}
                                </Badge>
                              )}
                              {d.analysisStatus === 'pending' && (
                                <Badge variant="outline" className="text-amber-600 border-amber-300">
                                  Pending Analysis
                                </Badge>
                              )}
                              {d.analysisStatus === 'analyzing' && (
                                <Badge variant="outline" className="text-blue-600 border-blue-300">
                                  <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                                  Analyzing...
                                </Badge>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </TabsContent>
                </Tabs>

                <DialogFooter className="mt-4">
                  <Button variant="outline" onClick={closeValidationDialog}>
                    Close
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </ScrollArea>
  );
}
