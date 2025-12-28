import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Settings,
  Cpu,
  Sparkles,
  Save,
  Loader2,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Zap,
  Brain,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { AiSettings } from "@shared/schema";
import { MODEL_PRICING } from "@shared/schema";

const TASK_TYPE_LABELS: Record<string, { label: string; description: string; icon: any }> = {
  profile_chat: {
    label: "ProfileGPT Chat",
    description: "Conversational AI for profile building and Q&A",
    icon: Cpu,
  },
  bid_chat: {
    label: "Bid Assistant Chat",
    description: "AI chat for tender analysis and bid preparation",
    icon: Brain,
  },
  document_analysis: {
    label: "Document Analysis",
    description: "Parse and extract information from uploaded documents",
    icon: Sparkles,
  },
  portfolio_validation: {
    label: "Portfolio Validation",
    description: "AI analysis of portfolio evidence documents",
    icon: Sparkles,
  },
  knowledge_graph: {
    label: "Knowledge Graph",
    description: "Entity extraction for knowledge graph building",
    icon: Zap,
  },
  deliverable_extraction: {
    label: "Deliverable Extraction",
    description: "Extract deliverables and requirements from tender documents",
    icon: Brain,
  },
  company_extraction: {
    label: "Company Extraction",
    description: "Extract company info from documents and webpages (Build with AI)",
    icon: Sparkles,
  },
  cv_extraction: {
    label: "CV/Resume Extraction",
    description: "Extract team member profiles from CVs (Build with AI)",
    icon: Cpu,
  },
  project_extraction: {
    label: "Project Extraction",
    description: "Extract project information from documents (Build with AI)",
    icon: Brain,
  },
  skills_extraction: {
    label: "Skills Extraction",
    description: "Extract skills and competencies from text content",
    icon: Zap,
  },
  document_generation: {
    label: "Document Generation",
    description: "Generate standardized project documents and proposals",
    icon: Sparkles,
  },
};

const PROVIDER_LABELS: Record<string, { label: string; color: string }> = {
  google_gemini: { label: "Google Gemini", color: "bg-blue-500/10 text-blue-500" },
  gemini: { label: "Google Gemini", color: "bg-blue-500/10 text-blue-500" },
  openai: { label: "OpenAI", color: "bg-green-500/10 text-green-500" },
};

interface ProviderInfo {
  provider: string;
  configured: boolean;
  models: string[];
}

interface ProvidersResponse {
  providers: ProviderInfo[];
  taskTypes: string[];
  models: Record<string, string[]>;
}

export default function SettingsPage() {
  const { toast } = useToast();
  const [testingProvider, setTestingProvider] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { success: boolean; message: string }>>({});

  const { data: settings, isLoading: settingsLoading } = useQuery<AiSettings[]>({
    queryKey: ["/api/ai-settings"],
  });

  const { data: providersData, isLoading: providersLoading } = useQuery<ProvidersResponse>({
    queryKey: ["/api/ai-settings/providers"],
  });

  const updateSettingMutation = useMutation({
    mutationFn: async ({ taskType, data }: { taskType: string; data: Partial<AiSettings> }) => {
      return apiRequest("PUT", `/api/ai-settings/${taskType}`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/ai-settings"] });
      toast({
        title: "Settings Updated",
        description: "AI configuration saved successfully.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Update Failed",
        description: error.message || "Failed to update settings",
        variant: "destructive",
      });
    },
  });

  const testProviderMutation = useMutation({
    mutationFn: async ({ provider, model }: { provider: string; model: string }) => {
      setTestingProvider(provider);
      const response = await fetch("/api/ai-settings/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, model }),
      });
      return response.json();
    },
    onSuccess: (data, variables) => {
      setTestResults((prev) => ({
        ...prev,
        [variables.provider]: data,
      }));
      setTestingProvider(null);
    },
    onError: (error: any, variables) => {
      setTestResults((prev) => ({
        ...prev,
        [variables.provider]: { success: false, message: error.message || "Test failed" },
      }));
      setTestingProvider(null);
    },
  });

  const handleProviderChange = (taskType: string, provider: string) => {
    const models = providersData?.models[provider] || [];
    updateSettingMutation.mutate({
      taskType,
      data: {
        provider,
        model: models[0] || "",
      },
    });
  };

  const handleModelChange = (taskType: string, model: string) => {
    updateSettingMutation.mutate({
      taskType,
      data: { model },
    });
  };

  const handleTemperatureChange = (taskType: string, temperature: number) => {
    updateSettingMutation.mutate({
      taskType,
      data: { temperature: temperature.toString() },
    });
  };

  const handleActiveChange = (taskType: string, isEnabled: boolean) => {
    updateSettingMutation.mutate({
      taskType,
      data: { isEnabled },
    });
  };

  const getSettingForTask = (taskType: string): AiSettings | undefined => {
    return settings?.find((s) => s.taskType === taskType);
  };

  if (settingsLoading || providersLoading) {
    return (
      <ScrollArea className="h-full">
        <div className="p-6 space-y-6">
          <div className="space-y-2">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-96" />
          </div>
          <div className="grid gap-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-40 w-full" />
            ))}
          </div>
        </div>
      </ScrollArea>
    );
  }

  const providerInfoList = providersData?.providers || [];
  const taskTypes = providersData?.taskTypes || [];
  const models = providersData?.models || {};
  
  const isProviderConfigured = (providerKey: string): boolean => {
    return providerInfoList.some(p => p.provider === providerKey && p.configured);
  };
  
  const getConfiguredProviders = (): string[] => {
    return providerInfoList.filter(p => p.configured).map(p => p.provider);
  };

  return (
    <ScrollArea className="h-full">
      <div className="p-6 space-y-6 max-w-4xl mx-auto">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Settings className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold">AI Settings</h1>
          </div>
          <p className="text-muted-foreground">
            Configure AI providers and models for different tasks. Each task type can use a different provider.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Cpu className="h-5 w-5" />
              Available Providers
            </CardTitle>
            <CardDescription>
              Test your AI provider connections
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-4">
              {["gemini", "openai"].map((providerKey) => {
                const isAvailable = isProviderConfigured(providerKey);
                const testResult = testResults[providerKey];
                const isTesting = testingProvider === providerKey;
                const providerLabel = PROVIDER_LABELS[providerKey];
                const providerModels = models[providerKey] || [];

                return (
                  <Card key={providerKey} className="flex-1 min-w-[200px]">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Badge variant="secondary" className={providerLabel?.color || ""}>
                            {providerLabel?.label || providerKey}
                          </Badge>
                          {isAvailable ? (
                            <CheckCircle2 className="h-4 w-4 text-green-500" />
                          ) : (
                            <XCircle className="h-4 w-4 text-muted-foreground" />
                          )}
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            testProviderMutation.mutate({
                              provider: providerKey,
                              model: providerModels[0] || "",
                            })
                          }
                          disabled={!isAvailable || isTesting}
                          data-testid={`button-test-${providerKey}`}
                        >
                          {isTesting ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <RefreshCw className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                      {testResult && (
                        <p
                          className={`text-xs mt-2 ${
                            testResult.success ? "text-green-500" : "text-destructive"
                          }`}
                        >
                          {testResult.message}
                        </p>
                      )}
                      {!isAvailable && (
                        <p className="text-xs mt-2 text-muted-foreground">
                          API key not configured
                        </p>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <h2 className="text-lg font-semibold">Task Configuration</h2>
          <div className="grid gap-4">
            {taskTypes.map((taskType) => {
              const setting = getSettingForTask(taskType);
              const taskInfo = TASK_TYPE_LABELS[taskType] || {
                label: taskType,
                description: "",
                icon: Cpu,
              };
              const Icon = taskInfo.icon;
              const currentProvider = setting?.provider || "gemini";
              const currentModel = setting?.model || "";
              const currentTemp = parseFloat(setting?.temperature || "0.7");
              const isActive = setting?.isEnabled !== false;
              const availableModels = models[currentProvider] || [];

              return (
                <Card key={taskType} className={!isActive ? "opacity-60" : ""}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Icon className="h-5 w-5 text-primary" />
                        <CardTitle className="text-base">{taskInfo.label}</CardTitle>
                      </div>
                      <Switch
                        checked={isActive}
                        onCheckedChange={(checked) => handleActiveChange(taskType, checked)}
                        data-testid={`switch-active-${taskType}`}
                      />
                    </div>
                    <CardDescription>{taskInfo.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Provider</Label>
                        <Select
                          value={currentProvider}
                          onValueChange={(value) => handleProviderChange(taskType, value)}
                          disabled={!isActive}
                        >
                          <SelectTrigger data-testid={`select-provider-${taskType}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {getConfiguredProviders().map((p) => (
                              <SelectItem key={p} value={p}>
                                {PROVIDER_LABELS[p]?.label || p}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-2">
                        <Label>Model</Label>
                        <Select
                          value={currentModel}
                          onValueChange={(value) => handleModelChange(taskType, value)}
                          disabled={!isActive || availableModels.length === 0}
                        >
                          <SelectTrigger data-testid={`select-model-${taskType}`}>
                            <SelectValue placeholder="Select model" />
                          </SelectTrigger>
                          <SelectContent>
                            {availableModels.map((m) => {
                              const pricing = MODEL_PRICING[m];
                              return (
                                <SelectItem key={m} value={m}>
                                  <div className="flex flex-col gap-0.5">
                                    <span className="font-medium">{m}</span>
                                    {pricing && (
                                      <span className="text-xs text-muted-foreground">
                                        ${pricing.inputPer1M} in / ${pricing.outputPer1M} out per 1M
                                      </span>
                                    )}
                                  </div>
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label>Temperature</Label>
                        <span className="text-sm text-muted-foreground">
                          {currentTemp.toFixed(1)}
                        </span>
                      </div>
                      <Slider
                        value={[currentTemp]}
                        min={0}
                        max={1}
                        step={0.1}
                        onValueCommit={(value) =>
                          handleTemperatureChange(taskType, value[0])
                        }
                        disabled={!isActive}
                        data-testid={`slider-temp-${taskType}`}
                      />
                      <p className="text-xs text-muted-foreground">
                        Lower values produce more focused output, higher values increase creativity
                      </p>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </div>
    </ScrollArea>
  );
}
