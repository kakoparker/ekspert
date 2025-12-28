import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  Search,
  Network,
  FileText,
  Users,
  Briefcase,
  Sparkles,
  RefreshCw,
  ArrowRight,
  Database,
  Loader2,
  Eye,
  Link2,
  Zap,
} from "lucide-react";

interface SearchResult {
  type: string;
  similarity: number;
  data: any;
  related?: Array<{
    type: string;
    similarity: number;
    data: any;
  }>;
}

interface ContextQueryResponse {
  query: string;
  company: {
    name: string;
    description: string;
    expertise: string[];
    industries: string[];
  };
  results: SearchResult[];
  timestamp: string;
}

interface EmbeddingStats {
  total: number;
  byType: Record<string, number>;
}

interface EntityContext {
  entityType: string;
  entity: any;
  relatedEntities: Array<{
    type: string;
    similarity: number;
    data: any;
  }>;
  linkedDocuments?: Array<{
    id: number;
    name: string;
    summary: string;
  }>;
  linkedProjects?: string[];
  linkedTeamMembers?: string[];
  timestamp: string;
}

interface CompanyProfile {
  company: {
    id: number;
    name: string;
    description: string;
    contact: {
      phone: string;
      address: string;
    };
  };
  team: {
    count: number;
    members: Array<{
      id: number;
      name: string;
      role: string;
      summary: string;
      yearsExperience: number | null;
      location: string | null;
      isActive: boolean;
    }>;
  };
  portfolio: {
    stats: {
      total: number;
      completed: number;
      active: number;
      countries: string[];
      sectors: string[];
      clients: string[];
    };
    projects: Array<{
      id: number;
      title: string;
      client: string;
      country: string;
      sector: string;
      summary: string;
      status: string;
    }>;
  };
  competencies: Array<{
    id: number;
    name: string;
    category: string | null;
    description: string | null;
  }>;
  documents: {
    stats: {
      total: number;
      processed: number;
      byCategory: Record<string, number>;
    };
    items: Array<{
      id: number;
      name: string;
      category: string;
      type: string;
      summary: string;
      isProcessed: boolean;
    }>;
  };
  generatedAt: string;
}

export default function KnowledgeGraph() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedEntity, setSelectedEntity] = useState<{ type: string; id: number } | null>(null);
  const { toast } = useToast();

  const { data: embeddingStats, isLoading: statsLoading, refetch: refetchStats } = useQuery<EmbeddingStats>({
    queryKey: ["/api/embeddings/stats"],
  });

  const { data: companyProfile, isLoading: profileLoading } = useQuery<CompanyProfile>({
    queryKey: ["/api/context/company-profile"],
  });

  const searchMutation = useMutation({
    mutationFn: async (query: string) => {
      const response = await apiRequest("POST", "/api/context/query", {
        query,
        maxResults: 10,
        includeRelated: true,
      });
      return response.json() as Promise<ContextQueryResponse>;
    },
  });

  const entityContextQuery = useQuery<EntityContext>({
    queryKey: ["/api/context/entity", selectedEntity?.type, selectedEntity?.id],
    queryFn: async () => {
      const response = await fetch(`/api/context/entity/${selectedEntity?.type}/${selectedEntity?.id}`);
      if (!response.ok) throw new Error("Failed to fetch entity context");
      return response.json();
    },
    enabled: !!selectedEntity?.type && !!selectedEntity?.id,
  });

  const generateEmbeddingsMutation = useMutation({
    mutationFn: async (entityType: string) => {
      const response = await apiRequest("POST", `/api/embeddings/batch/${entityType}`);
      return response.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Embeddings Generated",
        description: `Successfully processed ${data.processed} items`,
      });
      refetchStats();
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to generate embeddings",
        variant: "destructive",
      });
    },
  });

  const handleSearch = () => {
    if (searchQuery.trim()) {
      searchMutation.mutate(searchQuery);
    }
  };

  const getEntityIcon = (type: string) => {
    switch (type) {
      case "document":
        return <FileText className="h-4 w-4" />;
      case "team_member":
        return <Users className="h-4 w-4" />;
      case "project":
        return <Briefcase className="h-4 w-4" />;
      default:
        return <Database className="h-4 w-4" />;
    }
  };

  const getEntityTypeBadgeColor = (type: string) => {
    switch (type) {
      case "document":
        return "bg-blue-500/10 text-blue-600 dark:text-blue-400";
      case "team_member":
        return "bg-green-500/10 text-green-600 dark:text-green-400";
      case "project":
        return "bg-purple-500/10 text-purple-600 dark:text-purple-400";
      default:
        return "bg-gray-500/10 text-gray-600 dark:text-gray-400";
    }
  };

  const formatSimilarity = (similarity: number) => {
    return `${(similarity * 100).toFixed(1)}%`;
  };

  return (
    <ScrollArea className="h-full">
      <div className="container max-w-7xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight" data-testid="text-knowledge-graph-title">
              Knowledge Graph
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Explore entity relationships and semantic connections
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="gap-1" data-testid="badge-embedding-count">
              <Database className="h-3 w-3" />
              {statsLoading ? "..." : `${embeddingStats?.total || 0} embeddings`}
            </Badge>
          </div>
        </div>

        <Tabs defaultValue="search" className="w-full">
          <TabsList className="grid w-full max-w-md grid-cols-3">
            <TabsTrigger value="search" className="gap-2" data-testid="tab-search">
              <Search className="h-4 w-4" />
              Semantic Search
            </TabsTrigger>
            <TabsTrigger value="entities" className="gap-2" data-testid="tab-entities">
              <Network className="h-4 w-4" />
              Entity Explorer
            </TabsTrigger>
            <TabsTrigger value="embeddings" className="gap-2" data-testid="tab-embeddings">
              <Sparkles className="h-4 w-4" />
              Embeddings
            </TabsTrigger>
          </TabsList>

          <TabsContent value="search" className="space-y-4 mt-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">Semantic Query</CardTitle>
                <CardDescription>
                  Search across all entities using natural language. Results are ranked by semantic similarity.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex gap-2">
                  <Input
                    placeholder="e.g., software development experience, digital transformation projects..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                    className="flex-1"
                    data-testid="input-semantic-search"
                  />
                  <Button
                    onClick={handleSearch}
                    disabled={searchMutation.isPending || !searchQuery.trim()}
                    data-testid="button-search"
                  >
                    {searchMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Search className="h-4 w-4" />
                    )}
                  </Button>
                </div>

                {searchMutation.data && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between text-sm text-muted-foreground">
                      <span>Found {searchMutation.data.results.length} results</span>
                      <span>{searchMutation.data.timestamp}</span>
                    </div>

                    <div className="space-y-3">
                      {searchMutation.data.results.map((result, index) => (
                        <Card
                          key={`${result.type}-${result.data?.id || index}`}
                          className="hover-elevate cursor-pointer"
                          onClick={() =>
                            setSelectedEntity({ type: result.type, id: result.data?.id })
                          }
                          data-testid={`card-search-result-${index}`}
                        >
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between gap-4">
                              <div className="flex items-start gap-3 flex-1 min-w-0">
                                <div className="p-2 rounded-md bg-muted">
                                  {getEntityIcon(result.type)}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <h4 className="font-medium truncate">
                                      {result.data?.name ||
                                        result.data?.title ||
                                        `${result.type} #${result.data?.id}`}
                                    </h4>
                                    <Badge
                                      variant="outline"
                                      className={getEntityTypeBadgeColor(result.type)}
                                    >
                                      {result.type.replace("_", " ")}
                                    </Badge>
                                  </div>
                                  <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                                    {result.data?.summary ||
                                      result.data?.role ||
                                      result.data?.aiSummary ||
                                      "No description available"}
                                  </p>
                                  {result.related && result.related.length > 0 && (
                                    <div className="flex items-center gap-2 mt-2">
                                      <Link2 className="h-3 w-3 text-muted-foreground" />
                                      <span className="text-xs text-muted-foreground">
                                        {result.related.length} related entities
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </div>
                              <div className="flex flex-col items-end gap-1">
                                <Badge variant="secondary">
                                  {formatSimilarity(result.similarity)}
                                </Badge>
                                <Eye className="h-4 w-4 text-muted-foreground" />
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </div>
                )}

                {searchMutation.data?.results.length === 0 && (
                  <div className="text-center py-8 text-muted-foreground">
                    <Search className="h-12 w-12 mx-auto mb-4 opacity-20" />
                    <p>No results found for "{searchQuery}"</p>
                    <p className="text-sm mt-1">Try a different query or generate embeddings first</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="entities" className="space-y-4 mt-4">
            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg">Entity Overview</CardTitle>
                  <CardDescription>
                    Browse all entities in your knowledge graph
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {profileLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Users className="h-4 w-4 text-green-500" />
                            <span className="font-medium">Team Members</span>
                          </div>
                          <Badge variant="secondary">{companyProfile?.team?.count || 0}</Badge>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {companyProfile?.team?.members?.slice(0, 5).map((member: any) => (
                            <Badge
                              key={member.id}
                              variant="outline"
                              className="cursor-pointer hover-elevate"
                              onClick={() =>
                                setSelectedEntity({ type: "team_member", id: member.id })
                              }
                              data-testid={`badge-team-member-${member.id}`}
                            >
                              {member.name}
                            </Badge>
                          ))}
                          {(companyProfile?.team?.count || 0) > 5 && (
                            <Badge variant="outline">
                              +{(companyProfile?.team?.count || 0) - 5} more
                            </Badge>
                          )}
                        </div>
                      </div>

                      <Separator />

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Briefcase className="h-4 w-4 text-purple-500" />
                            <span className="font-medium">Projects</span>
                          </div>
                          <Badge variant="secondary">
                            {companyProfile?.portfolio?.stats?.total || 0}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {companyProfile?.portfolio?.projects?.slice(0, 5).map((project: any) => (
                            <Badge
                              key={project.id}
                              variant="outline"
                              className="cursor-pointer hover-elevate"
                              onClick={() =>
                                setSelectedEntity({ type: "project", id: project.id })
                              }
                              data-testid={`badge-project-${project.id}`}
                            >
                              {project.title}
                            </Badge>
                          ))}
                          {(companyProfile?.portfolio?.stats?.total || 0) > 5 && (
                            <Badge variant="outline">
                              +{(companyProfile?.portfolio?.stats?.total || 0) - 5} more
                            </Badge>
                          )}
                        </div>
                      </div>

                      <Separator />

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <FileText className="h-4 w-4 text-blue-500" />
                            <span className="font-medium">Documents</span>
                          </div>
                          <Badge variant="secondary">
                            {companyProfile?.documents?.stats?.total || 0}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {companyProfile?.documents?.items?.slice(0, 5).map((doc: any) => (
                            <Badge
                              key={doc.id}
                              variant="outline"
                              className="cursor-pointer hover-elevate"
                              onClick={() => setSelectedEntity({ type: "document", id: doc.id })}
                              data-testid={`badge-document-${doc.id}`}
                            >
                              {doc.name}
                            </Badge>
                          ))}
                          {(companyProfile?.documents?.stats?.total || 0) > 5 && (
                            <Badge variant="outline">
                              +{(companyProfile?.documents?.stats?.total || 0) - 5} more
                            </Badge>
                          )}
                        </div>
                      </div>

                      <Separator />

                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Zap className="h-4 w-4 text-yellow-500" />
                            <span className="font-medium">Skills</span>
                          </div>
                          <Badge variant="secondary">
                            {companyProfile?.competencies?.length || 0}
                          </Badge>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {companyProfile?.competencies?.map((skill: any) => (
                            <Badge key={skill.id} variant="secondary">
                              {skill.name}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Eye className="h-5 w-5" />
                    Entity Context
                  </CardTitle>
                  <CardDescription>
                    {selectedEntity
                      ? `Viewing ${selectedEntity.type.replace("_", " ")} #${selectedEntity.id}`
                      : "Select an entity to view its context and relationships"}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {!selectedEntity ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <Network className="h-12 w-12 mx-auto mb-4 opacity-20" />
                      <p>Click on any entity to explore its context</p>
                    </div>
                  ) : entityContextQuery.isLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                  ) : entityContextQuery.data ? (
                    <div className="space-y-4">
                      <div className="p-4 rounded-lg bg-muted">
                        <div className="flex items-center gap-2 mb-2">
                          {getEntityIcon(entityContextQuery.data.entityType)}
                          <h4 className="font-medium">
                            {entityContextQuery.data.entity?.name ||
                              entityContextQuery.data.entity?.title}
                          </h4>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {entityContextQuery.data.entity?.summary ||
                            entityContextQuery.data.entity?.role ||
                            entityContextQuery.data.entity?.aiSummary}
                        </p>
                      </div>

                      {entityContextQuery.data.relatedEntities?.length > 0 && (
                        <div className="space-y-2">
                          <h5 className="text-sm font-medium flex items-center gap-2">
                            <Link2 className="h-4 w-4" />
                            Related Entities
                          </h5>
                          <div className="space-y-2">
                            {entityContextQuery.data.relatedEntities.map((rel, index) => (
                              <div
                                key={index}
                                className="flex items-center justify-between p-2 rounded-md bg-muted/50 cursor-pointer hover-elevate"
                                onClick={() =>
                                  setSelectedEntity({ type: rel.type, id: rel.data?.id })
                                }
                              >
                                <div className="flex items-center gap-2">
                                  {getEntityIcon(rel.type)}
                                  <span className="text-sm">
                                    {rel.data?.name || rel.data?.title}
                                  </span>
                                </div>
                                <Badge variant="secondary" className="text-xs">
                                  {formatSimilarity(rel.similarity)}
                                </Badge>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {(entityContextQuery.data.linkedDocuments?.length ?? 0) > 0 && (
                        <div className="space-y-2">
                          <h5 className="text-sm font-medium flex items-center gap-2">
                            <FileText className="h-4 w-4" />
                            Linked Documents
                          </h5>
                          <div className="space-y-2">
                            {entityContextQuery.data.linkedDocuments?.map((doc) => (
                              <div
                                key={doc.id}
                                className="flex items-center justify-between p-2 rounded-md bg-muted/50 cursor-pointer hover-elevate"
                                onClick={() =>
                                  setSelectedEntity({ type: "document", id: doc.id })
                                }
                              >
                                <div className="flex items-center gap-2">
                                  <FileText className="h-4 w-4" />
                                  <span className="text-sm">{doc.name}</span>
                                </div>
                                <ArrowRight className="h-4 w-4 text-muted-foreground" />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="embeddings" className="space-y-4 mt-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">Vector Embeddings</CardTitle>
                <CardDescription>
                  Generate and manage vector embeddings for semantic search and AI context retrieval
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <Card>
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <FileText className="h-5 w-5 text-blue-500" />
                          <div>
                            <p className="font-medium">Documents</p>
                            <p className="text-sm text-muted-foreground">
                              {embeddingStats?.byType?.document || 0} embedded
                            </p>
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => generateEmbeddingsMutation.mutate("documents")}
                          disabled={generateEmbeddingsMutation.isPending}
                          data-testid="button-embed-documents"
                        >
                          {generateEmbeddingsMutation.isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <RefreshCw className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Users className="h-5 w-5 text-green-500" />
                          <div>
                            <p className="font-medium">Team Members</p>
                            <p className="text-sm text-muted-foreground">
                              {embeddingStats?.byType?.team_member || 0} embedded
                            </p>
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => generateEmbeddingsMutation.mutate("team")}
                          disabled={generateEmbeddingsMutation.isPending}
                          data-testid="button-embed-team"
                        >
                          {generateEmbeddingsMutation.isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <RefreshCw className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Briefcase className="h-5 w-5 text-purple-500" />
                          <div>
                            <p className="font-medium">Projects</p>
                            <p className="text-sm text-muted-foreground">
                              {embeddingStats?.byType?.project || 0} embedded
                            </p>
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => generateEmbeddingsMutation.mutate("projects")}
                          disabled={generateEmbeddingsMutation.isPending}
                          data-testid="button-embed-projects"
                        >
                          {generateEmbeddingsMutation.isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <RefreshCw className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                </div>

                <div className="p-4 rounded-lg bg-muted/50">
                  <h4 className="font-medium mb-2">About Embeddings</h4>
                  <p className="text-sm text-muted-foreground">
                    Vector embeddings convert text content into numerical representations that capture
                    semantic meaning. This enables:
                  </p>
                  <ul className="text-sm text-muted-foreground mt-2 space-y-1 ml-4 list-disc">
                    <li>Semantic search - find related content by meaning, not just keywords</li>
                    <li>Entity relationships - discover connections between team, projects, and documents</li>
                    <li>AI context retrieval - power bid-writing and proposal generation</li>
                  </ul>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </ScrollArea>
  );
}
