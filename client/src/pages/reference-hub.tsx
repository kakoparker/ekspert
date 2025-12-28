import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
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
  FolderOpen,
  Trash2,
  Upload,
  FileText,
  File,
  Image as ImageIcon,
  Download,
  Eye,
  MoreVertical,
  FolderPlus,
  Loader2,
  Sparkles,
  Brain,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface ReferenceSection {
  id: number;
  companyId: number;
  title: string;
  description: string | null;
  sortOrder: number | null;
  createdAt: string;
}

interface Document {
  id: number;
  companyId: number;
  name: string;
  type: string;
  category: string | null;
  url: string | null;
  size: string | null;
  content: string | null;
  aiSummary: string | null;
  metadata: Record<string, unknown> | null;
  isProcessed: boolean | null;
  createdAt: string;
  updatedAt: string;
}

const fileTypeIcons: Record<string, typeof FileText> = {
  pdf: FileText,
  docx: FileText,
  doc: FileText,
  xlsx: FileText,
  xls: FileText,
  png: ImageIcon,
  jpg: ImageIcon,
  jpeg: ImageIcon,
  gif: ImageIcon,
  txt: FileText,
  default: File,
};

function getFileIcon(type: string) {
  return fileTypeIcons[type.toLowerCase()] || fileTypeIcons.default;
}

function formatFileSize(bytes: string | null): string {
  if (!bytes) return "";
  const num = parseInt(bytes);
  if (isNaN(num)) return bytes;
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

interface SectionContentProps {
  section: ReferenceSection;
  onUpload: () => void;
  uploadingToSection: number | null;
  isUploading: boolean;
  onDeleteSection: () => void;
}

function SectionContent({ section, onUpload, uploadingToSection, isUploading, onDeleteSection }: SectionContentProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [isAnalyzing, setIsAnalyzing] = useState<number | null>(null);

  const { data: sectionDocs = [], isLoading } = useQuery<Document[]>({
    queryKey: ["/api/reference-sections", section.id, "documents"],
    queryFn: async () => {
      const response = await fetch(`/api/reference-sections/${section.id}/documents`);
      if (!response.ok) throw new Error("Failed to fetch documents");
      return response.json();
    },
  });

  const deleteDocumentMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/documents/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/reference-sections", section.id, "documents"] });
      toast({ title: "Document removed" });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const analyzeDocumentMutation = useMutation({
    mutationFn: async (id: number) => {
      const response = await apiRequest("POST", `/api/documents/${id}/analyze`, {});
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/reference-sections", section.id, "documents"] });
      toast({ 
        title: "Document analyzed", 
        description: data.analysis?.summary ? "AI summary generated successfully" : "Analysis complete"
      });
      setIsAnalyzing(null);
    },
    onError: (error: Error) => {
      toast({ title: "Analysis failed", description: error.message, variant: "destructive" });
      setIsAnalyzing(null);
    },
  });

  const handleAnalyzeDocument = (docId: number) => {
    setIsAnalyzing(docId);
    analyzeDocumentMutation.mutate(docId);
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-32" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-32 w-full" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card data-testid={`card-section-${section.id}`}>
      <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2" data-testid={`text-section-title-${section.id}`}>
            <FolderOpen className="h-5 w-5 text-primary" />
            {section.title}
          </CardTitle>
          <CardDescription data-testid={`text-section-description-${section.id}`}>
            {section.description || `${sectionDocs.length} document${sectionDocs.length !== 1 ? "s" : ""}`}
          </CardDescription>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={onUpload}
            className="gap-2"
            disabled={isUploading && uploadingToSection === section.id}
            data-testid={`button-upload-${section.id}`}
          >
            {isUploading && uploadingToSection === section.id ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            Upload Files
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" data-testid={`button-section-menu-${section.id}`}>
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                className="text-destructive"
                onClick={onDeleteSection}
                data-testid={`button-delete-section-${section.id}`}
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete Section
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </CardHeader>
      <CardContent>
        {sectionDocs.length === 0 ? (
          <div
            className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-12 text-center cursor-pointer hover:border-primary/50 transition-colors"
            onClick={onUpload}
            data-testid={`dropzone-${section.id}`}
          >
            <Upload className="h-12 w-12 mx-auto mb-4 text-muted-foreground/50" />
            <h4 className="font-medium mb-1">Drop files here or click to upload</h4>
            <p className="text-sm text-muted-foreground">
              Supports PDF, DOCX, XLSX, PNG, JPG, TXT
            </p>
            <p className="text-xs text-muted-foreground mt-2">
              Documents will be analyzed by AI for searchable summaries
            </p>
          </div>
        ) : (
          <div className="space-y-3" data-testid={`list-documents-${section.id}`}>
            {sectionDocs.map((doc) => {
              const Icon = getFileIcon(doc.type);
              const isDocAnalyzing = isAnalyzing === doc.id;
              return (
                <div
                  key={doc.id}
                  className="flex flex-col gap-2 p-4 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors group"
                  data-testid={`doc-row-${doc.id}`}
                >
                  <div className="flex items-center gap-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary flex-shrink-0">
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate" data-testid={`text-doc-name-${doc.id}`}>
                        {doc.name}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <Badge variant="outline" className="text-xs uppercase" data-testid={`badge-doc-type-${doc.id}`}>
                          {doc.type}
                        </Badge>
                        {doc.size && (
                          <span className="text-xs text-muted-foreground" data-testid={`text-doc-size-${doc.id}`}>
                            {formatFileSize(doc.size)}
                          </span>
                        )}
                        {doc.isProcessed ? (
                          <Badge variant="secondary" className="text-xs gap-1" data-testid={`badge-doc-analyzed-${doc.id}`}>
                            <Brain className="h-3 w-3" />
                            AI Analyzed
                          </Badge>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-6 text-xs gap-1"
                            onClick={() => handleAnalyzeDocument(doc.id)}
                            disabled={isDocAnalyzing}
                            data-testid={`button-analyze-${doc.id}`}
                          >
                            {isDocAnalyzing ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Sparkles className="h-3 w-3" />
                            )}
                            Analyze with AI
                          </Button>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      {doc.url && (
                        <>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => window.open(doc.url!, "_blank")}
                            data-testid={`button-view-doc-${doc.id}`}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            asChild
                          >
                            <a href={doc.url} download={doc.name} data-testid={`button-download-doc-${doc.id}`}>
                              <Download className="h-4 w-4" />
                            </a>
                          </Button>
                        </>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => deleteDocumentMutation.mutate(doc.id)}
                        data-testid={`button-delete-doc-${doc.id}`}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                  
                  {doc.aiSummary && (
                    <div className="ml-14 p-3 bg-background/50 rounded-md border border-border/50" data-testid={`text-doc-summary-${doc.id}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <Brain className="h-3 w-3 text-primary" />
                        <span className="text-xs font-medium text-muted-foreground">AI Summary</span>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {doc.aiSummary}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function ReferenceHub() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isAddSectionOpen, setIsAddSectionOpen] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState("");
  const [newSectionDescription, setNewSectionDescription] = useState("");
  const [uploadingToSection, setUploadingToSection] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<string>("");

  const { data: sections = [], isLoading: sectionsLoading } = useQuery<ReferenceSection[]>({
    queryKey: ["/api/reference-sections"],
  });

  const createSectionMutation = useMutation({
    mutationFn: async (data: { title: string; description?: string }) => {
      const response = await apiRequest("POST", "/api/reference-sections", data);
      return response.json();
    },
    onSuccess: (newSection) => {
      queryClient.invalidateQueries({ queryKey: ["/api/reference-sections"] });
      toast({ title: "Section created" });
      setNewSectionTitle("");
      setNewSectionDescription("");
      setIsAddSectionOpen(false);
      setActiveTab(newSection.id.toString());
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const deleteSectionMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/reference-sections/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/reference-sections"] });
      toast({ title: "Section removed" });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const uploadDocumentMutation = useMutation({
    mutationFn: async (data: { name: string; type: string; content: string; category: string; sectionId: number }) => {
      const response = await apiRequest("POST", "/api/documents", data);
      return response.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/reference-sections", variables.sectionId, "documents"] });
      toast({ title: "Document uploaded" });
    },
    onError: (error: Error) => {
      toast({ title: "Upload failed", description: error.message, variant: "destructive" });
    },
  });

  const handleAddSection = () => {
    if (!newSectionTitle.trim()) {
      toast({
        title: "Section name required",
        variant: "destructive",
      });
      return;
    }

    createSectionMutation.mutate({
      title: newSectionTitle.trim(),
      description: newSectionDescription.trim() || undefined,
    });
  };

  const handleFileUpload = (sectionId: number) => {
    setUploadingToSection(sectionId);
    fileInputRef.current?.click();
  };

  const processFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || uploadingToSection === null) return;

    const section = sections.find(s => s.id === uploadingToSection);
    if (!section) return;

    for (const file of Array.from(files)) {
      const extension = file.name.split(".").pop()?.toLowerCase() || "unknown";
      const content = await file.text();
      
      await uploadDocumentMutation.mutateAsync({
        name: file.name,
        type: extension,
        content,
        category: section.title.toLowerCase().replace(/\s+/g, '-'),
        sectionId: uploadingToSection,
      });
    }

    setUploadingToSection(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  if (sectionsLoading) {
    return (
      <ScrollArea className="h-full">
        <div className="p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-2">
              <Skeleton className="h-8 w-48" />
              <Skeleton className="h-4 w-64" />
            </div>
            <Skeleton className="h-10 w-32" />
          </div>
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </ScrollArea>
    );
  }

  return (
    <ScrollArea className="h-full">
      <div className="p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={processFiles}
          className="hidden"
          accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.gif,.txt"
          data-testid="input-file-upload"
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold text-foreground" data-testid="text-page-title">
              Reference Hub
            </h1>
            <p className="text-sm text-muted-foreground mt-1" data-testid="text-page-description">
              Organize and manage your company documents with AI-powered analysis
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(uploadDocumentMutation.isPending || createSectionMutation.isPending) && (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            )}
            <Dialog open={isAddSectionOpen} onOpenChange={setIsAddSectionOpen}>
              <DialogTrigger asChild>
                <Button className="gap-2" data-testid="button-add-section">
                  <FolderPlus className="h-4 w-4" />
                  Add Section
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle data-testid="text-section-dialog-title">Create New Section</DialogTitle>
                  <DialogDescription>
                    Create a new section to organize your documents. Documents uploaded to this section will be analyzed by AI.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="sectionTitle">Section Name</Label>
                    <Input
                      id="sectionTitle"
                      placeholder="e.g., Contracts, Certifications..."
                      value={newSectionTitle}
                      onChange={(e) => setNewSectionTitle(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleAddSection()}
                      data-testid="input-section-title"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="sectionDescription">Description (optional)</Label>
                    <Textarea
                      id="sectionDescription"
                      placeholder="Describe the type of documents in this section..."
                      value={newSectionDescription}
                      onChange={(e) => setNewSectionDescription(e.target.value)}
                      className="min-h-[80px] resize-none"
                      data-testid="input-section-description"
                    />
                  </div>
                </div>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="outline" data-testid="button-cancel-section">Cancel</Button>
                  </DialogClose>
                  <Button 
                    onClick={handleAddSection} 
                    disabled={createSectionMutation.isPending}
                    data-testid="button-create-section"
                  >
                    {createSectionMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                    Create Section
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {sections.length === 0 ? (
          <Card className="text-center py-16" data-testid="empty-reference-hub">
            <CardContent>
              <FolderOpen className="h-16 w-16 mx-auto mb-4 text-muted-foreground/50" />
              <h3 className="text-lg font-medium mb-2">No document sections</h3>
              <p className="text-sm text-muted-foreground mb-6">
                Create sections to organize your company documents
              </p>
              <Button
                onClick={() => setIsAddSectionOpen(true)}
                className="gap-2"
                data-testid="button-add-first-section"
              >
                <FolderPlus className="h-4 w-4" />
                Create First Section
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Tabs value={activeTab || sections[0]?.id.toString()} onValueChange={setActiveTab}>
            <div className="flex items-center gap-4 overflow-x-auto pb-2">
              <TabsList className="h-auto p-1" data-testid="tabs-sections">
                {sections.map((section) => (
                  <TabsTrigger
                    key={section.id}
                    value={section.id.toString()}
                    className="gap-2 data-[state=active]:bg-background"
                    data-testid={`tab-section-${section.id}`}
                  >
                    <FolderOpen className="h-4 w-4" />
                    {section.title}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>

            {sections.map((section) => (
              <TabsContent key={section.id} value={section.id.toString()} className="mt-6">
                <SectionContent
                  section={section}
                  onUpload={() => handleFileUpload(section.id)}
                  uploadingToSection={uploadingToSection}
                  isUploading={uploadDocumentMutation.isPending}
                  onDeleteSection={() => deleteSectionMutation.mutate(section.id)}
                />
              </TabsContent>
            ))}
          </Tabs>
        )}
      </div>
    </ScrollArea>
  );
}
