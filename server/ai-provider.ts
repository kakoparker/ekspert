// AI Provider Abstraction Layer
// Supports switching between OpenAI and Google Gemini with per-task configuration

import OpenAI from "openai";
import { GoogleGenAI } from "@google/genai";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";
import { AI_MODELS, type AITaskType, type AIProvider } from "@shared/schema";

// Provider-agnostic interfaces
export interface AIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AIAttachment {
  name: string;
  type: string;
  content: string; // base64 or text content
}

export interface AIGenerationOptions {
  messages: AIMessage[];
  attachments?: AIAttachment[];
  temperature?: number;
  maxTokens?: number;
  systemPrompt?: string;
}

export interface AIGenerationResult {
  content: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface AIProviderConfig {
  provider: AIProvider;
  model: string;
  temperature?: number;
  maxTokens?: number;
}

// Helper function to get MIME type from filename
function getMimeType(filename: string, providedType?: string): string {
  if (providedType && providedType !== 'text') {
    return providedType;
  }
  const ext = filename.toLowerCase().split('.').pop();
  const mimeTypes: Record<string, string> = {
    'pdf': 'application/pdf',
    'doc': 'application/msword',
    'docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'xls': 'application/vnd.ms-excel',
    'xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'txt': 'text/plain',
    'png': 'image/png',
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
  };
  return mimeTypes[ext || ''] || 'application/octet-stream';
}

// Check if file needs text extraction (not natively supported by providers)
function needsTextExtraction(mimeType: string): boolean {
  const unsupportedBinaryTypes = [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/msword',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ];
  return unsupportedBinaryTypes.includes(mimeType);
}

// Extract text from DOCX files using mammoth
async function extractTextFromDocx(base64Content: string): Promise<string> {
  try {
    const buffer = Buffer.from(base64Content, 'base64');
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  } catch (error: any) {
    console.error('Error extracting text from DOCX:', error?.message);
    return `[Error extracting text: ${error?.message}]`;
  }
}

// Extract text from PDF files using pdf-parse
async function extractTextFromPdf(base64Content: string): Promise<string> {
  try {
    console.log(`[PDF] Starting extraction, base64 length: ${base64Content?.length || 0}`);
    const buffer = Buffer.from(base64Content, 'base64');
    console.log(`[PDF] Buffer size: ${buffer.length} bytes`);
    const parser = new PDFParse({ data: buffer });
    const result = await parser.getText();
    const text = result.text || '';
    console.log(`[PDF] Extracted ${text.length} chars of text`);
    return text;
  } catch (error: any) {
    console.error('[PDF] Error extracting text:', error?.message);
    console.error('[PDF] Error stack:', error?.stack);
    return `[Error extracting PDF text: ${error?.message}]`;
  }
}

// ============================================================================
// OPENAI PROVIDER
// ============================================================================

class OpenAIProvider {
  private client: OpenAI | null = null;

  private getClient(): OpenAI {
    if (!this.client) {
      const apiKey = process.env.OPENAI_API_KEY;
      if (!apiKey) {
        throw new Error('OPENAI_API_KEY environment variable is not set');
      }
      // the newest OpenAI model is "gpt-5" which was released August 7, 2025. do not change this unless explicitly requested by the user
      this.client = new OpenAI({ apiKey });
    }
    return this.client;
  }

  async generate(options: AIGenerationOptions, config: AIProviderConfig): Promise<AIGenerationResult> {
    const client = this.getClient();
    
    // Build messages array
    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [];
    
    // Add system prompt if provided
    if (options.systemPrompt) {
      messages.push({ role: 'system', content: options.systemPrompt });
    }
    
    // Add conversation messages
    for (const msg of options.messages) {
      if (msg.role === 'system') {
        messages.push({ role: 'system', content: msg.content });
      } else if (msg.role === 'user') {
        messages.push({ role: 'user', content: msg.content });
      } else if (msg.role === 'assistant') {
        messages.push({ role: 'assistant', content: msg.content });
      }
    }
    
    // Handle attachments - extract text and append to last user message
    if (options.attachments && options.attachments.length > 0) {
      let attachmentText = '\n\n=== ATTACHED DOCUMENTS ===\n';
      
      for (const att of options.attachments) {
        const mimeType = getMimeType(att.name, att.type);
        
        if (mimeType.startsWith('text/') || !att.content) {
          attachmentText += `\n[File: ${att.name}]\n${att.content || '(No content)'}\n`;
        } else if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
          const extractedText = await extractTextFromDocx(att.content);
          attachmentText += `\n[File: ${att.name}]\n${extractedText}\n`;
        } else if (mimeType === 'application/pdf') {
          // Extract text from PDF for OpenAI (it doesn't support native PDF processing)
          console.log(`[OpenAI] Extracting text from PDF: ${att.name}`);
          const extractedText = await extractTextFromPdf(att.content);
          attachmentText += `\n[File: ${att.name}]\n${extractedText}\n`;
        } else if (needsTextExtraction(mimeType)) {
          attachmentText += `\n[File: ${att.name}]\n(Binary file format - please convert to PDF or text format)\n`;
        } else if (mimeType.startsWith('image/')) {
          // For images, include a note (could implement vision API in future)
          attachmentText += `\n[Image: ${att.name}]\n(Image content - OpenAI Vision API could be used for analysis)\n`;
        } else {
          attachmentText += `\n[Attached: ${att.name}]\n(Unsupported binary format)\n`;
        }
      }
      
      // Append to last user message or add new one
      const lastUserMsgIndex = messages.findLastIndex(m => m.role === 'user');
      if (lastUserMsgIndex >= 0) {
        const lastMsg = messages[lastUserMsgIndex];
        if (typeof lastMsg.content === 'string') {
          messages[lastUserMsgIndex] = {
            ...lastMsg,
            content: lastMsg.content + attachmentText
          };
        }
      }
    }

    // Build request parameters - gpt-5/gpt-5.1 don't support temperature
    const isGpt5Family = config.model.startsWith('gpt-5');
    
    // Calculate approximate token count for context (rough estimate: ~4 chars per token)
    const messageContent = messages.map(m => typeof m.content === 'string' ? m.content : '').join('');
    const estimatedInputTokens = Math.ceil(messageContent.length / 4);
    
    // Set higher max_completion_tokens to ensure we get a response
    // For large contexts, use at least 8192 tokens for completion
    const defaultMaxTokens = estimatedInputTokens > 20000 ? 16384 : 8192;
    
    console.log(`[OpenAI] Estimated input tokens: ~${estimatedInputTokens}, setting max_completion_tokens: ${config.maxTokens || options.maxTokens || defaultMaxTokens}`);
    
    const requestParams: OpenAI.Chat.Completions.ChatCompletionCreateParams = {
      model: config.model,
      messages,
      max_completion_tokens: config.maxTokens || options.maxTokens || defaultMaxTokens,
    };
    
    // Only add temperature for non-gpt-5 models
    if (!isGpt5Family && (config.temperature !== undefined || options.temperature !== undefined)) {
      requestParams.temperature = config.temperature ?? options.temperature ?? 0.7;
    }

    console.log(`[OpenAI] Sending request with ${messages.length} messages, model: ${config.model}`);
    
    const response = await client.chat.completions.create(requestParams);
    
    const content = response.choices[0]?.message?.content || '';
    console.log(`[OpenAI] Response received: ${content.length} chars, finish_reason: ${response.choices[0]?.finish_reason}`);
    
    if (!content) {
      console.warn(`[OpenAI] Empty response received. Full response:`, JSON.stringify(response.choices[0], null, 2));
    }

    return {
      content,
      usage: response.usage ? {
        promptTokens: response.usage.prompt_tokens,
        completionTokens: response.usage.completion_tokens,
        totalTokens: response.usage.total_tokens,
      } : undefined,
    };
  }

  isConfigured(): boolean {
    return !!process.env.OPENAI_API_KEY;
  }
}

// ============================================================================
// GEMINI PROVIDER
// ============================================================================

class GeminiProvider {
  private client: GoogleGenAI | null = null;

  private getClient(): GoogleGenAI {
    if (!this.client) {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        throw new Error('GEMINI_API_KEY environment variable is not set');
      }
      this.client = new GoogleGenAI({ apiKey });
    }
    return this.client;
  }

  async buildAttachmentParts(attachments: AIAttachment[]): Promise<any[]> {
    const parts: any[] = [];
    
    for (const att of attachments) {
      const mimeType = getMimeType(att.name, att.type);
      
      if (mimeType.startsWith('text/') || !att.content) {
        parts.push({ text: `[File: ${att.name}]\n${att.content || '(No content)'}` });
      } else if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        const extractedText = await extractTextFromDocx(att.content);
        parts.push({ text: `[File: ${att.name}]\n${extractedText}` });
      } else if (needsTextExtraction(mimeType)) {
        parts.push({ text: `[File: ${att.name}]\n(Binary file format not supported. Please convert to PDF or text.)` });
      } else {
        // PDF, images - send as inline data
        parts.push({
          inlineData: {
            mimeType: mimeType,
            data: att.content,
          }
        });
        parts.push({ text: `[Attached document: ${att.name}]` });
      }
    }
    return parts;
  }

  async generate(options: AIGenerationOptions, config: AIProviderConfig): Promise<AIGenerationResult> {
    const client = this.getClient();
    
    // Build the prompt
    let fullPrompt = '';
    if (options.systemPrompt) {
      fullPrompt += options.systemPrompt + '\n\n';
    }
    
    // Add conversation history
    for (const msg of options.messages) {
      if (msg.role === 'user') {
        fullPrompt += `User: ${msg.content}\n`;
      } else if (msg.role === 'assistant') {
        fullPrompt += `Assistant: ${msg.content}\n`;
      }
    }
    
    // Build parts array
    const parts: any[] = [];
    
    // Add attachments first
    if (options.attachments && options.attachments.length > 0) {
      const attachmentParts = await this.buildAttachmentParts(options.attachments);
      parts.push(...attachmentParts);
    }
    
    // Add the text prompt
    parts.push({ text: fullPrompt });

    const response = await client.models.generateContent({
      model: config.model,
      contents: [{ role: 'user', parts }],
      config: {
        temperature: config.temperature ?? options.temperature ?? 0.7,
        maxOutputTokens: config.maxTokens || options.maxTokens || 4096,
      },
    });

    const text = response.text || '';
    
    return {
      content: text,
      usage: response.usageMetadata ? {
        promptTokens: response.usageMetadata.promptTokenCount || 0,
        completionTokens: response.usageMetadata.candidatesTokenCount || 0,
        totalTokens: response.usageMetadata.totalTokenCount || 0,
      } : undefined,
    };
  }

  isConfigured(): boolean {
    return !!process.env.GEMINI_API_KEY;
  }
}

// ============================================================================
// AI SERVICE - Main entry point with provider selection
// ============================================================================

class AIService {
  private openaiProvider = new OpenAIProvider();
  private geminiProvider = new GeminiProvider();
  
  // Default settings per task type (used when no DB settings exist)
  private defaultSettings: Record<AITaskType, AIProviderConfig> = {
    'profile_chat': { provider: 'gemini', model: 'gemini-2.5-flash' },
    'bid_chat': { provider: 'gemini', model: 'gemini-2.5-flash' },
    'document_analysis': { provider: 'gemini', model: 'gemini-2.5-flash' },
    'portfolio_validation': { provider: 'gemini', model: 'gemini-2.5-flash' },
    'knowledge_graph': { provider: 'gemini', model: 'gemini-2.5-flash' },
    'deliverable_extraction': { provider: 'gemini', model: 'gemini-2.5-flash' },
  };

  // Override settings from database (set by storage when loading)
  private configOverrides: Map<AITaskType, AIProviderConfig> = new Map();

  setConfig(taskType: AITaskType, config: AIProviderConfig): void {
    this.configOverrides.set(taskType, config);
  }

  getConfig(taskType: AITaskType): AIProviderConfig {
    return this.configOverrides.get(taskType) || this.defaultSettings[taskType];
  }

  async generate(
    taskType: AITaskType,
    options: AIGenerationOptions,
    configOverride?: Partial<AIProviderConfig>
  ): Promise<AIGenerationResult> {
    const baseConfig = this.getConfig(taskType);
    const config: AIProviderConfig = { ...baseConfig, ...configOverride };
    
    console.log(`[AIService] Task: ${taskType}, Provider: ${config.provider}, Model: ${config.model}`);

    if (config.provider === 'openai') {
      if (!this.openaiProvider.isConfigured()) {
        throw new Error('OpenAI API key is not configured. Please add your OPENAI_API_KEY in the Secrets tab.');
      }
      return this.openaiProvider.generate(options, config);
    } else {
      if (!this.geminiProvider.isConfigured()) {
        throw new Error('Gemini API key is not configured. Please add your GEMINI_API_KEY in the Secrets tab.');
      }
      return this.geminiProvider.generate(options, config);
    }
  }

  // Get available providers with their configuration status
  getAvailableProviders(): { provider: AIProvider; configured: boolean; models: readonly string[] }[] {
    return [
      {
        provider: 'openai',
        configured: this.openaiProvider.isConfigured(),
        models: AI_MODELS.openai,
      },
      {
        provider: 'gemini',
        configured: this.geminiProvider.isConfigured(),
        models: AI_MODELS.gemini,
      },
    ];
  }

  // Test a provider connection
  async testProvider(provider: AIProvider, model: string): Promise<{ success: boolean; message: string }> {
    try {
      const config: AIProviderConfig = { provider, model };
      const result = await this.generate('profile_chat', {
        messages: [{ role: 'user', content: 'Say "Hello" in one word.' }],
      }, config);
      
      return {
        success: true,
        message: `Connection successful! Response: "${result.content.substring(0, 50)}..."`,
      };
    } catch (error: any) {
      return {
        success: false,
        message: error?.message || 'Unknown error occurred',
      };
    }
  }
}

// Export singleton instance
export const aiService = new AIService();

// Export types and helpers
export { AITaskType, AIProvider };
