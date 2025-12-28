import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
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
  Users,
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
  X,
  User,
  FlaskConical,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

interface TeamMember {
  id: number;
  name: string;
  role: string;
  summary: string | null;
  email: string | null;
  location: string | null;
  yearsExperience: number | null;
  imageUrl: string | null;
  cvUrl: string | null;
}

interface ExtractedCV {
  name: string;
  role: string;
  summary: string;
  email?: string;
  location?: string;
  yearsExperience?: number;
  skills?: string[];
}

const SAMPLE_TEAM_DATA = [
  {
    name: "Daniel Homorodean",
    role: "CEO",
    summary: "Founder and CEO of ARXIA with extensive experience in digital transformation, e-government strategies, and public sector modernization. Leading digital development projects across Europe, Africa, and Latin America.",
    email: "daniel.homorodean@arxia.com",
    location: "Cluj-Napoca, Romania",
  },
  {
    name: "Carlos Parker",
    role: "Head of International Growth",
    summary: "Leading ARXIA's international expansion initiatives with focus on Latin American markets. Expert in strategic partnerships and business development for digital government solutions.",
    email: "carlos.parker@arxia.com",
    location: "Santiago, Chile",
  },
  {
    name: "Grace Labong",
    role: "Business Development Manager - Africa",
    summary: "Managing ARXIA's business development activities across the African continent. Specialized in government digital transformation projects and stakeholder engagement in developing markets.",
    email: "grace.labong@arxia.com",
    location: "Kampala, Uganda",
  },
];

export default function Team() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const bulkFileInputRef = useRef<HTMLInputElement>(null);
  
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null);
  const [memberForm, setMemberForm] = useState({
    name: "",
    role: "",
    summary: "",
    email: "",
    location: "",
    imageUrl: "",
  });
  
  const [isBuildWithAIOpen, setIsBuildWithAIOpen] = useState(false);
  const [uploadedCVs, setUploadedCVs] = useState<Array<{ fileName: string; content: string }>>([]);
  const [extractionResults, setExtractionResults] = useState<Array<{
    success: boolean;
    fileName: string;
    member?: TeamMember;
    extracted?: ExtractedCV;
    error?: string;
  }>>([]);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<number | null>(null);

  const { data: teamMembers = [], isLoading } = useQuery<TeamMember[]>({
    queryKey: ["/api/team"],
  });

  const createMemberMutation = useMutation({
    mutationFn: async (data: Partial<TeamMember>) => {
      const response = await apiRequest("POST", "/api/team", data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/team"] });
      toast({ title: "Team member added" });
      resetForm();
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const updateMemberMutation = useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Partial<TeamMember> }) => {
      const response = await apiRequest("PATCH", `/api/team/${id}`, data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/team"] });
      toast({ title: "Team member updated" });
      resetForm();
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const deleteMemberMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/team/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/team"] });
      toast({ title: "Team member removed" });
      if (selectedMember) setSelectedMember(null);
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const extractCVMutation = useMutation({
    mutationFn: async (data: { fileName: string; content: string }) => {
      const response = await apiRequest("POST", "/api/ai/extract-cv", data);
      return response.json();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/team"] });
      toast({ title: `Team member "${data.extracted.name}" added from CV` });
    },
    onError: (error: Error) => {
      toast({ title: "CV extraction failed", description: error.message, variant: "destructive" });
    },
  });

  const bulkExtractMutation = useMutation({
    mutationFn: async (files: Array<{ fileName: string; content: string }>) => {
      const response = await apiRequest("POST", "/api/ai/extract-cvs-bulk", { files });
      return response.json();
    },
    onSuccess: (data) => {
      setExtractionResults(data.results);
      queryClient.invalidateQueries({ queryKey: ["/api/team"] });
      const successCount = data.results.filter((r: { success: boolean }) => r.success).length;
      toast({ 
        title: `${successCount} team member(s) added`, 
        description: `Processed ${data.results.length} CVs` 
      });
    },
    onError: (error: Error) => {
      toast({ title: "Bulk extraction failed", description: error.message, variant: "destructive" });
    },
  });

  const handleSubmit = () => {
    if (!memberForm.name.trim() || !memberForm.role.trim()) {
      toast({
        title: "Required fields missing",
        description: "Please enter both name and role.",
        variant: "destructive",
      });
      return;
    }

    const data = {
      name: memberForm.name,
      role: memberForm.role,
      summary: memberForm.summary || undefined,
      email: memberForm.email || undefined,
      location: memberForm.location || undefined,
    };

    if (editingMember) {
      updateMemberMutation.mutate({ id: editingMember.id, data });
    } else {
      createMemberMutation.mutate(data);
    }
  };

  const resetForm = () => {
    setMemberForm({ name: "", role: "", summary: "", email: "", location: "", imageUrl: "" });
    setEditingMember(null);
    setIsDialogOpen(false);
  };

  const editMember = (member: TeamMember) => {
    setEditingMember(member);
    setMemberForm({
      name: member.name,
      role: member.role,
      summary: member.summary || "",
      email: member.email || "",
      location: member.location || "",
      imageUrl: member.imageUrl || "",
    });
    setIsDialogOpen(true);
  };

  const deleteMember = (memberId: number) => {
    deleteMemberMutation.mutate(memberId);
    setShowDeleteConfirm(null);
  };

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const handleSingleCVUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const content = await file.text();
    extractCVMutation.mutate({ fileName: file.name, content });
    
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleBulkCVUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) return;

    const cvFiles: Array<{ fileName: string; content: string }> = [];
    for (const file of Array.from(files)) {
      const content = await file.text();
      cvFiles.push({ fileName: file.name, content });
    }
    setUploadedCVs(cvFiles);
    
    if (bulkFileInputRef.current) {
      bulkFileInputRef.current.value = "";
    }
  };

  const processBulkCVs = () => {
    if (uploadedCVs.length === 0) {
      toast({ title: "No CVs to process", variant: "destructive" });
      return;
    }
    bulkExtractMutation.mutate(uploadedCVs);
  };

  const clearBulkUpload = () => {
    setUploadedCVs([]);
    setExtractionResults([]);
  };

  const loadSampleData = async () => {
    try {
      for (const member of SAMPLE_TEAM_DATA) {
        await createMemberMutation.mutateAsync(member);
      }
      toast({ title: "Sample data loaded", description: "Arxia team members have been added for testing" });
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
          accept=".txt,.pdf,.doc,.docx"
          onChange={handleSingleCVUpload}
          className="hidden"
          data-testid="input-single-cv"
        />
        <input
          ref={bulkFileInputRef}
          type="file"
          multiple
          accept=".txt,.pdf,.doc,.docx"
          onChange={handleBulkCVUpload}
          className="hidden"
          data-testid="input-bulk-cv"
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-semibold text-foreground" data-testid="text-page-title">
              Core Team
            </h1>
            <p className="text-sm text-muted-foreground mt-1" data-testid="text-page-description">
              Manage your team's profiles and expertise
            </p>
          </div>
          <div className="flex gap-2 items-center flex-wrap">
            {(createMemberMutation.isPending || updateMemberMutation.isPending || extractCVMutation.isPending) && (
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            )}
            
            <Button
              variant="outline"
              className="gap-2"
              onClick={loadSampleData}
              disabled={createMemberMutation.isPending}
              data-testid="button-load-sample-data"
            >
              <FlaskConical className="h-4 w-4" />
              Load Sample Data
            </Button>
            
            <Dialog open={isBuildWithAIOpen} onOpenChange={(open) => {
              setIsBuildWithAIOpen(open);
              if (!open) clearBulkUpload();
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
                    Add Team Members from CVs
                  </DialogTitle>
                  <DialogDescription>
                    Upload CVs to automatically extract team member profiles. The AI will create professional summaries from each CV.
                  </DialogDescription>
                </DialogHeader>
                
                <div className="space-y-4 py-4">
                  <div
                    className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-8 text-center cursor-pointer hover:border-primary/50 transition-colors"
                    onClick={() => bulkFileInputRef.current?.click()}
                    data-testid="dropzone-cvs"
                  >
                    <Upload className="h-10 w-10 mx-auto mb-3 text-muted-foreground/50" />
                    <p className="font-medium">Click to upload CVs</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Upload one or more CV files (PDF, DOC, TXT)
                    </p>
                  </div>
                  
                  {uploadedCVs.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label>Uploaded CVs ({uploadedCVs.length})</Label>
                        <Button variant="ghost" size="sm" onClick={clearBulkUpload}>
                          Clear All
                        </Button>
                      </div>
                      <div className="max-h-40 overflow-y-auto space-y-2">
                        {uploadedCVs.map((cv, index) => (
                          <div key={index} className="flex items-center justify-between p-2 bg-muted/50 rounded-md">
                            <div className="flex items-center gap-2">
                              <FileText className="h-4 w-4 text-muted-foreground" />
                              <span className="text-sm truncate">{cv.fileName}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  {extractionResults.length > 0 && (
                    <div className="space-y-2">
                      <Label>Extraction Results</Label>
                      <div className="max-h-40 overflow-y-auto space-y-2">
                        {extractionResults.map((result, index) => (
                          <div key={index} className={`flex items-center justify-between p-2 rounded-md ${result.success ? 'bg-green-50 dark:bg-green-950/30' : 'bg-red-50 dark:bg-red-950/30'}`}>
                            <div className="flex items-center gap-2">
                              {result.success ? (
                                <CheckCircle2 className="h-4 w-4 text-green-500" />
                              ) : (
                                <X className="h-4 w-4 text-red-500" />
                              )}
                              <span className="text-sm">
                                {result.success ? result.extracted?.name : result.fileName}
                              </span>
                            </div>
                            {result.success && (
                              <Badge variant="outline" className="text-xs">{result.extracted?.role}</Badge>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  <Button
                    onClick={processBulkCVs}
                    disabled={uploadedCVs.length === 0 || bulkExtractMutation.isPending}
                    className="w-full gap-2"
                    data-testid="button-process-cvs"
                  >
                    {bulkExtractMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    Process {uploadedCVs.length} CV{uploadedCVs.length !== 1 ? 's' : ''}
                  </Button>
                </div>
                
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="outline">Close</Button>
                  </DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            
            <Button
              variant="outline"
              className="gap-2"
              onClick={() => fileInputRef.current?.click()}
              disabled={extractCVMutation.isPending}
              data-testid="button-quick-add-cv"
            >
              {extractCVMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              Quick Add CV
            </Button>
            
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button
                  className="gap-2"
                  onClick={() => {
                    setEditingMember(null);
                    setMemberForm({ name: "", role: "", summary: "", email: "", location: "", imageUrl: "" });
                  }}
                  data-testid="button-add-member"
                >
                  <Plus className="h-4 w-4" />
                  Add Manually
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle data-testid="text-member-dialog-title">
                    {editingMember ? "Edit Team Member" : "Add Team Member"}
                  </DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="memberName">Name *</Label>
                    <Input
                      id="memberName"
                      placeholder="Full name"
                      value={memberForm.name}
                      onChange={(e) =>
                        setMemberForm({ ...memberForm, name: e.target.value })
                      }
                      data-testid="input-member-name"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="memberRole">Role *</Label>
                    <Input
                      id="memberRole"
                      placeholder="Job title or role"
                      value={memberForm.role}
                      onChange={(e) =>
                        setMemberForm({ ...memberForm, role: e.target.value })
                      }
                      data-testid="input-member-role"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="memberEmail">Email</Label>
                    <Input
                      id="memberEmail"
                      type="email"
                      placeholder="email@example.com"
                      value={memberForm.email}
                      onChange={(e) =>
                        setMemberForm({ ...memberForm, email: e.target.value })
                      }
                      data-testid="input-member-email"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="memberLocation">Location</Label>
                    <Input
                      id="memberLocation"
                      placeholder="City, Country"
                      value={memberForm.location}
                      onChange={(e) =>
                        setMemberForm({ ...memberForm, location: e.target.value })
                      }
                      data-testid="input-member-location"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="memberSummary">Bio / Summary</Label>
                    <Textarea
                      id="memberSummary"
                      placeholder="Brief professional summary..."
                      value={memberForm.summary}
                      onChange={(e) =>
                        setMemberForm({ ...memberForm, summary: e.target.value })
                      }
                      className="min-h-[100px] resize-none"
                      data-testid="input-member-summary"
                    />
                  </div>
                </div>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="outline" data-testid="button-cancel-member">Cancel</Button>
                  </DialogClose>
                  <Button 
                    onClick={handleSubmit} 
                    disabled={createMemberMutation.isPending || updateMemberMutation.isPending}
                    data-testid="button-save-member"
                  >
                    {(createMemberMutation.isPending || updateMemberMutation.isPending) ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4 mr-2" />
                    )}
                    {editingMember ? "Update" : "Add"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {teamMembers.length === 0 ? (
          <Card className="text-center py-16" data-testid="empty-team">
            <CardContent>
              <Users className="h-16 w-16 mx-auto mb-4 text-muted-foreground/50" />
              <h3 className="text-lg font-medium mb-2">No team members yet</h3>
              <p className="text-sm text-muted-foreground mb-6">
                Add your core team to showcase their expertise and experience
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
                  data-testid="button-add-first-member"
                >
                  <Plus className="h-4 w-4" />
                  Add Manually
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" data-testid="list-team-members">
            {teamMembers.map((member) => (
              <Card
                key={member.id}
                className="group cursor-pointer hover-elevate transition-all"
                onClick={() => setSelectedMember(member)}
                data-testid={`card-member-${member.id}`}
              >
                <CardContent className="p-6">
                  <div className="flex items-start gap-4">
                    <Avatar className="h-16 w-16 flex-shrink-0 border-2 border-border">
                      <AvatarImage src={member.imageUrl || undefined} alt={member.name} />
                      <AvatarFallback className="text-lg bg-primary/10 text-primary">
                        {getInitials(member.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0 overflow-hidden">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <h3 className="font-semibold text-base truncate" data-testid={`text-member-name-${member.id}`}>
                            {member.name}
                          </h3>
                          <p className="text-sm text-primary font-medium" data-testid={`text-member-role-${member.id}`}>
                            {member.role}
                          </p>
                        </div>
                        <div className="flex gap-1 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation();
                              editMember(member);
                            }}
                            data-testid={`button-edit-member-${member.id}`}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation();
                              setShowDeleteConfirm(member.id);
                            }}
                            data-testid={`button-delete-member-${member.id}`}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </div>
                      {member.location && (
                        <p className="text-xs text-muted-foreground mt-1">{member.location}</p>
                      )}
                      {member.yearsExperience && (
                        <Badge variant="secondary" className="mt-2 text-xs">
                          {member.yearsExperience}+ years exp
                        </Badge>
                      )}
                    </div>
                  </div>
                  {member.summary && (
                    <p className="text-sm text-muted-foreground mt-4 line-clamp-3" data-testid={`text-member-summary-${member.id}`}>
                      {member.summary}
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <Dialog open={!!selectedMember} onOpenChange={() => setSelectedMember(null)}>
          <DialogContent className="sm:max-w-lg">
            {selectedMember && (
              <>
                <DialogHeader>
                  <div className="flex items-center gap-4">
                    <Avatar className="h-20 w-20 border-2 border-border">
                      <AvatarImage src={selectedMember.imageUrl || undefined} alt={selectedMember.name} />
                      <AvatarFallback className="text-2xl bg-primary/10 text-primary">
                        {getInitials(selectedMember.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <DialogTitle className="text-xl" data-testid="text-selected-member-name">
                        {selectedMember.name}
                      </DialogTitle>
                      <p className="text-primary font-medium" data-testid="text-selected-member-role">
                        {selectedMember.role}
                      </p>
                      {selectedMember.location && (
                        <p className="text-sm text-muted-foreground">{selectedMember.location}</p>
                      )}
                    </div>
                  </div>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  {selectedMember.summary && (
                    <div>
                      <h4 className="text-sm font-medium mb-2">Biography</h4>
                      <p className="text-sm text-muted-foreground" data-testid="text-selected-member-summary">
                        {selectedMember.summary}
                      </p>
                    </div>
                  )}
                  
                  <div className="flex flex-wrap gap-2">
                    {selectedMember.email && (
                      <Badge variant="outline" className="gap-1">
                        <User className="h-3 w-3" />
                        {selectedMember.email}
                      </Badge>
                    )}
                    {selectedMember.yearsExperience && (
                      <Badge variant="secondary">
                        {selectedMember.yearsExperience}+ years experience
                      </Badge>
                    )}
                  </div>
                  
                  {selectedMember.cvUrl && (
                    <div>
                      <h4 className="text-sm font-medium mb-2 flex items-center gap-2">
                        <FileText className="h-4 w-4" />
                        CV / Resume
                      </h4>
                      <Button variant="outline" className="gap-2" asChild>
                        <a href={selectedMember.cvUrl} download>
                          <Download className="h-4 w-4" />
                          Download CV
                        </a>
                      </Button>
                    </div>
                  )}
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setSelectedMember(null)} data-testid="button-close-member-detail">
                    Close
                  </Button>
                  <Button onClick={() => editMember(selectedMember)} data-testid="button-edit-selected-member">
                    <Edit className="h-4 w-4 mr-2" />
                    Edit Profile
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>

        <AlertDialog open={showDeleteConfirm !== null} onOpenChange={() => setShowDeleteConfirm(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Team Member</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to remove this team member? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => showDeleteConfirm && deleteMember(showDeleteConfirm)}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </ScrollArea>
  );
}
