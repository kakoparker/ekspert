import { useState, useRef, useEffect } from "react";
import { useProfile } from "@/lib/profile-context";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Bot,
  Send,
  Paperclip,
  User,
  Loader2,
  X,
  FileText,
  Sparkles,
  Trash2,
} from "lucide-react";
import { type ChatMessage } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

interface AttachmentPreview {
  name: string;
  type: string;
  content: string;
}

export default function ProfileGPT() {
  const { profile, isLoading: profileLoading } = useProfile();
  const { toast } = useToast();
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "model",
      text: "Hello! I'm ProfileGPT, your AI assistant for building company profiles. I can help you:\n\n- **Analyze documents** to extract company information\n- **Generate summaries** for team members and projects\n- **Suggest improvements** to your profile content\n- **Answer questions** about best practices\n\nHow can I help you today?",
      timestamp: Date.now(),
    },
  ]);
  const [inputValue, setInputValue] = useState("");
  const [attachments, setAttachments] = useState<AttachmentPreview[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const chatMutation = useMutation({
    mutationFn: async (data: { message: string; attachments?: AttachmentPreview[]; context: object }) => {
      const response = await apiRequest("POST", "/api/chat", data);
      return response.json();
    },
    onSuccess: (data) => {
      const aiMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "model",
        text: data.response,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, aiMessage]);
    },
    onError: (error: Error) => {
      toast({
        title: "Failed to get response",
        description: error.message || "Please try again.",
        variant: "destructive",
      });
      const errorMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "model",
        text: "I apologize, but I encountered an error processing your request. Please try again.",
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, errorMessage]);
    },
  });

  const handleSend = () => {
    if (!inputValue.trim() && attachments.length === 0) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      text: inputValue,
      timestamp: Date.now(),
      attachments: attachments.map((a) => ({
        name: a.name,
        type: a.type,
        url: "",
      })),
    };

    setMessages((prev) => [...prev, userMessage]);

    chatMutation.mutate({
      message: inputValue,
      attachments: attachments,
      context: {
        companyName: profile.name,
        description: profile.description,
        expertise: profile.mainExpertise,
        industries: profile.industries,
        teamCount: profile.team.length,
        projectCount: profile.portfolio.length,
      },
    });

    setInputValue("");
    setAttachments([]);
  };

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files) return;

    const newAttachments: AttachmentPreview[] = [];

    for (const file of Array.from(files)) {
      if (file.type === "text/plain" || file.name.endsWith(".txt")) {
        const text = await file.text();
        newAttachments.push({
          name: file.name,
          type: "text",
          content: text,
        });
      } else {
        const reader = new FileReader();
        const content = await new Promise<string>((resolve) => {
          reader.onload = () => resolve(reader.result as string);
          reader.readAsDataURL(file);
        });
        newAttachments.push({
          name: file.name,
          type: file.type,
          content: content,
        });
      }
    }

    setAttachments((prev) => [...prev, ...newAttachments]);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const clearChat = () => {
    setMessages([
      {
        id: "welcome",
        role: "model",
        text: "Hello! I'm ProfileGPT, your AI assistant for building company profiles. I can help you:\n\n- **Analyze documents** to extract company information\n- **Generate summaries** for team members and projects\n- **Suggest improvements** to your profile content\n- **Answer questions** about best practices\n\nHow can I help you today?",
        timestamp: Date.now(),
      },
    ]);
    toast({ title: "Chat cleared" });
  };

  if (profileLoading) {
    return (
      <div className="flex flex-col h-full">
        <div className="border-b border-border px-6 py-4">
          <Skeleton className="h-10 w-48 mb-2" />
          <Skeleton className="h-4 w-64" />
        </div>
        <div className="flex-1 p-6">
          <Skeleton className="h-full w-full" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="border-b border-border px-6 py-4">
        <div className="max-w-4xl mx-auto flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-semibold" data-testid="text-page-title">ProfileGPT</h1>
            <p className="text-sm text-muted-foreground" data-testid="text-page-description">
              AI-powered profile assistant
            </p>
          </div>
          <Badge variant="secondary" className="ml-auto gap-1" data-testid="badge-powered-by">
            <Sparkles className="h-3 w-3" />
            Powered by Gemini
          </Badge>
          {messages.length > 1 && (
            <Button variant="ghost" size="icon" onClick={clearChat} data-testid="button-clear-chat">
              <Trash2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      <ScrollArea className="flex-1 px-6 py-4">
        <div className="max-w-4xl mx-auto space-y-6" data-testid="list-messages">
          {messages.map((message) => (
            <div
              key={message.id}
              className={`flex gap-3 ${
                message.role === "user" ? "flex-row-reverse" : ""
              }`}
              data-testid={`message-${message.id}`}
            >
              <Avatar className="h-8 w-8 shrink-0">
                <AvatarFallback
                  className={
                    message.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted"
                  }
                >
                  {message.role === "user" ? (
                    <User className="h-4 w-4" />
                  ) : (
                    <Bot className="h-4 w-4" />
                  )}
                </AvatarFallback>
              </Avatar>
              <div
                className={`flex-1 max-w-[80%] ${
                  message.role === "user" ? "text-right" : ""
                }`}
              >
                <Card
                  className={`inline-block text-left ${
                    message.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted/50"
                  }`}
                >
                  <CardContent className="p-4">
                    <div className="prose prose-sm dark:prose-invert max-w-none" data-testid={`message-content-${message.id}`}>
                      {message.text.split("\n").map((line, i) => {
                        if (line.startsWith("**") && line.endsWith("**")) {
                          return (
                            <p key={i} className="font-semibold mb-1">
                              {line.replace(/\*\*/g, "")}
                            </p>
                          );
                        }
                        if (line.startsWith("- **")) {
                          const match = line.match(/- \*\*(.+?)\*\*(.*)/)
                          if (match) {
                            return (
                              <p key={i} className="mb-1">
                                <span className="font-semibold">{match[1]}</span>
                                {match[2]}
                              </p>
                            );
                          }
                        }
                        if (line.trim() === "") {
                          return <br key={i} />;
                        }
                        return <p key={i} className="mb-1">{line}</p>;
                      })}
                    </div>
                    {message.attachments && message.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-border/50" data-testid={`message-attachments-${message.id}`}>
                        {message.attachments.map((att, i) => (
                          <Badge key={i} variant="secondary" className="gap-1">
                            <FileText className="h-3 w-3" />
                            {att.name}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
                <p className="text-xs text-muted-foreground mt-1" data-testid={`message-time-${message.id}`}>
                  {new Date(message.timestamp).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>
            </div>
          ))}

          {chatMutation.isPending && (
            <div className="flex gap-3" data-testid="loading-response">
              <Avatar className="h-8 w-8 shrink-0">
                <AvatarFallback className="bg-muted">
                  <Bot className="h-4 w-4" />
                </AvatarFallback>
              </Avatar>
              <Card className="bg-muted/50">
                <CardContent className="p-4 flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="text-sm text-muted-foreground">Thinking...</span>
                </CardContent>
              </Card>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </ScrollArea>

      <div className="border-t border-border px-6 py-4 bg-background">
        <div className="max-w-4xl mx-auto">
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-3" data-testid="list-attachments">
              {attachments.map((att, index) => (
                <Badge
                  key={index}
                  variant="secondary"
                  className="gap-1 pr-1"
                  data-testid={`badge-attachment-${index}`}
                >
                  <FileText className="h-3 w-3" />
                  {att.name}
                  <button
                    onClick={() => removeAttachment(index)}
                    className="ml-1 rounded-full p-0.5 hover:bg-muted"
                    data-testid={`button-remove-attachment-${index}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
            </div>
          )}

          <div className="flex gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              onChange={handleFileSelect}
              className="hidden"
              accept=".txt,.pdf,.doc,.docx"
              data-testid="input-file-attach"
            />
            <Button
              variant="outline"
              size="icon"
              onClick={() => fileInputRef.current?.click()}
              disabled={chatMutation.isPending}
              data-testid="button-attach-file"
            >
              <Paperclip className="h-4 w-4" />
            </Button>
            <Textarea
              placeholder="Ask ProfileGPT anything about building your company profile..."
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              className="min-h-[44px] max-h-[200px] resize-none"
              disabled={chatMutation.isPending}
              data-testid="input-chat-message"
            />
            <Button
              onClick={handleSend}
              disabled={
                chatMutation.isPending ||
                (!inputValue.trim() && attachments.length === 0)
              }
              data-testid="button-send-message"
            >
              {chatMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </Button>
          </div>

          <p className="text-xs text-muted-foreground mt-2 text-center" data-testid="text-context-info">
            ProfileGPT uses your current profile context to provide relevant suggestions
          </p>
        </div>
      </div>
    </div>
  );
}
