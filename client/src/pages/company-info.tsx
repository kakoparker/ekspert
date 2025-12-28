import { useState, useRef, useEffect, useCallback } from "react";
import { useProfile } from "@/lib/profile-context";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  Building2,
  Mail,
  Phone,
  MapPin,
  Globe,
  Plus,
  X,
  Briefcase,
  Package,
  Trash2,
  Edit,
  Save,
  Sparkles,
  Loader2,
  Upload,
  FileText,
  Link as LinkIcon,
  Wand2,
  CheckCircle2,
  FlaskConical,
} from "lucide-react";
import { type ServiceProduct, createNode } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

interface ExtractedCompanyInfo {
  name?: string;
  legalName?: string;
  description?: string;
  contactEmail?: string;
  phone?: string;
  address?: string;
  countries?: string;
  taxId?: string;
  expertise?: string[];
  industries?: string[];
  services?: Array<{ title: string; description: string; type: 'service' | 'product' }>;
}

const SAMPLE_COMPANY_DATA = {
  name: "ARXIA",
  legalName: "Arxia SRL",
  description: "ARXIA is a Digital Transformation Company that aims to transform countries, governments and industries using technology. We provide expertise and solutions in Digital Government, Digital Development, Digital Public Infrastructure (DPI), and Digital Goods. We combine consulting, software engineering, and capacity building to help governments, international organizations, and national industries to build secure, scalable, interoperable, and standards-based solutions that improve service delivery and institutional efficiency in Europe, Africa, and Latin America.",
  contactEmail: "daniel.homorodean@arxia.com",
  phone: "+40 744 399 015",
  address: "Str. Tipografiei 28, 400101, Cluj-Napoca, Romania",
  countries: "Romania, Chile, Rwanda, Senegal, Ethiopia, Uganda, Peru, Burundi, Somalia, Central African Republic, Zambia, Tunisia",
  taxId: "RO-12345678",
  mainExpertise: [
    "eGovernment strategies & eServices",
    "Standardization of government portals",
    "E-procurement optimization",
    "E-invoicing & CTCs policies",
    "AI for Government Services",
    "Interoperability frameworks",
    "Data governance & standardization",
    "Technical standards development",
  ],
  industries: [
    "Public Sector & Governance",
    "Mining & Natural Resources",
    "Financial Sector",
    "Public Health",
    "Education",
    "Digital Ecosystem",
    "Tech Diplomacy",
  ],
  services: [
    { title: "Digital Public Infrastructure", description: "Design and implement top-of-the-line e-services, AI-powered solutions, process automation, and intelligent document processing.", type: "service" as const },
    { title: "Capacity Building", description: "Equipping teams with essential skills and knowledge through tailored programs and workshops.", type: "service" as const },
    { title: "Roadmapping", description: "Developing clear, strategic paths and detailed plans to guide projects from conception to execution.", type: "service" as const },
    { title: "Government Communications", description: "Multi-channel communication solutions including standardized web portals, AI agents, chatbots, and virtual rooms.", type: "service" as const },
    { title: "e-Financial Systems", description: "Expert implementation for national and local financial systems including e-Procurement and e-Invoicing.", type: "service" as const },
  ],
};

export default function CompanyInfo() {
  const { profile, updateProfile, isLoading, isPending } = useProfile();
  const { toast } = useToast();
  const [newExpertise, setNewExpertise] = useState("");
  const [newIndustry, setNewIndustry] = useState("");
  const [isServiceDialogOpen, setIsServiceDialogOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceProduct | null>(null);
  const [serviceForm, setServiceForm] = useState({
    title: "",
    description: "",
    type: "service" as "service" | "product",
  });
  
  const [isBuildWithAIOpen, setIsBuildWithAIOpen] = useState(false);
  const [buildMethod, setBuildMethod] = useState<"documents" | "webpage">("documents");
  const [webpageUrl, setWebpageUrl] = useState("");
  const [uploadedFiles, setUploadedFiles] = useState<Array<{ name: string; content: string }>>([]);
  const [extractedData, setExtractedData] = useState<ExtractedCompanyInfo | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showUnsavedWarning, setShowUnsavedWarning] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<(() => void) | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const extractFromDocumentsMutation = useMutation({
    mutationFn: async (documents: Array<{ name: string; content: string }>) => {
      const response = await apiRequest("POST", "/api/ai/extract-company", { documents });
      return response.json() as Promise<ExtractedCompanyInfo>;
    },
    onSuccess: (data) => {
      setExtractedData(data);
      toast({ title: "Information extracted successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Extraction failed", description: error.message, variant: "destructive" });
    },
  });

  const extractFromWebpageMutation = useMutation({
    mutationFn: async ({ url, content }: { url: string; content: string }) => {
      const response = await apiRequest("POST", "/api/ai/extract-webpage", { url, content });
      return response.json() as Promise<ExtractedCompanyInfo>;
    },
    onSuccess: (data) => {
      setExtractedData(data);
      toast({ title: "Information extracted from webpage" });
    },
    onError: (error: Error) => {
      toast({ title: "Extraction failed", description: error.message, variant: "destructive" });
    },
  });

  const handleInputChange = (field: string, value: string) => {
    setHasUnsavedChanges(true);
    updateProfile({ [field]: value });
  };

  const addExpertise = () => {
    if (newExpertise.trim() && !profile.mainExpertise.includes(newExpertise.trim())) {
      setHasUnsavedChanges(true);
      updateProfile({
        mainExpertise: [...profile.mainExpertise, newExpertise.trim()],
      });
      setNewExpertise("");
    }
  };

  const removeExpertise = (expertise: string) => {
    setHasUnsavedChanges(true);
    updateProfile({
      mainExpertise: profile.mainExpertise.filter((e) => e !== expertise),
    });
  };

  const addIndustry = () => {
    if (newIndustry.trim() && !profile.industries.includes(newIndustry.trim())) {
      setHasUnsavedChanges(true);
      updateProfile({
        industries: [...profile.industries, newIndustry.trim()],
      });
      setNewIndustry("");
    }
  };

  const removeIndustry = (industry: string) => {
    setHasUnsavedChanges(true);
    updateProfile({
      industries: profile.industries.filter((i) => i !== industry),
    });
  };

  const handleServiceSubmit = () => {
    if (!serviceForm.title.trim()) return;
    setHasUnsavedChanges(true);

    if (editingService) {
      const updatedServices = profile.services.map((s) =>
        s.id === editingService.id
          ? { ...s, ...serviceForm, lastUpdated: Date.now() }
          : s
      );
      updateProfile({ services: updatedServices });
      toast({ title: "Service updated successfully" });
    } else {
      const newService: ServiceProduct = {
        ...createNode("service"),
        entityType: "service",
        title: serviceForm.title,
        description: serviceForm.description,
        type: serviceForm.type,
      };
      updateProfile({ services: [...profile.services, newService] });
      toast({ title: "Service added successfully" });
    }

    setServiceForm({ title: "", description: "", type: "service" });
    setEditingService(null);
    setIsServiceDialogOpen(false);
  };

  const editService = (service: ServiceProduct) => {
    setEditingService(service);
    setServiceForm({
      title: service.title,
      description: service.description,
      type: service.type,
    });
    setIsServiceDialogOpen(true);
  };

  const deleteService = (serviceId: string) => {
    setHasUnsavedChanges(true);
    updateProfile({
      services: profile.services.filter((s) => s.id !== serviceId),
    });
    toast({ title: "Service removed" });
  };

  const loadSampleData = () => {
    updateProfile({
      name: SAMPLE_COMPANY_DATA.name,
      legalName: SAMPLE_COMPANY_DATA.legalName,
      description: SAMPLE_COMPANY_DATA.description,
      contactEmail: SAMPLE_COMPANY_DATA.contactEmail,
      phone: SAMPLE_COMPANY_DATA.phone,
      address: SAMPLE_COMPANY_DATA.address,
      countries: SAMPLE_COMPANY_DATA.countries,
      taxId: SAMPLE_COMPANY_DATA.taxId,
      mainExpertise: SAMPLE_COMPANY_DATA.mainExpertise,
      industries: SAMPLE_COMPANY_DATA.industries,
      services: SAMPLE_COMPANY_DATA.services.map((s, index) => ({
        ...createNode("service"),
        id: `sample-service-${index}`,
        entityType: "service" as const,
        title: s.title,
        description: s.description,
        type: s.type,
      })),
    });
    setHasUnsavedChanges(true);
    toast({ title: "Sample data loaded", description: "Arxia company data has been loaded for testing" });
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) return;

    const newFiles: Array<{ name: string; content: string }> = [];
    for (const file of Array.from(files)) {
      const content = await file.text();
      newFiles.push({ name: file.name, content });
    }
    setUploadedFiles([...uploadedFiles, ...newFiles]);
    
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const removeUploadedFile = (index: number) => {
    setUploadedFiles(uploadedFiles.filter((_, i) => i !== index));
  };

  const handleExtractFromDocuments = () => {
    if (uploadedFiles.length === 0) {
      toast({ title: "Please upload documents first", variant: "destructive" });
      return;
    }
    extractFromDocumentsMutation.mutate(uploadedFiles);
  };

  const [webpageContent, setWebpageContent] = useState("");

  const handleExtractFromWebpage = async () => {
    if (!webpageUrl.trim()) {
      toast({ title: "Please enter a URL", variant: "destructive" });
      return;
    }
    
    if (!webpageContent.trim()) {
      toast({ 
        title: "Please paste the page content", 
        description: "Copy the text from your website and paste it in the content field",
        variant: "destructive" 
      });
      return;
    }
    
    extractFromWebpageMutation.mutate({ url: webpageUrl, content: webpageContent });
  };

  const applyExtractedData = () => {
    if (!extractedData) return;
    setHasUnsavedChanges(true);

    const updates: Record<string, unknown> = {};
    
    // Helper to normalize strings for comparison
    const normalize = (s: string) => s.toLowerCase().trim().replace(/\s+/g, ' ');
    
    // For simple fields: only update if existing is empty (these are identifiers, not content to merge)
    if (extractedData.name && !profile.name?.trim()) {
      updates.name = extractedData.name;
    }
    if (extractedData.legalName && !profile.legalName?.trim()) {
      updates.legalName = extractedData.legalName;
    }
    if (extractedData.contactEmail && !profile.contactEmail?.trim()) {
      updates.contactEmail = extractedData.contactEmail;
    }
    if (extractedData.phone && !profile.phone?.trim()) {
      updates.phone = extractedData.phone;
    }
    if (extractedData.address && !profile.address?.trim()) {
      updates.address = extractedData.address;
    }
    if (extractedData.taxId && !profile.taxId?.trim()) {
      updates.taxId = extractedData.taxId;
    }
    
    // For description: intelligently merge new content
    if (extractedData.description) {
      const existingDesc = profile.description?.trim() || '';
      const newDesc = extractedData.description.trim();
      if (!existingDesc) {
        updates.description = newDesc;
      } else {
        // Check if new content is substantially different (not already contained)
        const existingNorm = normalize(existingDesc);
        const newNorm = normalize(newDesc);
        // Only append if new description isn't substantially contained in existing
        if (!existingNorm.includes(newNorm) && newNorm.length > 20) {
          updates.description = existingDesc + '\n\n---\n\n' + newDesc;
        }
      }
    }
    
    // For countries: merge unique country names (case-insensitive, normalized)
    if (extractedData.countries) {
      const existingCountries = (profile.countries || '').split(',').map(c => c.trim()).filter(Boolean);
      const newCountries = extractedData.countries.split(',').map(c => c.trim()).filter(Boolean);
      // Dedupe case-insensitively while preserving original casing of first occurrence
      const countryMap = new Map<string, string>();
      [...existingCountries, ...newCountries].forEach(c => {
        const key = c.toLowerCase();
        if (!countryMap.has(key)) {
          countryMap.set(key, c);
        }
      });
      updates.countries = Array.from(countryMap.values()).join(', ');
    }
    
    // For arrays: merge with existing (case-insensitive deduplication)
    if (extractedData.expertise && extractedData.expertise.length > 0) {
      const existingNorm = new Set(profile.mainExpertise.map(normalize));
      const newItems = extractedData.expertise.filter(e => !existingNorm.has(normalize(e)));
      if (newItems.length > 0) {
        updates.mainExpertise = [...profile.mainExpertise, ...newItems];
      }
    }
    if (extractedData.industries && extractedData.industries.length > 0) {
      const existingNorm = new Set(profile.industries.map(normalize));
      const newItems = extractedData.industries.filter(i => !existingNorm.has(normalize(i)));
      if (newItems.length > 0) {
        updates.industries = [...profile.industries, ...newItems];
      }
    }
    
    // For services: add new ones (normalized title comparison)
    if (extractedData.services && extractedData.services.length > 0) {
      const existingTitles = new Set(profile.services.map(s => normalize(s.title)));
      const uniqueNewServices = extractedData.services
        .filter(s => !existingTitles.has(normalize(s.title)))
        .map(s => ({
          ...createNode("service"),
          entityType: "service" as const,
          title: s.title,
          description: s.description,
          type: s.type,
        }));
      if (uniqueNewServices.length > 0) {
        updates.services = [...profile.services, ...uniqueNewServices];
      }
    }

    updateProfile(updates);
    toast({ title: "Profile enriched with extracted data" });
    setIsBuildWithAIOpen(false);
    setExtractedData(null);
    setUploadedFiles([]);
    setWebpageUrl("");
    setWebpageContent("");
  };

  const handleSave = () => {
    setHasUnsavedChanges(false);
    toast({ title: "Changes saved", description: "Your company information has been saved." });
  };

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  if (isLoading) {
    return (
      <ScrollArea className="h-full">
        <div className="p-6 lg:p-8 max-w-5xl mx-auto space-y-8">
          <div className="flex items-center justify-between">
            <div className="space-y-2">
              <Skeleton className="h-8 w-64" />
              <Skeleton className="h-4 w-96" />
            </div>
            <Skeleton className="h-10 w-32" />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Skeleton className="h-80" />
            <Skeleton className="h-80" />
          </div>
        </div>
      </ScrollArea>
    );
  }

  return (
    <>
      <ScrollArea className="h-full">
        <div className="p-6 lg:p-8 max-w-5xl mx-auto space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-semibold text-foreground" data-testid="text-page-title">
                Company Information
              </h1>
              <p className="text-sm text-muted-foreground mt-1" data-testid="text-page-description">
                Manage your company's core details and service offerings
              </p>
            </div>
            <div className="flex items-center gap-2">
              {isPending && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
              {hasUnsavedChanges && (
                <Badge variant="outline" className="text-amber-600 border-amber-300">
                  Unsaved changes
                </Badge>
              )}
              <Button
                variant="outline"
                className="gap-2"
                onClick={loadSampleData}
                data-testid="button-load-sample-data"
              >
                <FlaskConical className="h-4 w-4" />
                Load Sample Data
              </Button>
              <Dialog open={isBuildWithAIOpen} onOpenChange={setIsBuildWithAIOpen}>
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
                      Build Profile with AI
                    </DialogTitle>
                    <DialogDescription>
                      Upload documents or provide your website URL to automatically extract company information.
                    </DialogDescription>
                  </DialogHeader>
                  
                  <Tabs value={buildMethod} onValueChange={(v) => setBuildMethod(v as "documents" | "webpage")}>
                    <TabsList className="grid w-full grid-cols-2">
                      <TabsTrigger value="documents" className="gap-2" data-testid="tab-documents">
                        <FileText className="h-4 w-4" />
                        Upload Documents
                      </TabsTrigger>
                      <TabsTrigger value="webpage" className="gap-2" data-testid="tab-webpage">
                        <LinkIcon className="h-4 w-4" />
                        Website URL
                      </TabsTrigger>
                    </TabsList>
                    
                    <TabsContent value="documents" className="space-y-4 pt-4">
                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        accept=".txt,.pdf,.doc,.docx"
                        onChange={handleFileUpload}
                        className="hidden"
                        data-testid="input-file-upload"
                      />
                      <div
                        className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-8 text-center cursor-pointer hover:border-primary/50 transition-colors"
                        onClick={() => fileInputRef.current?.click()}
                        data-testid="dropzone-documents"
                      >
                        <Upload className="h-10 w-10 mx-auto mb-3 text-muted-foreground/50" />
                        <p className="font-medium">Click to upload documents</p>
                        <p className="text-sm text-muted-foreground mt-1">
                          Company brochures, about pages, or registration documents
                        </p>
                      </div>
                      
                      {uploadedFiles.length > 0 && (
                        <div className="space-y-2">
                          <Label>Uploaded Files</Label>
                          {uploadedFiles.map((file, index) => (
                            <div key={index} className="flex items-center justify-between p-2 bg-muted/50 rounded-md">
                              <div className="flex items-center gap-2">
                                <FileText className="h-4 w-4 text-muted-foreground" />
                                <span className="text-sm">{file.name}</span>
                              </div>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => removeUploadedFile(index)}
                                data-testid={`button-remove-file-${index}`}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                      
                      <Button
                        onClick={handleExtractFromDocuments}
                        disabled={uploadedFiles.length === 0 || extractFromDocumentsMutation.isPending}
                        className="w-full gap-2"
                        data-testid="button-extract-documents"
                      >
                        {extractFromDocumentsMutation.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Sparkles className="h-4 w-4" />
                        )}
                        Extract Information
                      </Button>
                    </TabsContent>
                    
                    <TabsContent value="webpage" className="space-y-4 pt-4">
                      <div className="space-y-2">
                        <Label htmlFor="webpage-url">Company Website URL</Label>
                        <Input
                          id="webpage-url"
                          placeholder="https://www.yourcompany.com/about"
                          value={webpageUrl}
                          onChange={(e) => setWebpageUrl(e.target.value)}
                          data-testid="input-webpage-url"
                        />
                      </div>
                      
                      <div className="space-y-2">
                        <Label htmlFor="webpage-content">Page Content</Label>
                        <Textarea
                          id="webpage-content"
                          placeholder="Copy and paste the text content from your company website here..."
                          value={webpageContent}
                          onChange={(e) => setWebpageContent(e.target.value)}
                          className="min-h-[120px] resize-none"
                          data-testid="input-webpage-content"
                        />
                        <p className="text-xs text-muted-foreground">
                          Visit your website, select all text (Ctrl/Cmd+A), copy it (Ctrl/Cmd+C), and paste here
                        </p>
                      </div>
                      
                      <Button
                        onClick={handleExtractFromWebpage}
                        disabled={!webpageUrl.trim() || !webpageContent.trim() || extractFromWebpageMutation.isPending}
                        className="w-full gap-2"
                        data-testid="button-extract-webpage"
                      >
                        {extractFromWebpageMutation.isPending ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Sparkles className="h-4 w-4" />
                        )}
                        Extract from Webpage
                      </Button>
                    </TabsContent>
                  </Tabs>
                  
                  {extractedData && (
                    <div className="mt-4 p-4 border rounded-lg bg-muted/30">
                      <div className="flex items-center gap-2 mb-3">
                        <CheckCircle2 className="h-5 w-5 text-green-500" />
                        <span className="font-medium">Information Extracted</span>
                      </div>
                      <div className="space-y-2 text-sm">
                        {extractedData.name && (
                          <p><span className="text-muted-foreground">Name:</span> {extractedData.name}</p>
                        )}
                        {extractedData.description && (
                          <p><span className="text-muted-foreground">Description:</span> {extractedData.description.substring(0, 100)}...</p>
                        )}
                        {extractedData.expertise && extractedData.expertise.length > 0 && (
                          <p><span className="text-muted-foreground">Expertise:</span> {extractedData.expertise.join(", ")}</p>
                        )}
                        {extractedData.services && extractedData.services.length > 0 && (
                          <p><span className="text-muted-foreground">Services:</span> {extractedData.services.length} found</p>
                        )}
                      </div>
                      <Button onClick={applyExtractedData} className="w-full mt-4 gap-2" data-testid="button-apply-extracted">
                        <CheckCircle2 className="h-4 w-4" />
                        Apply to Profile
                      </Button>
                    </div>
                  )}
                </DialogContent>
              </Dialog>
              <Button onClick={handleSave} className="gap-2" data-testid="button-save">
                <Save className="h-4 w-4" />
                Save Changes
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card data-testid="card-basic-info">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-xl">
                  <Building2 className="h-5 w-5 text-primary" />
                  Basic Information
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Company Name</Label>
                    <Input
                      id="name"
                      placeholder="Enter company name"
                      value={profile.name}
                      onChange={(e) => handleInputChange("name", e.target.value)}
                      data-testid="input-company-name"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="legalName">Legal Name</Label>
                    <Input
                      id="legalName"
                      placeholder="Enter legal name"
                      value={profile.legalName}
                      onChange={(e) => handleInputChange("legalName", e.target.value)}
                      data-testid="input-legal-name"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="description">Company Description</Label>
                  <Textarea
                    id="description"
                    placeholder="Describe your company, mission, and values..."
                    value={profile.description}
                    onChange={(e) => handleInputChange("description", e.target.value)}
                    className="min-h-[120px] resize-none"
                    data-testid="input-description"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="taxId">Tax ID / Registration Number</Label>
                  <Input
                    id="taxId"
                    placeholder="e.g., RO-12345678"
                    value={profile.taxId}
                    onChange={(e) => handleInputChange("taxId", e.target.value)}
                    data-testid="input-tax-id"
                  />
                </div>
              </CardContent>
            </Card>

            <Card data-testid="card-contact-details">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-xl">
                  <Mail className="h-5 w-5 text-primary" />
                  Contact Details
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email" className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                    Email
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="contact@company.com"
                    value={profile.contactEmail}
                    onChange={(e) => handleInputChange("contactEmail", e.target.value)}
                    data-testid="input-email"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="phone" className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                    Phone
                  </Label>
                  <Input
                    id="phone"
                    placeholder="+1 234 567 890"
                    value={profile.phone}
                    onChange={(e) => handleInputChange("phone", e.target.value)}
                    data-testid="input-phone"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="address" className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-muted-foreground" />
                    Address
                  </Label>
                  <Textarea
                    id="address"
                    placeholder="Full street address..."
                    value={profile.address}
                    onChange={(e) => handleInputChange("address", e.target.value)}
                    className="min-h-[80px] resize-none"
                    data-testid="input-address"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="countries" className="flex items-center gap-2">
                    <Globe className="h-3.5 w-3.5 text-muted-foreground" />
                    Countries of Operation
                  </Label>
                  <Input
                    id="countries"
                    placeholder="e.g., USA, UK, Germany"
                    value={profile.countries}
                    onChange={(e) => handleInputChange("countries", e.target.value)}
                    data-testid="input-countries"
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card data-testid="card-expertise">
              <CardHeader>
                <CardTitle className="text-xl">Main Expertise</CardTitle>
                <CardDescription>
                  Key areas of expertise and specialization
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2" data-testid="list-expertise">
                  {profile.mainExpertise.map((expertise) => (
                    <Badge
                      key={expertise}
                      variant="secondary"
                      className="gap-1 pr-1"
                      data-testid={`badge-expertise-${expertise.toLowerCase().replace(/\s+/g, '-')}`}
                    >
                      {expertise}
                      <button
                        onClick={() => removeExpertise(expertise)}
                        className="ml-1 rounded-full p-0.5 hover:bg-muted"
                        data-testid={`button-remove-expertise-${expertise.toLowerCase().replace(/\s+/g, '-')}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                  {profile.mainExpertise.length === 0 && (
                    <p className="text-sm text-muted-foreground" data-testid="text-no-expertise">
                      No expertise added yet
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  <Input
                    placeholder="Add expertise..."
                    value={newExpertise}
                    onChange={(e) => setNewExpertise(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && addExpertise()}
                    data-testid="input-new-expertise"
                  />
                  <Button onClick={addExpertise} size="icon" data-testid="button-add-expertise">
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card data-testid="card-industries">
              <CardHeader>
                <CardTitle className="text-xl">Industries</CardTitle>
                <CardDescription>
                  Sectors and industries you serve
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2" data-testid="list-industries">
                  {profile.industries.map((industry) => (
                    <Badge
                      key={industry}
                      variant="outline"
                      className="gap-1 pr-1"
                      data-testid={`badge-industry-${industry.toLowerCase().replace(/\s+/g, '-')}`}
                    >
                      {industry}
                      <button
                        onClick={() => removeIndustry(industry)}
                        className="ml-1 rounded-full p-0.5 hover:bg-muted"
                        data-testid={`button-remove-industry-${industry.toLowerCase().replace(/\s+/g, '-')}`}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                  {profile.industries.length === 0 && (
                    <p className="text-sm text-muted-foreground" data-testid="text-no-industries">
                      No industries added yet
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  <Input
                    placeholder="Add industry..."
                    value={newIndustry}
                    onChange={(e) => setNewIndustry(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && addIndustry()}
                    data-testid="input-new-industry"
                  />
                  <Button onClick={addIndustry} size="icon" data-testid="button-add-industry">
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Services Section */}
          <Card data-testid="card-services">
            <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2 text-xl">
                  <Briefcase className="h-5 w-5 text-primary" />
                  Services
                </CardTitle>
                <CardDescription>
                  Define your service offerings
                </CardDescription>
              </div>
              <Dialog open={isServiceDialogOpen && serviceForm.type === "service"} onOpenChange={(open) => {
                setIsServiceDialogOpen(open);
                if (open) setServiceForm({ title: "", description: "", type: "service" });
              }}>
                <DialogTrigger asChild>
                  <Button
                    className="gap-2"
                    onClick={() => {
                      setEditingService(null);
                      setServiceForm({ title: "", description: "", type: "service" });
                    }}
                    data-testid="button-add-service"
                  >
                    <Plus className="h-4 w-4" />
                    Add Service
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle data-testid="text-service-dialog-title">
                      {editingService ? "Edit Service" : "Add New Service"}
                    </DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="serviceTitle">Title</Label>
                      <Input
                        id="serviceTitle"
                        placeholder="Service name..."
                        value={serviceForm.title}
                        onChange={(e) =>
                          setServiceForm({ ...serviceForm, title: e.target.value })
                        }
                        data-testid="input-service-title"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="serviceDescription">Description</Label>
                      <Textarea
                        id="serviceDescription"
                        placeholder="Describe the service..."
                        value={serviceForm.description}
                        onChange={(e) =>
                          setServiceForm({ ...serviceForm, description: e.target.value })
                        }
                        className="min-h-[100px] resize-none"
                        data-testid="input-service-description"
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <DialogClose asChild>
                      <Button variant="outline" data-testid="button-cancel-service">Cancel</Button>
                    </DialogClose>
                    <Button onClick={handleServiceSubmit} data-testid="button-save-service">
                      <Save className="h-4 w-4 mr-2" />
                      {editingService ? "Update" : "Add"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent>
              {profile.services.filter(s => s.type === "service").length === 0 ? (
                <div className="text-center py-12 text-muted-foreground" data-testid="empty-services">
                  <Briefcase className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>No services added yet</p>
                  <p className="text-sm">Click "Add Service" to get started</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="list-services">
                  {profile.services.filter(s => s.type === "service").map((service) => (
                    <Card key={service.id} className="relative group" data-testid={`card-service-${service.id}`}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <h4 className="font-medium text-sm truncate" data-testid={`text-service-title-${service.id}`}>
                              {service.title}
                            </h4>
                            <p className="text-xs text-muted-foreground mt-1 line-clamp-3" data-testid={`text-service-description-${service.id}`}>
                              {service.description}
                            </p>
                          </div>
                          <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => editService(service)}
                              data-testid={`button-edit-service-${service.id}`}
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => deleteService(service.id)}
                              data-testid={`button-delete-service-${service.id}`}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-destructive" />
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Products Section */}
          <Card data-testid="card-products">
            <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
              <div>
                <CardTitle className="flex items-center gap-2 text-xl">
                  <Package className="h-5 w-5 text-primary" />
                  Products
                </CardTitle>
                <CardDescription>
                  Define your product offerings
                </CardDescription>
              </div>
              <Dialog open={isServiceDialogOpen && serviceForm.type === "product"} onOpenChange={(open) => {
                setIsServiceDialogOpen(open);
                if (open) setServiceForm({ title: "", description: "", type: "product" });
              }}>
                <DialogTrigger asChild>
                  <Button
                    className="gap-2"
                    onClick={() => {
                      setEditingService(null);
                      setServiceForm({ title: "", description: "", type: "product" });
                    }}
                    data-testid="button-add-product"
                  >
                    <Plus className="h-4 w-4" />
                    Add Product
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle data-testid="text-product-dialog-title">
                      {editingService ? "Edit Product" : "Add New Product"}
                    </DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="productTitle">Title</Label>
                      <Input
                        id="productTitle"
                        placeholder="Product name..."
                        value={serviceForm.title}
                        onChange={(e) =>
                          setServiceForm({ ...serviceForm, title: e.target.value })
                        }
                        data-testid="input-product-title"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="productDescription">Description</Label>
                      <Textarea
                        id="productDescription"
                        placeholder="Describe the product..."
                        value={serviceForm.description}
                        onChange={(e) =>
                          setServiceForm({ ...serviceForm, description: e.target.value })
                        }
                        className="min-h-[100px] resize-none"
                        data-testid="input-product-description"
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <DialogClose asChild>
                      <Button variant="outline" data-testid="button-cancel-product">Cancel</Button>
                    </DialogClose>
                    <Button onClick={handleServiceSubmit} data-testid="button-save-product">
                      <Save className="h-4 w-4 mr-2" />
                      {editingService ? "Update" : "Add"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent>
              {profile.services.filter(s => s.type === "product").length === 0 ? (
                <div className="text-center py-12 text-muted-foreground" data-testid="empty-products">
                  <Package className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>No products added yet</p>
                  <p className="text-sm">Click "Add Product" to get started</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="list-products">
                  {profile.services.filter(s => s.type === "product").map((product) => (
                    <Card key={product.id} className="relative group" data-testid={`card-product-${product.id}`}>
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <h4 className="font-medium text-sm truncate" data-testid={`text-product-title-${product.id}`}>
                              {product.title}
                            </h4>
                            <p className="text-xs text-muted-foreground mt-1 line-clamp-3" data-testid={`text-product-description-${product.id}`}>
                              {product.description}
                            </p>
                          </div>
                          <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => editService(product)}
                              data-testid={`button-edit-product-${product.id}`}
                            >
                              <Edit className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => deleteService(product.id)}
                              data-testid={`button-delete-product-${product.id}`}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-destructive" />
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </ScrollArea>

      <AlertDialog open={showUnsavedWarning} onOpenChange={setShowUnsavedWarning}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Unsaved Changes</AlertDialogTitle>
            <AlertDialogDescription>
              You have unsaved changes. Are you sure you want to leave this page? Your changes will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPendingNavigation(null)}>
              Stay on Page
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setHasUnsavedChanges(false);
                if (pendingNavigation) pendingNavigation();
                setPendingNavigation(null);
              }}
            >
              Leave Page
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
